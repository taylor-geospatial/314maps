import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import homeConfig from '../../config/home.config';
import { FEATURED_AGENT_QUESTIONS, QUESTION_THEMES, TOTAL_AGENT_QUESTIONS, questionShareUrl } from '../../src/data/saAgentQuestions';
import { REMAINING_AGENT_QUESTIONS } from '../../src/data/saAgentQuestionsAll';
import { getAnswerHeadline, getAnswerTeaser, SA_ANSWER_TEASERS } from '../../src/data/saAnswerTeasers';
import SaQuestionAnswer from '../../src/views/SaQuestionAnswer.vue';
import {
  hydrateQuestionMap,
  initQuestionMapPage,
  wireCopyButtons
} from '../../src/question-map-entry';
import {
  CAMERON_DEFAULT_BBOX,
  buildColorExpression,
  buildMapLibreLayerSpecs,
  buildQuestionMapLayers,
  buildRadiusExpression,
  clearQuestionAnswerCache,
  escapeHtml,
  fetchQuestionAnswer,
  formatFeatureTooltip,
  normalizeBbox
} from '../../src/utils/saQuestionMapStyle';

const MOCK_ANSWER = {
  id: 'cat1-cat3-cat5-surge-coastal-cities-billions',
  generatedAt: '2026-12-07',
  shortAnswer: 'South Padre Island and Port Isabel concentrate coastal Zone VE wave-action parcels inside Category 1–2 storm surge envelopes.',
  headline: 'South Padre Island and Port Isabel Hold the Bulk of Cameron County Zone VE & Cat 1–2 Surge Exposure',
  summary:
    'Joining CCAD parcels and FEMA building footprints with NFHL Zone VE polygons and NOAA SLOSH surge envelopes highlights barrier-island and bayfront structures along Laguna Madre.',
  kpis: [
    { label: 'Zone VE structures', value: '1,420', detail: 'South Padre Island & Port Isabel' },
    { label: 'Cat 1–2 surge parcels', value: '8,940', detail: 'Coastal Laguna Madre rim' },
    { label: 'Municipalities analyzed', value: '4', detail: 'SPI, Port Isabel, Laguna Vista, Bayview' }
  ],
  table: {
    title: 'Coastal Zone VE & Storm Surge Exposure by Community',
    columns: [
      { key: 'city', label: 'Municipality', align: 'left' },
      { key: 've_buildings', label: 'Zone VE Buildings', align: 'right' },
      { key: 'cat1_share', label: 'Cat 1–2 Surge Share', align: 'right' }
    ],
    rows: [
      { city: 'South Padre Island', ve_buildings: '1,180', cat1_share: '94.2%' },
      { city: 'Port Isabel', ve_buildings: '210', cat1_share: '68.5%' },
      { city: 'Laguna Vista', ve_buildings: '30', cat1_share: '41.0%' }
    ]
  },
  caveats: 'NOAA SLOSH MOM surfaces represent worst-case composite envelopes by hurricane category, not a single storm track.',
  sql: "SELECT city, COUNT(*) AS ve_buildings\nFROM read_parquet('https://data.source.coop/isaaccorley/956maps/environment-agriculture/fema-floodplains/fema-floodplains.parquet');",
  map: {
    title: 'Zone VE & Cat 1–2 Storm Surge Exposure Across Coastal Cameron County',
    subtitle: 'Click any coastal municipality polygon or marker to inspect exposure metrics.',
    bbox: [-97.35, 25.95, -97.12, 26.22],
    layers: [
      {
        id: 'coastal-munis',
        name: 'Coastal municipalities',
        type: 'fill',
        paint: {
          mode: 'step',
          property: 've_buildings',
          stops: [[0, '#e6dfd3'], [100, '#d98a5f'], [500, '#a84220']],
          defaultColor: '#9ca3af',
          fillOpacity: 0.72,
          strokeColor: '#3d2f28',
          strokeWidth: 1.2
        },
        legend: [
          { color: '#e6dfd3', label: 'Under 100 Zone VE buildings' },
          { color: '#d98a5f', label: '100 to 500' },
          { color: '#a84220', label: 'Over 500' }
        ],
        tooltipTitle: 'city',
        tooltipFields: [
          { key: 've_buildings', label: 'Zone VE buildings' },
          { key: 'cat1_share', label: 'Cat 1–2 surge share' }
        ],
        geojson: { type: 'FeatureCollection', features: [] }
      },
      {
        id: 'coastal-points',
        name: 'Key coastal landmarks',
        type: 'circle',
        paint: {
          mode: 'solid',
          circleColor: '#1b5e63',
          radiusProperty: 've_buildings',
          radiusRange: [5, 14],
          circleOpacity: 0.9
        },
        legend: [{ color: '#1b5e63', label: 'Coastal community hub' }],
        tooltipTitle: 'city',
        tooltipFields: [{ key: 've_buildings', label: 'Zone VE structures' }],
        geojson: {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [-97.1681, 26.1118] },
              properties: { city: 'South Padre Island', ve_buildings: 1180 }
            }
          ]
        }
      }
    ]
  }
};

