import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import homeConfig from '../../config/home.config';
import SaAgentQuestions from '../../src/components/SaAgentQuestions.vue';
import { COPY_PROMPT_HINT, COPY_PROMPT_LABEL } from '../../src/utils/saConstants';
import {
  DATASET_SUBCATALOGS,
  FEATURED_AGENT_QUESTIONS,
  QUESTION_THEMES,
  TOTAL_AGENT_QUESTIONS,
  datasetBrowserHref,
  datasetBrowserPath,
  filterAgentQuestions,
  loadAllAgentQuestions,
  questionBrowserHref,
  questionBrowserPath,
  questionPageHref,
  questionShareUrl
} from '../../src/data/saAgentQuestions';
import { REMAINING_AGENT_QUESTIONS } from '../../src/data/saAgentQuestionsAll';
import { SA_ANSWER_TEASERS } from '../../src/data/saAnswerTeasers';

const INDEX_FALLBACK = JSON.parse(
  readFileSync(resolve(process.cwd(), 'scripts/index-fallback.json'), 'utf8')
);
const COLLECTIONS_BY_ID = new Map(INDEX_FALLBACK.collections.map(c => [c.id, c]));
const FIRST_Q = FEATURED_AGENT_QUESTIONS[0];

// Ids intentionally not yet mirrored in catalog/index.json (pending ingestion) or
// that resolve to a different Portolan catalog entirely (national/other query-in-place
// stubs). Kept in sync with drafts/validate.mjs's PENDING_INGESTION_IDS/NATIONAL_STUB_IDS,
// which is how these drafts were last reconciled against the shipped taxonomy.
const PENDING_OR_STUB_IDS = new Set([
  'demolition-permits',
  'building-permits',
  'building-inspections',
  'housing-conservation-inspections',
  'transit-routes',
  'transit-stops',
  'msd-cso-areas',
  'stlouis-gazetteer',
  'census-acs-national',
  'cdc-places-national',
  'fema-nfhl-mo',
  'fema-nri',
  'usa-structures-mo',
  'fema-disaster-declarations',
  'us-census-tracts',
  'us-census-tract-trends',
  'qcew-county'
]);

describe('saAgentQuestions data integrity', () => {
  it('contains 50 unique St. Louis cross-dataset questions with valid 10 featured / 40 remaining split', async () => {
    expect(TOTAL_AGENT_QUESTIONS).toBe(50);
    expect(FEATURED_AGENT_QUESTIONS).toHaveLength(10);
    expect(REMAINING_AGENT_QUESTIONS).toHaveLength(40);
    expect(TOTAL_AGENT_QUESTIONS).toBe(FEATURED_AGENT_QUESTIONS.length + REMAINING_AGENT_QUESTIONS.length);

    const all = await loadAllAgentQuestions();
    expect(all).toHaveLength(TOTAL_AGENT_QUESTIONS);

    const ids = new Set(all.map(q => q.id));
    expect(ids.size).toBe(TOTAL_AGENT_QUESTIONS);

    const featuredIds = new Set(FEATURED_AGENT_QUESTIONS.map(q => q.id));
    for (const q of REMAINING_AGENT_QUESTIONS) {
      expect(featuredIds.has(q.id)).toBe(false);
      expect(q.featured).toBe(false);
    }
    for (const q of FEATURED_AGENT_QUESTIONS) {
      expect(q.featured).toBe(true);
    }
  });

  it('references only real/pending/stub datasets with accurate subcatalog routes', async () => {
    const all = await loadAllAgentQuestions();
    const expectedSite = String(homeConfig.siteUrl).replace(/\/+$/, '');

    for (const q of all) {
      expect(q.hook.trim().length).toBeGreaterThan(5);
      expect(q.question.trim().length).toBeGreaterThan(20);
      expect(q.why.trim().length).toBeGreaterThan(15);
      expect(q.agentPrompt).toContain(homeConfig.llmsUrl);
      expect(q.datasets.length).toBeGreaterThanOrEqual(2);
      expect(q.datasets.length).toBe(q.datasetLabels.length);
      expect(questionBrowserPath(q.id)).toBe(`/questions/${q.id}`);
      expect(questionBrowserHref(q.id)).toBe(`#/questions/${q.id}`);
      expect(questionPageHref(q.id, '/')).toBe(`/questions/${q.id}/`);
      expect(questionPageHref(q.id, '/314maps/')).toBe(`/314maps/questions/${q.id}/`);
      expect(questionShareUrl(q.id)).toBe(`${expectedSite}/questions/${q.id}/`);
      expect(questionShareUrl(q.id, 'https://research.taylorgeospatial.org/314maps')).toBe(`https://research.taylorgeospatial.org/314maps/questions/${q.id}/`);

      for (const dsId of q.datasets) {
        const sub = DATASET_SUBCATALOGS[dsId];
        expect(sub, `Missing subcatalog mapping for "${dsId}" referenced by question "${q.id}"`).toBeTruthy();
        expect(datasetBrowserPath(dsId)).toBe(`/${sub}/${dsId}/collection.json`);
        expect(datasetBrowserHref(dsId)).toBe(`#/${sub}/${dsId}/collection.json`);
        if (!PENDING_OR_STUB_IDS.has(dsId)) {
          const col = COLLECTIONS_BY_ID.get(dsId);
          expect(col, `Missing dataset "${dsId}" referenced by question "${q.id}"`).toBeDefined();
          expect(sub).toBe(col.subcatalog);
        }
      }
    }
    expect(questionPageHref('', '/')).toBe('/questions/');
    expect(questionPageHref('', '/314maps/')).toBe('/314maps/questions/');
    expect(questionShareUrl('')).toBe(`${expectedSite}/questions/`);
  });

  it('matches theme metadata counts and contains no github.com or personal attribution strings', async () => {
    const all = await loadAllAgentQuestions();
    const themeSum = QUESTION_THEMES.reduce((sum, t) => sum + t.count, 0);
    expect(themeSum).toBe(TOTAL_AGENT_QUESTIONS);

    for (const theme of QUESTION_THEMES) {
      const actual = all.filter(q => q.theme === theme.id).length;
      expect(actual).toBe(theme.count);
      expect(actual).toBeGreaterThan(0);
    }

    const serialized = JSON.stringify(all);
    expect(serialized).not.toMatch(/github\.com/i);
    expect(serialized).not.toMatch(/210maps/i);
    expect(serialized).not.toMatch(/isaac\.earth/i);
  });

  it('filters questions by theme and multi-token search queries', async () => {
    const all = await loadAllAgentQuestions();

    expect(filterAgentQuestions(all, { theme: 'all' })).toHaveLength(TOTAL_AGENT_QUESTIONS);
    expect(filterAgentQuestions(all, { theme: 'featured' })).toHaveLength(10);
    expect(filterAgentQuestions(all, { theme: 'water-trees-and-risk' })).toHaveLength(
      QUESTION_THEMES.find(t => t.id === 'water-trees-and-risk').count
    );

    const tornado = filterAgentQuestions(all, { query: 'tornado recovery' });
    expect(tornado.some(q => q.id === 'tornado-2025-lra-footprint-permit-recovery')).toBe(true);

    const byDataset = filterAgentQuestions(all, { query: 'floodplain' });
    expect(byDataset.length).toBeGreaterThanOrEqual(1);

    expect(filterAgentQuestions(all, { query: 'nonexistent-xyz-term-999' })).toHaveLength(0);
  });
});

