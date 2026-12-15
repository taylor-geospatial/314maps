import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import homeConfig from '../../config/home.config';
import { FEATURED_AGENT_QUESTIONS, QUESTION_THEMES, TOTAL_AGENT_QUESTIONS, questionShareUrl } from '../../src/data/saAgentQuestions';
import { REMAINING_AGENT_QUESTIONS } from '../../src/data/saAgentQuestionsAll';
import { getAnswerHeadline, getAnswerTeaser, SA_ANSWER_TEASERS } from '../../src/data/saAnswerTeasers';
import { COPY_PROMPT_LABEL } from '../../src/utils/saConstants';
import SaQuestionAnswer from '../../src/views/SaQuestionAnswer.vue';
import {
  hydrateQuestionMap,
  initQuestionMapPage,
  wireCopyButtons,
  wireSummaryToggle
} from '../../src/question-map-entry';
import {
  ST_LOUIS_DEFAULT_BBOX,
  buildColorExpression,
  buildMapLibreLayerSpecs,
  buildRadiusExpression,
  clearQuestionAnswerCache,
  escapeHtml,
  featureBounds,
  fetchQuestionAnswer,
  formatFeatureTooltip,
  normalizeBbox,
  questionMapBounds
} from '../../src/utils/saQuestionMapStyle';

// 'tornado-2025-lra-footprint-permit-recovery' is FEATURED_AGENT_QUESTIONS[0];
// datasets: ['tornado-damage-2025', 'parcels', 'lra-property', 'electrical-permits', 'holc-redlining'].
const MOCK_ANSWER = {
  id: 'tornado-2025-lra-footprint-permit-recovery',
  generatedAt: '2026-12-07',
  shortAnswer: 'The May 2025 tornado corridor overlaps hundreds of LRA-owned parcels concentrated in 1930s HOLC "D"-grade neighborhoods.',
  headline: 'The May 2025 Tornado Path Cuts Through Decades of LRA Land-Bank Ownership',
  summary:
    'Joining the NWS damage path and assessor parcels with the LRA inventory and 1930s HOLC grades shows how much of the storm corridor was already city-owned, vacant land before the tornado hit.',
  kpis: [
    { label: 'Parcels in damage path', value: '1,640', detail: 'Within 50 m of the NWS corridor' },
    { label: 'LRA-owned parcels', value: '210', detail: 'Already city land bank' },
    { label: 'HOLC "D"-grade parcels', value: '38%', detail: 'Share of corridor parcels' }
  ],
  table: {
    title: 'Tornado Corridor Parcels by 1930s HOLC Grade',
    columns: [
      { key: 'grade', label: 'HOLC Grade', align: 'left' },
      { key: 'parcels', label: 'Corridor Parcels', align: 'right' },
      { key: 'lra_share', label: 'LRA-Owned Share', align: 'right' }
    ],
    rows: [
      { grade: 'D', parcels: '624', lra_share: '22.0%' },
      { grade: 'C', parcels: '540', lra_share: '14.5%' },
      { grade: 'B', parcels: '310', lra_share: '6.2%' }
    ]
  },
  caveats: 'tornado-damage-2025 has 287 rows (one path polygon plus 286 NWS survey points); never count the points as buildings.',
  sql: "SELECT holc.grade, COUNT(*) AS parcels\nFROM read_parquet('https://data.source.coop/tge-labs/st-louis-open-data-mirror/urban-development-and-planning/parcels/parcels.parquet') AS parcels;",
  map: {
    title: 'May 2025 Tornado Corridor & LRA Ownership',
    subtitle: 'Click any parcel polygon or marker to inspect ownership and HOLC grade.',
    bbox: [-90.25, 38.65, -90.18, 38.72],
    layers: [
      {
        id: 'corridor-parcels',
        name: 'Corridor parcels',
        type: 'fill',
        paint: {
          mode: 'step',
          property: 'parcels',
          stops: [[0, '#e6dfd3'], [100, '#d98a5f'], [500, '#a84220']],
          defaultColor: '#9ca3af',
          fillOpacity: 0.72,
          strokeColor: '#3d2f28',
          strokeWidth: 1.2
        },
        legend: [
          { color: '#e6dfd3', label: 'Under 100 parcels' },
          { color: '#d98a5f', label: '100 to 500' },
          { color: '#a84220', label: 'Over 500' }
        ],
        tooltipTitle: 'grade',
        tooltipFields: [
          { key: 'parcels', label: 'Corridor parcels' },
          { key: 'lra_share', label: 'LRA-owned share' }
        ],
        geojson: { type: 'FeatureCollection', features: [] }
      },
      {
        id: 'lra-points',
        name: 'LRA-owned sites',
        type: 'circle',
        paint: {
          mode: 'solid',
          circleColor: '#1b5e63',
          radiusProperty: 'parcels',
          radiusRange: [5, 14],
          circleOpacity: 0.9
        },
        legend: [{ color: '#1b5e63', label: 'LRA-owned cluster' }],
        tooltipTitle: 'grade',
        tooltipFields: [{ key: 'parcels', label: 'Corridor parcels' }],
        geojson: {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [-90.2203, 38.6757] },
              properties: { grade: 'D', parcels: 624 }
            }
          ]
        }
      }
    ]
  }
};