describe('saQuestionMapStyle.js', () => {
  afterEach(() => {
    clearQuestionAnswerCache();
    vi.restoreAllMocks();
  });

  it('builds fill + outline specs for step paint mode', () => {
    const spec = buildMapLibreLayerSpecs({
      id: 'tracts',
      name: 'Census Tracts',
      type: 'fill',
      paint: {
        mode: 'step',
        property: 'rate',
        stops: [[50, '#a84220'], [0, '#e6dfd3'], [100, '#6b1d0d']],
        defaultColor: '#9ca3af',
        fillOpacity: 0.65,
        strokeColor: '#3d2f28',
        strokeWidth: 1.5,
        lineDash: [3, 2]
      },
      geojson: { type: 'FeatureCollection', features: [] }
    });

    expect(spec.sourceId).toBe('sa-q-src-tracts');
    expect(spec.layers).toHaveLength(2);
    expect(spec.layers[0].type).toBe('fill');
    expect(spec.layers[1].type).toBe('line');
    expect(spec.layers[1].id).toBe('sa-q-lyr-tracts-outline');
    expect(spec.layers[1].paint['line-dasharray']).toEqual([3, 2]);
    expect(spec.interactiveLayerIds).toEqual(['sa-q-lyr-tracts']);

    const fillColor = spec.layers[0].paint['fill-color'];
    expect(fillColor[0]).toBe('case');
    expect(fillColor[2]).toBe('#9ca3af');
    expect(fillColor[3]).toEqual([
      'step',
      ['to-number', ['get', 'rate'], 0],
      '#e6dfd3',
      50,
      '#a84220',
      100,
      '#6b1d0d'
    ]);
  });

  it('builds line specs for match paint mode with deduplicated keys and lineDash', () => {
    const spec = buildMapLibreLayerSpecs({
      id: 'corridors',
      name: 'Evacuation Corridors',
      type: 'line',
      paint: {
        mode: 'match',
        property: 'tier',
        matches: [
          ['High', '#a84220'],
          ['High', '#000000'],
          ['Moderate', '#1b5e63']
        ],
        defaultColor: '#cccccc',
        lineWidth: 3,
        lineOpacity: 0.85,
        lineDash: [4, 2]
      },
      geojson: { type: 'FeatureCollection', features: [] }
    });

    expect(spec.layers).toHaveLength(1);
    expect(spec.layers[0].type).toBe('line');
    expect(spec.layers[0].paint['line-width']).toBe(3);
    expect(spec.layers[0].paint['line-dasharray']).toEqual([4, 2]);
    expect(spec.layers[0].paint['line-color']).toEqual([
      'match',
      ['to-string', ['coalesce', ['get', 'tier'], '']],
      'High',
      '#a84220',
      'Moderate',
      '#1b5e63',
      '#cccccc'
    ]);
  });

  it('builds circle specs for solid mode and scales radiusProperty into radiusRange', () => {
    const geojson = {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', geometry: { type: 'Point', coordinates: [-97.5, 25.9] }, properties: { count: 10 } },
        { type: 'Feature', geometry: { type: 'Point', coordinates: [-97.4, 26.0] }, properties: { count: 110 } },
        { type: 'Feature', geometry: { type: 'Point', coordinates: [-97.3, 26.1] }, properties: { count: null } }
      ]
    };

    const spec = buildMapLibreLayerSpecs({
      id: 'points',
      name: 'Sites',
      type: 'circle',
      paint: {
        mode: 'solid',
        circleColor: '#1b5e63',
        circleOpacity: 0.88,
        radiusProperty: 'count',
        radiusRange: [4, 16]
      },
      geojson
    });

    expect(spec.layers).toHaveLength(1);
    expect(spec.layers[0].type).toBe('circle');
    expect(spec.layers[0].paint['circle-color']).toBe('#1b5e63');
    expect(spec.layers[0].paint['circle-radius']).toEqual([
      'interpolate',
      ['linear'],
      ['to-number', ['get', 'count'], 10],
      10,
      4,
      110,
      16
    ]);

    const flatRadius = buildRadiusExpression(
      { circleRadius: 7, radiusProperty: 'count', radiusRange: [4, 14] },
      { type: 'FeatureCollection', features: [{ properties: { count: 5 } }] }
    );
    expect(flatRadius).toBe(7);

    expect(buildColorExpression({ mode: 'solid', defaultColor: '#123456' })).toBe('#123456');
  });

  it('escapes HTML and omits empty/null/NaN fields in formatFeatureTooltip', () => {
    const layer = {
      name: 'Sites <Test>',
      tooltipTitle: 'site_name',
      tooltipFields: [
        { key: 'metric', label: 'Rate & Score' },
        { key: 'empty_str', label: 'Empty' },
        { key: 'missing', label: 'Missing' },
        { key: 'bad_num', label: 'NaN Val' },
        { key: 'note', label: 'Note' }
      ]
    };
    const res = formatFeatureTooltip(layer, {
      site_name: '<img src=x onerror=alert(1)>',
      metric: 42.5,
      empty_str: '   ',
      missing: null,
      bad_num: Number.NaN,
      note: 'A & "B"'
    });

    expect(res.rows).toHaveLength(2);
    expect(res.rows.map(r => r.key)).toEqual(['metric', 'note']);
    expect(res.html).not.toContain('<img');
    expect(res.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(res.html).toContain('Rate &amp; Score');
    expect(res.html).toContain('A &amp; &quot;B&quot;');
    expect(escapeHtml("O'Hara")).toBe('O&#39;Hara');
  });

  it('normalizes valid Cameron bboxes and falls back cleanly on invalid ones', () => {
    expect(normalizeBbox([-97.8, 25.85, -97.15, 26.35])).toEqual([
      [-97.8, 25.85],
      [-97.15, 26.35]
    ]);
    expect(normalizeBbox([-97.15, 26.35, -97.8, 25.85])).toEqual([
      [CAMERON_DEFAULT_BBOX[0], CAMERON_DEFAULT_BBOX[1]],
      [CAMERON_DEFAULT_BBOX[2], CAMERON_DEFAULT_BBOX[3]]
    ]);
    expect(normalizeBbox(null)).toEqual([
      [CAMERON_DEFAULT_BBOX[0], CAMERON_DEFAULT_BBOX[1]],
      [CAMERON_DEFAULT_BBOX[2], CAMERON_DEFAULT_BBOX[3]]
    ]);
  });

  it('caches resolved answers in memory with baseUrl support and retries after errors', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => MOCK_ANSWER
      });
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchQuestionAnswer('cat1-cat3-cat5-surge-coastal-cities-billions', { baseUrl: '/956maps/' }))
      .rejects.toThrow(/500/);

    const firstSuccess = await fetchQuestionAnswer('cat1-cat3-cat5-surge-coastal-cities-billions', { baseUrl: '/956maps/' });
    expect(firstSuccess.id).toBe(MOCK_ANSWER.id);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/956maps/answers/cat1-cat3-cat5-surge-coastal-cities-billions.json',
      expect.objectContaining({ headers: { Accept: 'application/json' } })
    );

    const cached = await fetchQuestionAnswer('cat1-cat3-cat5-surge-coastal-cities-billions', { baseUrl: '/956maps/' });
    expect(cached).toBe(firstSuccess);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('respects an already-aborted AbortSignal', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      fetchQuestionAnswer('cat1-cat3-cat5-surge-coastal-cities-billions', { signal: controller.signal, baseUrl: '/' })
    ).rejects.toThrow();
  });
});