describe('SaAgentQuestions.vue (compact horizontal gallery + question drawer)', () => {
  let writeTextMock;
  const origFirstTeaser = SA_ANSWER_TEASERS[FIRST_Q.id];

  beforeEach(() => {
    writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock }
    });
  });

  afterEach(() => {
    SA_ANSWER_TEASERS[FIRST_Q.id] = origFirstTeaser;
    vi.restoreAllMocks();
    document.body.style.overflow = '';
  });

  it('renders all 10 featured showstoppers in a single compact horizontal rail with scroll controls and no homepage theme tabs', async () => {
    const wrapper = mount(SaAgentQuestions);

    expect(wrapper.find('#sa-ask-heading').text()).toContain('St. Louis questions, mapped');
    expect(wrapper.find('.sa-ask-themes').exists()).toBe(false);
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);

    const cards = wrapper.findAll('.sa-ask-rail .sa-ask-card');
    expect(cards).toHaveLength(10);
    expect(cards[0].attributes('data-question-id')).toBe(FIRST_Q.id);
    expect(cards[0].findAll('.sa-ask-ds-pill')).toHaveLength(0);

    const railEl = wrapper.find('.sa-ask-rail').element;
    const scrollByMock = vi.fn();
    railEl.scrollBy = scrollByMock;

    const scrollBtns = wrapper.findAll('.sa-ask-scroll-btn');
    expect(scrollBtns).toHaveLength(2);
    await scrollBtns[1].trigger('click');
    expect(scrollByMock).toHaveBeenCalledWith({ left: 312, behavior: 'smooth' });
    await scrollBtns[0].trigger('click');
    expect(scrollByMock).toHaveBeenCalledWith({ left: -312, behavior: 'smooth' });

    wrapper.unmount();
  });

  it('renders verified shortAnswer teaser when present and links primary View map directly to questions/<slug>/', async () => {
    SA_ANSWER_TEASERS[FIRST_Q.id] =
      'North City parcels in the tornado path concentrate LRA ownership and 1930s HOLC "D" grades.';

    const pushMock = vi.fn().mockResolvedValue(undefined);
    const wrapper = mount(SaAgentQuestions, {
      global: {
        mocks: {
          $router: { push: pushMock }
        }
      }
    });

    const firstCard = wrapper.find('.sa-ask-rail .sa-ask-card');
    expect(firstCard.find('.sa-ask-teaser').text()).toContain('North City');

    const hookLink = firstCard.find('.sa-ask-hook-link');
    expect(hookLink.attributes('href')).toBe(questionPageHref(FIRST_Q.id));

    const mapLink = firstCard.find('.sa-ask-map-link');
    expect(mapLink.text()).toContain('View map');
    expect(mapLink.attributes('href')).toBe(questionPageHref(FIRST_Q.id));

    await mapLink.trigger('click');
    expect(pushMock).not.toHaveBeenCalled();
    expect(wrapper.emitted('open-question')).toEqual([[FIRST_Q.id]]);

    wrapper.unmount();
  });

  it('copies the self-contained agent prompt to clipboard from secondary Copy AI prompt button', async () => {
    const wrapper = mount(SaAgentQuestions);
    const firstBtn = wrapper.find('.sa-ask-card .sa-ask-copy-btn');
    // One label across the card rail, the drawer, the answer page and the
    // static question pages -- and it names the tool, not the implementation.
    expect(firstBtn.text()).toContain(COPY_PROMPT_LABEL);
    expect(firstBtn.attributes('title')).toBe(COPY_PROMPT_HINT);

    await firstBtn.trigger('click');
    await flushPromises();

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    expect(writeTextMock).toHaveBeenCalledWith(FIRST_Q.agentPrompt);
    expect(firstBtn.text()).toContain('Copied');

    wrapper.unmount();
  });

  it('opens the question drawer with live search, 8 theme tabs, dataset pills, and Explore answer & map links', async () => {
    const mockEntry = {
      id: 'parcels',
      groupId: 'property-and-land',
      link: { href: 'https://data.source.coop/tge-labs/314maps/property-and-land/parcels/collection.json' }
    };
    const pushMock = vi.fn().mockResolvedValue(undefined);
    const wrapper = mount(SaAgentQuestions, {
      props: { entries: [mockEntry] },
      global: {
        mocks: {
          $router: { push: pushMock }
        }
      }
    });

    await wrapper.find('.sa-ask-browse-btn').trigger('click');
    await flushPromises();

    expect(wrapper.find('[role="dialog"]').exists()).toBe(true);
    expect(wrapper.findAll('.sa-ask-drawer-item')).toHaveLength(TOTAL_AGENT_QUESTIONS);

    const pill = wrapper
      .findAll('.sa-ask-drawer .sa-ask-ds-pill')
      .find(a => a.attributes('href')?.includes('/parcels/collection.json'));
    expect(pill).toBeDefined();
    expect(pill.attributes('href')).toBe('#/property-and-land/parcels/collection.json');
    await pill.trigger('click');
    expect(wrapper.emitted('open-dataset')).toHaveLength(1);
    expect(wrapper.emitted('open-dataset')[0][0]).toEqual(mockEntry);
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);

    await wrapper.find('.sa-ask-browse-btn').trigger('click');
    await flushPromises();

    const searchInput = wrapper.find('#sa-ask-drawer-search');
    await searchInput.setValue('tornado');
    const filtered = wrapper.findAll('.sa-ask-drawer-item');
    expect(filtered.length).toBeGreaterThanOrEqual(1);
    expect(filtered.length).toBeLessThan(TOTAL_AGENT_QUESTIONS);

    await wrapper.find('.sa-ask-search-clear').trigger('click');
    expect(wrapper.findAll('.sa-ask-drawer-item')).toHaveLength(TOTAL_AGENT_QUESTIONS);

    const waterTab = wrapper
      .findAll('.sa-ask-drawer-themes [role="tab"]')
      .find(t => t.text().includes('Water, Trees & Risk'));
    await waterTab.trigger('click');
    expect(wrapper.findAll('.sa-ask-drawer-item')).toHaveLength(
      QUESTION_THEMES.find(t => t.id === 'water-trees-and-risk').count
    );

    const allQuestionsLink = wrapper.find('.sa-ask-drawer-meta a');
    expect(allQuestionsLink.attributes('href')).toBe(questionPageHref(''));
    const exploreLink = wrapper.find('.sa-ask-drawer-item .sa-ask-explore-btn');
    expect(exploreLink.text()).toContain('Explore answer & map');
    expect(exploreLink.attributes('href')).toMatch(/\/questions\/[a-z0-9-]+\/$/);
    await exploreLink.trigger('click');
    expect(pushMock).not.toHaveBeenCalled();
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);

    await wrapper.find('.sa-ask-browse-btn').trigger('click');
    await flushPromises();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await flushPromises();
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);

    await wrapper.find('.sa-ask-browse-btn').trigger('click');
    await flushPromises();
    await wrapper.find('.sa-ask-close-btn').trigger('click');
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);

    wrapper.unmount();
  });
});