// Shaped like the real payloads: one unbroken string of several long,
// statistic-heavy sentences (the published summaries run 1.1k-3.6k characters
// with no newline anywhere).
const LONG_SUMMARY = [
  'Joining the NWS damage path and assessor parcels with the LRA inventory and 1930s HOLC grades shows how much of the storm corridor was already city-owned, vacant land before the tornado hit, and the answer is a quarter of it.',
  'Of the 1,640 parcels within 50 m of the corridor, 210 were already held by the LRA land bank, and 38% of the corridor sits inside a 1930s HOLC "D"-graded neighborhood in St. Louis.',
  'Electrical permits pulled since the storm cluster outside the land-bank parcels, so the blocks with the most city-owned land are also the blocks with the least measurable rebuilding activity so far.',
  'The U.S. Census Bureau tract estimates for the same corridor are too noisy to split by tenure, e.g. owner versus renter, so the parcel file is the only usable basis for this comparison.'
].join(' ');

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

  it('builds fill specs for "property" paint mode, reading a per-feature baked hex (vac-by-ward pattern)', () => {
    const spec = buildMapLibreLayerSpecs({
      id: 'vac-by-ward',
      name: 'Ward vacancy',
      type: 'fill',
      paint: {
        mode: 'property',
        property: 'fill',
        fillOpacity: 0.7,
        strokeColor: '#3d2f28',
        strokeWidth: 0.75
      },
      geojson: {
        type: 'FeatureCollection',
        features: [
          { type: 'Feature', geometry: { type: 'Polygon', coordinates: [] }, properties: { ward: '1', fill: '#fde8e0' } }
        ]
      }
    });

    // No fillColor/defaultColor set on this layer, so the coalesce fallback is the
    // module's DEFAULT_FILL_COLOR (used only if a feature is somehow missing `fill`).
    expect(spec.layers[0].paint['fill-color']).toEqual(['coalesce', ['get', 'fill'], '#1b5e63']);
    expect(buildColorExpression({ mode: 'property', property: 'fill', defaultColor: '#9ca3af' }))
      .toEqual(['coalesce', ['get', 'fill'], '#9ca3af']);
  });

  it('builds fill specs for "continuous" paint mode as a linear interpolation across numeric stops', () => {
    const spec = buildMapLibreLayerSpecs({
      id: 'nbhd-match-rate',
      name: 'License match rate',
      type: 'fill',
      paint: {
        mode: 'continuous',
        property: 'match_pct',
        stops: [[50, '#c06a45'], [0, '#f2e9df'], [75, '#99432a'], [25, '#e3c6a8']],
        defaultColor: '#9ca3af',
        fillOpacity: 0.6
      },
      geojson: { type: 'FeatureCollection', features: [] }
    });

    const fillColor = spec.layers[0].paint['fill-color'];
    expect(fillColor[0]).toBe('case');
    expect(fillColor[2]).toBe('#9ca3af');
    expect(fillColor[3]).toEqual([
      'interpolate',
      ['linear'],
      ['to-number', ['get', 'match_pct'], 0],
      0,
      '#f2e9df',
      25,
      '#e3c6a8',
      50,
      '#c06a45',
      75,
      '#99432a'
    ]);
  });

  it('builds fill specs for "categorical" paint mode from an object category map, like "match" from pairs', () => {
    const spec = buildMapLibreLayerSpecs({
      id: 'city-floodplain',
      name: 'Floodplain zones',
      type: 'fill',
      paint: {
        mode: 'categorical',
        property: 'zone',
        categories: {
          AE: '#2166ac',
          '0.2 PCT ANNUAL CHANCE FLOOD HAZARD': '#92c5de',
          'X PROTECTED BY LEVEE': '#f4a582'
        },
        defaultColor: '#9ca3af',
        fillOpacity: 0.55
      },
      geojson: { type: 'FeatureCollection', features: [] }
    });

    expect(spec.layers[0].paint['fill-color']).toEqual([
      'match',
      ['to-string', ['coalesce', ['get', 'zone'], '']],
      'AE',
      '#2166ac',
      '0.2 PCT ANNUAL CHANCE FLOOD HAZARD',
      '#92c5de',
      'X PROTECTED BY LEVEE',
      '#f4a582',
      '#9ca3af'
    ]);
  });

  it('honors strokeColor as the line color for standalone "line" layers (no separate lineColor key)', () => {
    const spec = buildMapLibreLayerSpecs({
      id: 'neighborhoods',
      name: 'Neighborhood boundaries',
      type: 'line',
      paint: {
        strokeColor: '#b0a89e',
        strokeWidth: 0.6
      },
      geojson: { type: 'FeatureCollection', features: [] }
    });

    expect(spec.layers[0].paint['line-color']).toBe('#b0a89e');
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

  it('normalizes valid St. Louis bboxes and falls back cleanly on invalid ones', () => {
    expect(normalizeBbox([-90.3, 38.55, -90.15, 38.7])).toEqual([
      [-90.3, 38.55],
      [-90.15, 38.7]
    ]);
    expect(normalizeBbox([-90.15, 38.7, -90.3, 38.55])).toEqual([
      [ST_LOUIS_DEFAULT_BBOX[0], ST_LOUIS_DEFAULT_BBOX[1]],
      [ST_LOUIS_DEFAULT_BBOX[2], ST_LOUIS_DEFAULT_BBOX[3]]
    ]);
    expect(normalizeBbox(null)).toEqual([
      [ST_LOUIS_DEFAULT_BBOX[0], ST_LOUIS_DEFAULT_BBOX[1]],
      [ST_LOUIS_DEFAULT_BBOX[2], ST_LOUIS_DEFAULT_BBOX[3]]
    ]);
  });

  // Every answer JSON declares a map.bbox and every one of them is
  // hand-authored, so a well-framed map used to be luck: the tornado answers
  // declare a box much larger than their corridor (it lands in a corner) and
  // the flood-closure answer declares one smaller than its data (it clips).
  // The features are embedded in the answer, so the real extent is free.
  it('fits question maps to the geometry they draw, not the declared bbox', () => {
    const layers = [
      {
        id: 'corridor',
        geojson: {
          type: 'FeatureCollection',
          features: [{
            type: 'Feature',
            geometry: {
              type: 'Polygon',
              coordinates: [[[-90.33, 38.63], [-89.97, 38.63], [-89.97, 38.79], [-90.33, 38.79], [-90.33, 38.63]]]
            }
          }]
        }
      },
      {
        id: 'holc',
        geojson: {
          type: 'FeatureCollection',
          features: [{
            type: 'Feature',
            geometry: { type: 'MultiPoint', coordinates: [[-90.39, 38.52], [-90.2, 38.7]] }
          }]
        }
      }
    ];

    // The union of both layers -- including the HOLC layer that falls outside
    // the tornado answer's declared bbox and used to be cut off.
    expect(featureBounds(layers)).toEqual([[-90.39, 38.52], [-89.97, 38.79]]);

    // A single point has no extent; it gets a small box rather than a NaN zoom.
    expect(featureBounds([{
      geojson: {
        type: 'FeatureCollection',
        features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [-90.2, 38.6] } }]
      }
    }])).toEqual([[-90.2025, 38.5975], [-90.1975, 38.6025]]);

    expect(featureBounds([])).toBeNull();
    expect(featureBounds(null)).toBeNull();
    expect(featureBounds([{ geojson: { type: 'FeatureCollection', features: [] } }])).toBeNull();

    // Geometry wins over the declared bbox...
    expect(questionMapBounds({ bbox: [-90.9, 38.52, -90.17, 38.78], layers }))
      .toEqual([[-90.39, 38.52], [-89.97, 38.79]]);
    // ...and the declared bbox is the fallback when nothing is drawn.
    expect(questionMapBounds({ bbox: [-90.3, 38.55, -90.15, 38.7], layers: [] }))
      .toEqual([[-90.3, 38.55], [-90.15, 38.7]]);
    expect(questionMapBounds(null)).toEqual([
      [ST_LOUIS_DEFAULT_BBOX[0], ST_LOUIS_DEFAULT_BBOX[1]],
      [ST_LOUIS_DEFAULT_BBOX[2], ST_LOUIS_DEFAULT_BBOX[3]]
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

    await expect(fetchQuestionAnswer('tornado-2025-lra-footprint-permit-recovery', { baseUrl: '/314maps/' }))
      .rejects.toThrow(/500/);

    const firstSuccess = await fetchQuestionAnswer('tornado-2025-lra-footprint-permit-recovery', { baseUrl: '/314maps/' });
    expect(firstSuccess.id).toBe(MOCK_ANSWER.id);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/314maps/answers/tornado-2025-lra-footprint-permit-recovery.json',
      expect.objectContaining({ headers: { Accept: 'application/json' } })
    );

    const cached = await fetchQuestionAnswer('tornado-2025-lra-footprint-permit-recovery', { baseUrl: '/314maps/' });
    expect(cached).toBe(firstSuccess);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('respects an already-aborted AbortSignal', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      fetchQuestionAnswer('tornado-2025-lra-footprint-permit-recovery', { signal: controller.signal, baseUrl: '/' })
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
      props: { id: 'tornado-2025-lra-footprint-permit-recovery' },
      global: {
        mocks: {
          $route: { params: { id: 'tornado-2025-lra-footprint-permit-recovery' } },
          $router: { push: pushMock }
        }
      }
    });

    await flushPromises();

    expect(wrapper.find('.sa-q-headline').text()).toBe(MOCK_ANSWER.headline);
    expect(wrapper.find('.sa-q-summary').text()).toContain('LRA inventory');

    const kpiCards = wrapper.findAll('.sa-q-kpi-card');
    expect(kpiCards).toHaveLength(3);
    expect(kpiCards[0].text()).toContain('1,640');

    const layerBtns = wrapper.findAll('.sa-q-layer-toggle');
    expect(layerBtns).toHaveLength(2);
    expect(wrapper.findAll('.sa-q-legend-item')).toHaveLength(4);

    await layerBtns[0].trigger('click');
    expect(layerBtns[0].attributes('aria-pressed')).toBe('false');
    expect(wrapper.findAll('.sa-q-legend-item')).toHaveLength(1);

    const headers = wrapper.findAll('.sa-q-table thead th');
    expect(headers.map(h => h.text())).toEqual(['HOLC Grade', 'Corridor Parcels', 'LRA-Owned Share']);
    expect(headers[1].classes()).toContain('is-right');
    const bodyRows = wrapper.findAll('.sa-q-table tbody tr');
    expect(bodyRows).toHaveLength(3);
    expect(bodyRows[0].text()).toContain('D');

    expect(wrapper.find('.sa-q-caveats').text()).toContain('tornado-damage-2025 has 287 rows');
    const dsPills = wrapper.findAll('.sa-q-ds-pill');
    expect(dsPills).toHaveLength(5);
    expect(dsPills[0].attributes('href')).toBe('#/safety-and-emergency/tornado-damage-2025/collection.json');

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
    expect(writeTextMock).toHaveBeenCalledWith(questionShareUrl('tornado-2025-lra-footprint-permit-recovery'));
    expect(shareBtn.text()).toContain('Copied');

    const relatedCards = wrapper.findAll('.sa-q-related-card');
    expect(relatedCards.length).toBeGreaterThanOrEqual(1);
    for (const card of relatedCards) {
      expect(card.attributes('href')).not.toContain('tornado-2025-lra-footprint-permit-recovery');
    }

    wrapper.unmount();
  });

  it('breaks a long summary into paragraphs, collapses all but the lead one, and expands from the Show more button', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ...MOCK_ANSWER, summary: LONG_SUMMARY })
    }));

    const wrapper = mount(SaQuestionAnswer, {
      props: { id: 'tornado-2025-lra-footprint-permit-recovery' },
      global: {
        mocks: {
          $route: { params: { id: 'tornado-2025-lra-footprint-permit-recovery' } }
        }
      }
    });

    await flushPromises();

    const paragraphs = wrapper.findAll('.sa-q-summary-body .sa-q-summary');
    expect(paragraphs.length).toBeGreaterThan(1);
    // Reflow only: the paragraphs still say exactly what the payload said.
    expect(paragraphs.map(p => p.text()).join(' ')).toBe(LONG_SUMMARY);

    const body = wrapper.find('.sa-q-summary-body');
    expect(body.attributes('id')).toBe('sa-q-summary');
    expect(body.classes()).toContain('is-collapsed');

    const toggle = wrapper.find('.sa-q-summary-toggle');
    expect(toggle.element.tagName).toBe('BUTTON');
    expect(toggle.attributes('type')).toBe('button');
    expect(toggle.attributes('aria-controls')).toBe('sa-q-summary');
    expect(toggle.attributes('aria-expanded')).toBe('false');
    expect(toggle.text()).toContain('Show more');

    await toggle.trigger('click');
    expect(wrapper.find('.sa-q-summary-body').classes()).not.toContain('is-collapsed');
    expect(wrapper.find('.sa-q-summary-toggle').attributes('aria-expanded')).toBe('true');
    expect(wrapper.find('.sa-q-summary-toggle').text()).toContain('Show less');

    await toggle.trigger('click');
    expect(wrapper.find('.sa-q-summary-body').classes()).toContain('is-collapsed');
    expect(wrapper.find('.sa-q-summary-toggle').attributes('aria-expanded')).toBe('false');

    wrapper.unmount();
  });

  it('offers no toggle for a summary short enough to read whole, and keeps the map above the key numbers', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => MOCK_ANSWER
    }));

    const wrapper = mount(SaQuestionAnswer, {
      props: { id: 'tornado-2025-lra-footprint-permit-recovery' },
      global: {
        mocks: {
          $route: { params: { id: 'tornado-2025-lra-footprint-permit-recovery' } }
        }
      }
    });

    await flushPromises();

    expect(wrapper.findAll('.sa-q-summary')).toHaveLength(1);
    expect(wrapper.find('.sa-q-summary-toggle').exists()).toBe(false);
    expect(wrapper.find('.sa-q-summary-body').classes()).not.toContain('is-collapsed');

    // The KPI strip is 334px of cards; above the map it buried the map below a
    // 900px viewport, so the map section must come first in document order.
    const sections = wrapper.findAll('.sa-q-article > section');
    const order = sections.map(s => s.classes().find(c => c.startsWith('sa-q-')));
    expect(order.indexOf('sa-q-map-section')).toBeGreaterThanOrEqual(0);
    expect(order.indexOf('sa-q-map-section')).toBeLessThan(order.indexOf('sa-q-kpis'));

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
    expect(wrapper.find('.sa-q-error-actions').text()).toContain(COPY_PROMPT_LABEL);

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

    await wrapper.find('#sa-q-index-search').setValue('tornado');
    const filtered = wrapper.findAll('.sa-q-index-card');
    expect(filtered.length).toBeGreaterThanOrEqual(1);
    expect(filtered.length).toBeLessThan(TOTAL_AGENT_QUESTIONS);

    await wrapper.find('.sa-q-search-clear').trigger('click');
    expect(wrapper.findAll('.sa-q-index-card')).toHaveLength(TOTAL_AGENT_QUESTIONS);

    const surgeTab = wrapper
      .findAll('.sa-q-theme-tab')
      .find(t => t.text().includes('Water, Trees & Risk'));
    await surgeTab.trigger('click');
    expect(wrapper.findAll('.sa-q-index-card')).toHaveLength(
      QUESTION_THEMES.find(t => t.id === 'water-trees-and-risk').count
    );

    wrapper.unmount();
  });

  // Back out of an answer used to land on an unfiltered list scrolled to the
  // top. The filter is URL state now (?q=&theme=), written with replace so
  // typing does not cost one Back press per character.
  it('round-trips the questions-list filter through the URL', async () => {
    const replace = vi.fn(() => Promise.resolve());
    const route = { params: {}, query: { q: 'tornado', theme: 'water-trees-and-risk' } };
    const wrapper = mount(SaQuestionAnswer, {
      global: {
        mocks: {
          $route: route,
          $router: { replace }
        }
      }
    });

    await flushPromises();

    // Restored from the URL, not reset to the full list.
    expect(wrapper.find('#sa-q-index-search').element.value).toBe('tornado');
    const activeTab = wrapper
      .findAll('.sa-q-theme-tab')
      .find(t => t.attributes('aria-selected') === 'true');
    expect(activeTab.text()).toContain('Water, Trees & Risk');

    // And a change writes back, without pushing a history entry.
    replace.mockClear();
    await wrapper.find('#sa-q-index-search').setValue('vacancy');
    await flushPromises();
    expect(replace).toHaveBeenCalledWith({ query: { q: 'vacancy', theme: 'water-trees-and-risk' } });

    // Clearing drops the key rather than leaving ?q= in the URL.
    replace.mockClear();
    await wrapper.find('.sa-q-search-clear').trigger('click');
    await flushPromises();
    expect(replace).toHaveBeenCalledWith({ query: { theme: 'water-trees-and-risk' } });

    wrapper.unmount();
  });

  it('ignores an unknown theme in the URL instead of filtering everything out', async () => {
    const wrapper = mount(SaQuestionAnswer, {
      global: {
        mocks: {
          $route: { params: {}, query: { theme: 'not-a-theme' } },
          $router: { replace: vi.fn(() => Promise.resolve()) }
        }
      }
    });

    await flushPromises();
    expect(wrapper.findAll('.sa-q-index-card')).toHaveLength(TOTAL_AGENT_QUESTIONS);

    wrapper.unmount();
  });
});

