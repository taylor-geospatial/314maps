import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import homeConfig from '../../config/home.config';
import SaAgentQuestions from '../../src/components/SaAgentQuestions.vue';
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

describe('saAgentQuestions data integrity', () => {
  it('contains 50 unique Cameron County cross-dataset questions with valid 13 featured / 37 remaining split', async () => {
    expect(TOTAL_AGENT_QUESTIONS).toBe(50);
    expect(FEATURED_AGENT_QUESTIONS).toHaveLength(13);
    expect(REMAINING_AGENT_QUESTIONS).toHaveLength(37);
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

  it('references only datasets that exist in scripts/index-fallback.json with accurate subcatalog routes', async () => {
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
      expect(questionPageHref(q.id, '/956maps/')).toBe(`/956maps/questions/${q.id}/`);
      expect(questionShareUrl(q.id)).toBe(`${expectedSite}/questions/${q.id}/`);
      expect(questionShareUrl(q.id, 'https://956maps.com')).toBe(`https://956maps.com/questions/${q.id}/`);

      for (const dsId of q.datasets) {
        const sub = DATASET_SUBCATALOGS[dsId];
        expect(sub, `Missing subcatalog mapping for "${dsId}" referenced by question "${q.id}"`).toBeTruthy();
        expect(datasetBrowserPath(dsId)).toBe(`/${sub}/${dsId}/collection.json`);
        expect(datasetBrowserHref(dsId)).toBe(`#/${sub}/${dsId}/collection.json`);
        if (TOTAL_AGENT_QUESTIONS > 10) {
          const col = COLLECTIONS_BY_ID.get(dsId);
          expect(col, `Missing dataset "${dsId}" referenced by question "${q.id}"`).toBeDefined();
          expect(sub).toBe(col.subcatalog);
        }
      }
    }
    expect(questionPageHref('', '/')).toBe('/questions/');
    expect(questionPageHref('', '/956maps/')).toBe('/956maps/questions/');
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
  });

  it('filters questions by theme and multi-token search queries', async () => {
    const all = await loadAllAgentQuestions();

    expect(filterAgentQuestions(all, { theme: 'all' })).toHaveLength(TOTAL_AGENT_QUESTIONS);
    expect(filterAgentQuestions(all, { theme: 'featured' })).toHaveLength(13);
    expect(filterAgentQuestions(all, { theme: 'coastal-surge-flood' })).toHaveLength(
      QUESTION_THEMES.find(t => t.id === 'coastal-surge-flood').count
    );

    const surge = filterAgentQuestions(all, { query: 'South Padre surge' });
    expect(surge.some(q => q.id === 'cat1-cat3-cat5-surge-coastal-cities-billions')).toBe(true);

    const byDataset = filterAgentQuestions(all, { query: 'tx-oag-colonias-2020' });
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

  it('renders all 13 featured showstoppers in a single compact horizontal rail with scroll controls and no homepage theme tabs', async () => {
    const wrapper = mount(SaAgentQuestions);

    expect(wrapper.find('#sa-ask-heading').text()).toContain('Cameron County questions, mapped');
    expect(wrapper.find('.sa-ask-themes').exists()).toBe(false);
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);

    const cards = wrapper.findAll('.sa-ask-rail .sa-ask-card');
    expect(cards).toHaveLength(13);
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
      'South Padre Island and Port Isabel parcels concentrate coastal Zone VE exposure across Laguna Madre.';

    const pushMock = vi.fn().mockResolvedValue(undefined);
    const wrapper = mount(SaAgentQuestions, {
      global: {
        mocks: {
          $router: { push: pushMock }
        }
      }
    });

    const firstCard = wrapper.find('.sa-ask-rail .sa-ask-card');
    expect(firstCard.find('.sa-ask-teaser').text()).toContain('South Padre Island');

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

  it('copies the self-contained agent prompt to clipboard from secondary Copy prompt button', async () => {
    const wrapper = mount(SaAgentQuestions);
    const firstBtn = wrapper.find('.sa-ask-card .sa-ask-copy-btn');
    expect(firstBtn.text()).toContain('Copy prompt');

    await firstBtn.trigger('click');
    await flushPromises();

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    expect(writeTextMock).toHaveBeenCalledWith(FIRST_Q.agentPrompt);
    expect(firstBtn.text()).toContain('Copied');

    wrapper.unmount();
  });

  it('opens the question drawer with live search, 8 theme tabs, dataset pills, and Explore answer & map links', async () => {
    const mockEntry = {
      id: 'cameron-cad-parcels-2026',
      groupId: 'parcels-and-property',
      link: { href: 'https://data.source.coop/isaaccorley/956maps/parcels-and-property/cameron-cad-parcels-2026/collection.json' }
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
      .find(a => a.attributes('href')?.includes('cameron-cad-parcels-2026'));
    expect(pill).toBeDefined();
    expect(pill.attributes('href')).toBe('#/parcels-and-property/cameron-cad-parcels-2026/collection.json');
    await pill.trigger('click');
    expect(wrapper.emitted('open-dataset')).toHaveLength(1);
    expect(wrapper.emitted('open-dataset')[0][0]).toEqual(mockEntry);
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);

    await wrapper.find('.sa-ask-browse-btn').trigger('click');
    await flushPromises();

    const searchInput = wrapper.find('#sa-ask-drawer-search');
    await searchInput.setValue('Starbase');
    const filtered = wrapper.findAll('.sa-ask-drawer-item');
    expect(filtered.length).toBeGreaterThanOrEqual(1);
    expect(filtered.length).toBeLessThan(TOTAL_AGENT_QUESTIONS);

    await wrapper.find('.sa-ask-search-clear').trigger('click');
    expect(wrapper.findAll('.sa-ask-drawer-item')).toHaveLength(TOTAL_AGENT_QUESTIONS);

    const surgeTab = wrapper
      .findAll('.sa-ask-drawer-themes [role="tab"]')
      .find(t => t.text().includes('Surge & Flood'));
    await surgeTab.trigger('click');
    expect(wrapper.findAll('.sa-ask-drawer-item')).toHaveLength(
      QUESTION_THEMES.find(t => t.id === 'coastal-surge-flood').count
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