describe('SaQuestionAnswer.vue', () => {
  let writeTextMock;

  beforeEach(() => {
    clearQuestionAnswerCache();
    writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock }
    });
  });

  afterEach(() => {
    clearQuestionAnswerCache();
    vi.restoreAllMocks();
  });

  it('renders KPIs, map controls & legend, ranked table, caveats, SQL copy, share link, and related questions', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => MOCK_ANSWER
    }));

    const pushMock = vi.fn().mockResolvedValue(undefined);
    const wrapper = mount(SaQuestionAnswer, {
      props: { id: 'cat1-cat3-cat5-surge-coastal-cities-billions' },
      global: {
        mocks: {
          $route: { params: { id: 'cat1-cat3-cat5-surge-coastal-cities-billions' } },
          $router: { push: pushMock }
        }
      }
    });

    await flushPromises();

    expect(wrapper.find('.sa-q-headline').text()).toBe(MOCK_ANSWER.headline);
    expect(wrapper.find('.sa-q-summary').text()).toContain('Laguna Madre');

    const kpiCards = wrapper.findAll('.sa-q-kpi-card');
    expect(kpiCards).toHaveLength(3);
    expect(kpiCards[0].text()).toContain('1,420');

    const layerBtns = wrapper.findAll('.sa-q-layer-toggle');
    expect(layerBtns).toHaveLength(2);
    expect(wrapper.findAll('.sa-q-legend-item')).toHaveLength(4);

    await layerBtns[0].trigger('click');
    expect(layerBtns[0].attributes('aria-pressed')).toBe('false');
    expect(wrapper.findAll('.sa-q-legend-item')).toHaveLength(1);

    const headers = wrapper.findAll('.sa-q-table thead th');
    expect(headers.map(h => h.text())).toEqual(['Municipality', 'Zone VE Buildings', 'Cat 1–2 Surge Share']);
    expect(headers[1].classes()).toContain('is-right');
    const bodyRows = wrapper.findAll('.sa-q-table tbody tr');
    expect(bodyRows).toHaveLength(3);
    expect(bodyRows[0].text()).toContain('South Padre Island');

    expect(wrapper.find('.sa-q-caveats').text()).toContain('NOAA SLOSH');
    const dsPills = wrapper.findAll('.sa-q-ds-pill');
    expect(dsPills).toHaveLength(4);
    expect(dsPills[0].attributes('href')).toBe('#/imagery-and-elevation/noaa-slosh-storm-surge/collection.json');

    const sqlDetails = wrapper.find('.sa-q-sql-details');
    expect(sqlDetails.exists()).toBe(true);
    expect(wrapper.find('.sa-q-sql-pre').text()).toContain('read_parquet');
    await wrapper.find('.sa-q-sql-copy').trigger('click');
    await flushPromises();
    expect(writeTextMock).toHaveBeenCalledWith(MOCK_ANSWER.sql);
    expect(wrapper.find('.sa-q-sql-copy').text()).toContain('Copied');

    const shareBtn = wrapper.find('.sa-q-topbar-actions .sa-q-btn-primary');
    await shareBtn.trigger('click');
    await flushPromises();
    expect(writeTextMock).toHaveBeenCalledWith(questionShareUrl('cat1-cat3-cat5-surge-coastal-cities-billions'));
    expect(shareBtn.text()).toContain('Copied');

    const relatedCards = wrapper.findAll('.sa-q-related-card');
    expect(relatedCards.length).toBeGreaterThanOrEqual(1);
    for (const card of relatedCards) {
      expect(card.attributes('href')).not.toContain('cat1-cat3-cat5-surge-coastal-cities-billions');
    }

    wrapper.unmount();
  });

  it('renders a graceful 404 fallback with prompt copy and retry when answer JSON is missing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 404
    }));

    const firstQ = FEATURED_AGENT_QUESTIONS[0];
    const wrapper = mount(SaQuestionAnswer, {
      props: { id: firstQ.id },
      global: {
        mocks: {
          $route: { params: { id: firstQ.id } }
        }
      }
    });

    await flushPromises();

    expect(wrapper.find('.sa-q-error').exists()).toBe(true);
    expect(wrapper.find('.sa-q-error-title').text()).toBe(firstQ.hook);
    expect(wrapper.find('.sa-q-error-actions').text()).toContain('Retry');
    expect(wrapper.find('.sa-q-error-actions').text()).toContain('Copy agent prompt');

    wrapper.unmount();
  });

  it('renders the question explorer when mounted on /questions without an id', async () => {
    const wrapper = mount(SaQuestionAnswer, {
      global: {
        mocks: {
          $route: { params: {} }
        }
      }
    });

    await flushPromises();

    expect(wrapper.findAll('.sa-q-index-card')).toHaveLength(TOTAL_AGENT_QUESTIONS);

    await wrapper.find('#sa-q-index-search').setValue('Starbase');
    const filtered = wrapper.findAll('.sa-q-index-card');
    expect(filtered.length).toBeGreaterThanOrEqual(1);
    expect(filtered.length).toBeLessThan(TOTAL_AGENT_QUESTIONS);

    await wrapper.find('.sa-q-search-clear').trigger('click');
    expect(wrapper.findAll('.sa-q-index-card')).toHaveLength(TOTAL_AGENT_QUESTIONS);

    const surgeTab = wrapper
      .findAll('.sa-q-theme-tab')
      .find(t => t.text().includes('Surge & Flood'));
    await surgeTab.trigger('click');
    expect(wrapper.findAll('.sa-q-index-card')).toHaveLength(
      QUESTION_THEMES.find(t => t.id === 'coastal-surge-flood').count
    );

    wrapper.unmount();
  });
});