describe('public/answers/*.json integrity (generated St. Louis answers, synced 1:1 with saAnswerTeasers.js)', () => {
  it('has exactly 50 published answer JSON files, a teaser entry for every question, and parseable payloads', () => {
    const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
    const answersDir = resolve(rootDir, 'public/answers');
    const allQuestions = [...FEATURED_AGENT_QUESTIONS, ...REMAINING_AGENT_QUESTIONS];

    expect(existsSync(answersDir)).toBe(true);
    expect(allQuestions).toHaveLength(50);

    // scripts/generate-teasers.mjs regenerates src/data/saAnswerTeasers.js from
    // these files; every one of the 50 curated questions now has an answer.
    const files = readdirSync(answersDir).filter(f => f.endsWith('.json'));
    expect(files).toHaveLength(50);
    expect(Object.keys(SA_ANSWER_TEASERS)).toHaveLength(50);

    for (const q of allQuestions) {
      const answerPath = resolve(answersDir, `${q.id}.json`);
      expect(existsSync(answerPath)).toBe(true);

      const parsed = JSON.parse(readFileSync(answerPath, 'utf8'));
      expect(parsed.id).toBe(q.id);
      expect(typeof parsed.generatedAt).toBe('string');
      expect(parsed.generatedAt.length).toBeGreaterThan(0);
      // caveats must be a STRING -- SaQuestionAnswer.vue renders it directly
      // as text and does not handle an array/object shape.
      expect(typeof parsed.caveats).toBe('string');

      // getAnswerTeaser/getAnswerHeadline must read the same shortAnswer/
      // headline straight out of the answer JSON, with no throw.
      expect(getAnswerTeaser(q.id)).toBe(parsed.shortAnswer.trim());
      expect(getAnswerHeadline(q.id)).toBe(parsed.headline.trim());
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

    const shareUrl = `${String(homeConfig.siteUrl).replace(/\/+$/, '')}/questions/tornado-2025-lra-footprint-permit-recovery/`;
    document.body.innerHTML = `
      <button type="button" class="copy-btn" data-copy-text="${shareUrl}" data-copy-label="Share map link">Share map link</button>
      <button type="button" class="copy-btn" data-copy-text="SELECT 1;" data-copy-label="Copy SQL">Copy SQL</button>
      <div id="sa-q-map-root" data-question-id="tornado-2025-lra-footprint-permit-recovery" data-base-url="/314maps/"></div>
    `;

    const sources = new Map();
    const layers = new Map();
    const visibilityState = new Map();
    const handlers = new Map();
    const fitBoundsMock = vi.fn();
    const resizeMock = vi.fn();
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
      resize() { resizeMock(); }
      fitBounds(...args) { fitBoundsMock(...args); }
      getCanvas() { return { style: canvasStyle }; }
      on(ev, a, b) {
        const key = typeof a === 'string' ? `${ev}:${a}` : ev;
        handlers.set(key, typeof a === 'string' ? b : a);
      }
      queryRenderedFeatures() {
        return [{
          layer: { id: 'sa-q-lyr-corridor-parcels' },
          properties: { grade: 'D', parcels: 624 }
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
      '/314maps/answers/tornado-2025-lra-footprint-permit-recovery.json',
      expect.anything()
    );
    expect(sources.size).toBe(2);
    expect(layers.size).toBe(3);
    // Fits the geometry the answer actually draws (one LRA point, padded to a
    // box), NOT the answer's hand-authored map.bbox of [-90.25, 38.65,
    // -90.18, 38.72] -- and measures the stage before framing it.
    expect(resizeMock).toHaveBeenCalled();
    expect(fitBoundsMock).toHaveBeenCalledWith(
      [[-90.2228, 38.6732], [-90.2178, 38.6782]],
      { padding: 36, maxZoom: 14, duration: 0 }
    );

    const checkboxes = document.querySelectorAll('.sa-q-layer-toggle input[type="checkbox"]');
    expect(checkboxes).toHaveLength(2);
    expect(document.querySelectorAll('.sa-q-legend-item')).toHaveLength(4);

    checkboxes[0].checked = false;
    checkboxes[0].dispatchEvent(new Event('change'));
    expect(checkboxes[0].closest('.sa-q-layer-toggle').classList.contains('is-off')).toBe(true);
    expect(visibilityState.get('sa-q-lyr-corridor-parcels')).toBe('none');
    expect(visibilityState.get('sa-q-lyr-corridor-parcels-outline')).toBe('none');
    expect(document.querySelectorAll('.sa-q-legend-item')).toHaveLength(1);

    checkboxes[0].checked = true;
    checkboxes[0].dispatchEvent(new Event('change'));
    handlers.get('mouseenter:sa-q-lyr-corridor-parcels')();
    expect(canvasStyle.cursor).toBe('pointer');
    handlers.get('mouseleave:sa-q-lyr-corridor-parcels')();
    expect(canvasStyle.cursor).toBe('');

    handlers.get('click')({ point: [100, 100], lngLat: { lng: -97.1681, lat: 26.1118 } });
    const inspector = document.querySelector('.sa-q-inspector');
    expect(inspector.hidden).toBe(false);
    expect(inspector.textContent).toContain('D');
    expect(inspector.textContent).toContain('624');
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

  it('expands the static page summary from the Show more button and collapses it again', () => {
    // The markup scripts/generate-seo.mjs emits for every answer page.
    document.body.innerHTML = `
      <div class="summary-block">
        <div id="answer-summary" class="summary-body is-collapsed">
          <p class="lead">Lead paragraph.</p>
          <p class="lead">Second paragraph.</p>
        </div>
        <button type="button" class="summary-toggle" aria-expanded="false" aria-controls="answer-summary" data-more-label="Show more" data-less-label="Show less">Show more</button>
      </div>
    `;

    wireSummaryToggle(document);

    const body = document.getElementById('answer-summary');
    const toggle = document.querySelector('.summary-toggle');

    toggle.click();
    expect(body.classList.contains('is-collapsed')).toBe(false);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.textContent).toBe('Show less');

    toggle.click();
    expect(body.classList.contains('is-collapsed')).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toBe('Show more');
  });

  it('shows a graceful error notice when answer fetch fails in hydrateQuestionMap', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }));
    document.body.innerHTML = '<div id="sa-q-map-root" data-question-id="missing-slug" data-base-url="/314maps/"></div>';
    const root = document.getElementById('sa-q-map-root');
    const result = await hydrateQuestionMap(root);
    expect(result).toBeNull();
    expect(root.querySelector('.sa-q-map-notice')?.textContent).toContain('404');
  });
});