describe('public/answers/*.json integrity (50-question 1:1 parity)', () => {
  it('validates all 50 published answer JSON files with strict 1:1 question and teaser parity', () => {
    const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
    const answersDir = resolve(rootDir, 'public/answers');
    const allQuestions = [...FEATURED_AGENT_QUESTIONS, ...REMAINING_AGENT_QUESTIONS];

    expect(existsSync(answersDir)).toBe(true);
    expect(allQuestions).toHaveLength(50);

    const files = readdirSync(answersDir).filter(f => f.endsWith('.json')).sort();
    expect(files).toHaveLength(50);
    expect(Object.keys(SA_ANSWER_TEASERS)).toHaveLength(50);

    // Validate every published answer JSON file on disk
    for (const fname of files) {
      const raw = readFileSync(resolve(answersDir, fname), 'utf8');
      expect(raw).not.toMatch(/github\.com|\bMKTVALUE\b|210maps/i);
      const data = JSON.parse(raw);
      expect(data.id).toBe(fname.replace(/\.json$/, ''));
      expect(data.shortAnswer).toBeTruthy();
      expect(data.headline).toBeTruthy();
      expect(Array.isArray(data.kpis) && data.kpis.length).toBeGreaterThanOrEqual(2);
      expect(Array.isArray(data.map?.bbox) && data.map.bbox).toHaveLength(4);
      expect(Array.isArray(data.map?.layers) && data.map.layers.length).toBeGreaterThanOrEqual(1);
      expect(buildQuestionMapLayers(data.map.layers)).toHaveLength(data.map.layers.length);
    }

    // Strict 1:1 slug, teaser, and headline parity across all 50 questions
    for (const q of allQuestions) {
      const raw = readFileSync(resolve(answersDir, `${q.id}.json`), 'utf8');
      const data = JSON.parse(raw);
      expect(getAnswerTeaser(q.id)).toBe(data.shortAnswer.trim());
      expect(getAnswerHeadline(q.id)).toBe(data.headline.trim());
    }
  });
});

describe('question-map-entry.js standalone hydrator', () => {
  let writeTextMock;

  beforeEach(() => {
    clearQuestionAnswerCache();
    writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock }
    });
  });

  afterEach(() => {
    clearQuestionAnswerCache();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('hydrates #sa-q-map-root with MapLibre layers, subpath baseUrl, interactive controls, and copy buttons', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => MOCK_ANSWER
    });
    vi.stubGlobal('fetch', fetchMock);

    const shareUrl = `${String(homeConfig.siteUrl).replace(/\/+$/, '')}/questions/cat1-cat3-cat5-surge-coastal-cities-billions/`;
    document.body.innerHTML = `
      <button type="button" class="copy-btn" data-copy-text="${shareUrl}" data-copy-label="Share map link">Share map link</button>
      <button type="button" class="copy-btn" data-copy-text="SELECT 1;" data-copy-label="Copy SQL">Copy SQL</button>
      <div id="sa-q-map-root" data-question-id="cat1-cat3-cat5-surge-coastal-cities-billions" data-base-url="/956maps/"></div>
    `;

    const sources = new Map();
    const layers = new Map();
    const visibilityState = new Map();
    const handlers = new Map();
    const fitBoundsMock = vi.fn();
    const popupRemoveMock = vi.fn();
    const popupSetHtmlMock = vi.fn();
    const canvasStyle = { cursor: '' };

    class MockPopup {
      setLngLat() { return this; }
      setHTML(html) { popupSetHtmlMock(html); return this; }
      addTo() { return this; }
      remove() { popupRemoveMock(); }
    }

    class MockMap {
      addControl() {}
      isStyleLoaded() { return true; }
      once(ev, cb) { if (ev === 'load') cb(); }
      getSource(id) { return sources.get(id); }
      addSource(id, src) { sources.set(id, src); }
      getLayer(id) { return layers.get(id); }
      addLayer(lyr) { layers.set(lyr.id, lyr); visibilityState.set(lyr.id, 'visible'); }
      setLayoutProperty(id, prop, val) { if (prop === 'visibility') visibilityState.set(id, val); }
      getLayoutProperty(id, prop) { return prop === 'visibility' ? visibilityState.get(id) : undefined; }
      fitBounds(...args) { fitBoundsMock(...args); }
      getCanvas() { return { style: canvasStyle }; }
      on(ev, a, b) {
        const key = typeof a === 'string' ? `${ev}:${a}` : ev;
        handlers.set(key, typeof a === 'string' ? b : a);
      }
      queryRenderedFeatures() {
        return [{
          layer: { id: 'sa-q-lyr-coastal-munis' },
          properties: { city: 'South Padre Island', ve_buildings: 1180, cat1_share: '94.2%' }
        }];
      }
    }

    const mockMl = {
      Map: MockMap,
      Popup: MockPopup,
      NavigationControl: class {},
      AttributionControl: class {}
    };

    const result = await initQuestionMapPage(document, { maplibregl: mockMl });
    expect(result?.answer?.id).toBe(MOCK_ANSWER.id);
    expect(fetchMock).toHaveBeenCalledWith(
      '/956maps/answers/cat1-cat3-cat5-surge-coastal-cities-billions.json',
      expect.anything()
    );
    expect(sources.size).toBe(2);
    expect(layers.size).toBe(3);
    expect(fitBoundsMock).toHaveBeenCalledWith(
      [[-97.35, 25.95], [-97.12, 26.22]],
      { padding: 36, maxZoom: 14, duration: 0 }
    );

    const checkboxes = document.querySelectorAll('.sa-q-layer-toggle input[type="checkbox"]');
    expect(checkboxes).toHaveLength(2);
    expect(document.querySelectorAll('.sa-q-legend-item')).toHaveLength(4);

    checkboxes[0].checked = false;
    checkboxes[0].dispatchEvent(new Event('change'));
    expect(checkboxes[0].closest('.sa-q-layer-toggle').classList.contains('is-off')).toBe(true);
    expect(visibilityState.get('sa-q-lyr-coastal-munis')).toBe('none');
    expect(visibilityState.get('sa-q-lyr-coastal-munis-outline')).toBe('none');
    expect(document.querySelectorAll('.sa-q-legend-item')).toHaveLength(1);

    checkboxes[0].checked = true;
    checkboxes[0].dispatchEvent(new Event('change'));
    handlers.get('mouseenter:sa-q-lyr-coastal-munis')();
    expect(canvasStyle.cursor).toBe('pointer');
    handlers.get('mouseleave:sa-q-lyr-coastal-munis')();
    expect(canvasStyle.cursor).toBe('');

    handlers.get('click')({ point: [100, 100], lngLat: { lng: -97.1681, lat: 26.1118 } });
    const inspector = document.querySelector('.sa-q-inspector');
    expect(inspector.hidden).toBe(false);
    expect(inspector.textContent).toContain('South Padre Island');
    expect(inspector.textContent).toContain('1,180');
    expect(popupSetHtmlMock).toHaveBeenCalledTimes(1);

    inspector.querySelector('.sa-q-inspector-close').click();
    expect(inspector.hidden).toBe(true);
    expect(popupRemoveMock).toHaveBeenCalledTimes(1);

    wireCopyButtons(document);
    const [shareBtn, sqlBtn] = document.querySelectorAll('.copy-btn');
    shareBtn.click();
    await flushPromises();
    expect(writeTextMock).toHaveBeenCalledWith(shareUrl);
    expect(shareBtn.textContent).toBe('Copied');

    sqlBtn.click();
    await flushPromises();
    expect(writeTextMock).toHaveBeenCalledWith('SELECT 1;');
    expect(sqlBtn.textContent).toBe('Copied');
  });

  it('shows a graceful error notice when answer fetch fails in hydrateQuestionMap', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }));
    document.body.innerHTML = '<div id="sa-q-map-root" data-question-id="missing-slug" data-base-url="/956maps/"></div>';
    const root = document.getElementById('sa-q-map-root');
    const result = await hydrateQuestionMap(root);
    expect(result).toBeNull();
    expect(root.querySelector('.sa-q-map-notice')?.textContent).toContain('404');
  });
});
