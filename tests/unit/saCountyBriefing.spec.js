import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { pointBoxDistanceM } from '../../src/utils/saCountyBriefing';
import { boxDistanceM, median } from '../../src/utils/saCityInsights';
import { COUNTY_BASE, DEFAULT_BASE, resolveJoinedLayer, resolvePmtilesUrl } from '../../src/utils/saLayerResolve';
import {
  floodReadingFor,
  medianIncomePlain,
  placeSlug,
  wardPageUrl
} from '../../src/utils/saPlainLanguage';
import { buildCivicDirectory } from '../../src/utils/saReportExport';
import { buildRiskMeterRows, CITY_ONLY_COVERAGES } from '../../src/utils/saReportMeta';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..');

const meters = coverage =>
  buildRiskMeterRows({
    lead: { level: 0, word: 'Mostly resolved' },
    vacancy: { level: 0, word: 'Checked — none within ~500 ft' },
    holc: { level: 2, word: 'Hazardous' },
    market: { level: 0, word: 'Strong market' },
    flood: { level: 2, word: 'High' },
    floodRelevant: true,
    coverage
  });

describe('coverage-aware briefing rows', () => {
  it('measures city layers inside the city and only labels them outside it', () => {
    const city = meters('city');
    expect(city.map(r => r.key)).toEqual(['lead', 'vacancy', 'holc', 'market', 'flood']);
    expect(city.every(r => r.cityOnly === false)).toBe(true);

    const county = meters('municipal');
    // Same rows, same order -- what changes is that four of them stop claiming
    // to have measured anything.
    expect(county.map(r => r.key)).toEqual(['lead', 'vacancy', 'holc', 'market', 'flood']);
    expect(county.filter(r => r.cityOnly).map(r => r.key)).toEqual(['lead', 'vacancy', 'holc', 'market']);
    for (const row of county.filter(r => r.cityOnly)) {
      expect(row.cityOnlyNote).toMatch(/city/i);
    }
  });

  it('keeps Flood measured outside the city, because the county has its own FEMA delivery', () => {
    const flood = meters('municipal').find(r => r.key === 'flood');
    expect(flood.cityOnly).toBe(false);
    expect(flood.info.word).toBe('High');
  });

  it('still drops Flood entirely when no floodplain is near, on either side of the line', () => {
    for (const coverage of ['city', 'municipal']) {
      const rows = buildRiskMeterRows({
        lead: { level: 0 },
        vacancy: { level: 0 },
        holc: { level: 0 },
        market: { level: 0 },
        flood: { level: 0 },
        floodRelevant: false,
        coverage
      });
      expect(rows.map(r => r.key)).toEqual(['lead', 'vacancy', 'holc', 'market']);
    }
  });

  it("treats the pre-resolution 'region' coverage as outside the city", () => {
    // A point that resolved to no city boundary and no mirrored municipality
    // keeps `region`. Measuring city layers there would be the same false zero.
    expect(CITY_ONLY_COVERAGES.has('region')).toBe(true);
    expect(CITY_ONLY_COVERAGES.has('city')).toBe(false);
    expect(meters('region').filter(r => r.cityOnly)).toHaveLength(4);
  });
});

describe('bbox distance', () => {
  it('is zero inside the box and grows outside it', () => {
    const box = { xmin: -90.4, xmax: -90.39, ymin: 38.57, ymax: 38.58 };
    expect(pointBoxDistanceM(box, -90.395, 38.575)).toBe(0);
    expect(boxDistanceM(box, -90.395, 38.575)).toBe(0);
    // One hundredth of a degree of latitude north of the top edge.
    expect(pointBoxDistanceM(box, -90.395, 38.59)).toBeCloseTo(1105.7, 0);
  });

  it('never returns a finite distance for a missing box', () => {
    expect(pointBoxDistanceM(null, -90, 38)).toBe(Infinity);
    expect(boxDistanceM({ xmin: null }, -90, 38)).toBe(Infinity);
  });
});

describe('median', () => {
  it('ignores non-numbers and averages the middle pair', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(3);
    expect(median([null, undefined, Number.NaN])).toBeNull();
    expect(median([])).toBeNull();
  });
});

describe('layer resolution', () => {
  const entries = new Map([
    ['council-districts', { id: 'council-districts', dataUrl: `${COUNTY_BASE}/county-services/council-districts/council-districts.parquet` }],
    ['property-sales', { id: 'property-sales', dataUrl: `${DEFAULT_BASE}/housing/property-sales/property-sales.parquet` }]
  ]);

  it('derives a county tileset from the indexed parquet URL', () => {
    expect(resolvePmtilesUrl(entries, COUNTY_BASE, 'council-districts', 'x/y.pmtiles', true))
      .toBe(`${COUNTY_BASE}/county-services/council-districts/council-districts.pmtiles`);
  });

  it('derives the published -joined GeoParquet sibling of a tabular collection', () => {
    expect(resolveJoinedLayer(entries, DEFAULT_BASE, 'property-sales', 'x/y.parquet').url)
      .toBe(`${DEFAULT_BASE}/housing/property-sales/property-sales-joined.parquet`);
  });

  it('degrades to null for a layer the index does not carry', () => {
    expect(resolvePmtilesUrl(entries, COUNTY_BASE, 'not-published', 'x/y.pmtiles', true)).toBeNull();
    expect(resolveJoinedLayer(entries, DEFAULT_BASE, 'not-published', 'x/y.parquet')).toBeNull();
  });

  it('never resolves county layers against the city base', () => {
    const url = resolvePmtilesUrl(new Map(), COUNTY_BASE, 'fire-districts', 'emergency-communications/fire-districts/fire-districts.pmtiles');
    expect(url.startsWith(COUNTY_BASE)).toBe(true);
    expect(url).not.toContain('/st-louis-open-data-mirror/');
  });
});

describe('ward page links', () => {
  it('zero-pads the ward number, because the unpadded path 404s', () => {
    expect(wardPageUrl(7)).toBe('https://www.stlouis-mo.gov/government/wards/07/index.cfm');
    expect(wardPageUrl('8')).toContain('/wards/08/');
    expect(wardPageUrl(14)).toContain('/wards/14/');
  });

  it('returns nothing rather than a broken link for a non-ward', () => {
    expect(wardPageUrl('')).toBe('');
    expect(wardPageUrl(0)).toBe('');
    expect(wardPageUrl('abc')).toBe('');
  });
});

describe('place-page slugs', () => {
  // The browser derives the slug; the generator reads it verbatim out of this
  // snapshot. If the snapshot ever adopts a different convention this test is
  // what notices, instead of the site linking to a 404.
  const snapshot = JSON.parse(
    readFileSync(join(repoRoot, 'scripts', 'stl_neighborhoods_summary.json'), 'utf8')
  );

  it('reproduces every slug in the generator snapshot', () => {
    const subs = snapshot.subdivisions || [];
    expect(subs.length).toBe(88);
    const wrong = subs
      .filter(s => placeSlug(s.name) !== s.slug)
      .map(s => `${s.name} -> ${placeSlug(s.name)} (expected ${s.slug})`);
    expect(wrong).toEqual([]);
  });

  it("drops apostrophes rather than turning them into separators", () => {
    // "O'Fallon" is `ofallon`, not `o-fallon` -- the one case where the obvious
    // slugifier produces a dead link.
    expect(placeSlug("O'Fallon")).toBe('ofallon');
    expect(placeSlug("O'Fallon Park")).toBe('ofallon-park');
    expect(placeSlug('Bellefontaine/Calvary Cemetery')).toBe('bellefontaine-calvary-cemetery');
    expect(placeSlug('Tower Grove South')).toBe('tower-grove-south');
  });
});

describe('county tract median household income', () => {
  // Real probe value for the Kirkwood tract (29189221900), via
  // `tract-income.parquet`: 110804.0.
  const KIRKWOOD_GEOID = '29189221900';
  const KIRKWOOD_NAME = 'Census Tract 2219, St. Louis County, Missouri';
  const KIRKWOOD_INCOME = 110804;

  it('formats the Kirkwood probe value as a real dollar figure', () => {
    const r = medianIncomePlain(KIRKWOOD_INCOME);
    expect(r.text).toBe('$110,804');
    expect(r.suppressed).toBe(false);
    expect(r.topCoded).toBe(false);
  });

  it("falls back to the national tract (nationalTract) for the civic-directory row when there is no city equityTract", () => {
    // A county point has no acs-block-groups coverage at all, so
    // buildCivicDirectory must read nationalTract instead -- the same row
    // builder PDF and PPTX both consume via buildReportModel, not a
    // renderer-specific fork.
    const rows = buildCivicDirectory({
      coverage: 'municipal',
      municipality: 'KIRKWOOD',
      nationalTract: { geoid: KIRKWOOD_GEOID, name: KIRKWOOD_NAME, medianIncome: KIRKWOOD_INCOME }
    });
    const row = rows.find(r => r.label === 'Census Tract & Income');
    expect(row.value).toBe('Tract 2219 · $110,804 median household income (ACS)');
  });

  it('never prefers the national tract over a city equityTract when both are present', () => {
    const rows = buildCivicDirectory({
      coverage: 'city',
      equityTract: { geoid: '295101255002', name: '29510125500', medianIncome: 39505 },
      nationalTract: { geoid: '295101255002', name: 'Census Tract 1255', medianIncome: 60000 }
    });
    const row = rows.find(r => r.label === 'Census Tract & Income');
    expect(row.value).toBe('Tract 125500 · $39,505 median income');
  });

  it('renders the ACS top-code and a suppressed tract without claiming a real number', () => {
    const topCoded = buildCivicDirectory({
      coverage: 'region',
      nationalTract: { geoid: '06075010800', name: 'Census Tract 108', medianIncome: 250001 }
    });
    expect(topCoded.find(r => r.label === 'Census Tract & Income').value)
      .toBe('Tract 108 · $250k+ median household income (ACS)');

    const suppressed = buildCivicDirectory({
      coverage: 'region',
      nationalTract: { geoid: '06075010900', name: 'Census Tract 109', medianIncome: null }
    });
    expect(suppressed.find(r => r.label === 'Census Tract & Income').value).toBe('Tract 109');
  });

  it('reports "Not mapped" when neither tract source resolved', () => {
    const rows = buildCivicDirectory({ coverage: 'region' });
    expect(rows.find(r => r.label === 'Census Tract & Income').value).toBe('Not mapped');
  });
});

describe('flood reading', () => {
  it('reads a point just outside a mapped zone as outside it, not unmapped', () => {
    // The row only renders when a zone is within 250 m, so "Not mapped" beside a
    // floodplain 179 m away was filler. This is the exact Oakland case.
    const r = floodReadingFor({
      floodZone: null,
      floodNearby: { within: true, inside: false, distM: 179, radiusM: 250 }
    });
    expect(r.word).toBe('Outside the mapped zone');
    expect(r.code).toBe('nearest ~575 ft away');
    expect(r.level).toBe(0);
    expect(r.meaning).toContain('575 ft away');
  });

  it('still says "Not mapped" where nothing is near', () => {
    expect(floodReadingFor({ floodZone: null, floodNearby: { within: false } }).word).toBe('Not mapped');
    expect(floodReadingFor(null).word).toBe('Not mapped');
  });

  it('prefers the real zone whenever the point is inside one', () => {
    const r = floodReadingFor({
      floodZone: { zone: 'AE', subtype: '', highRisk: true },
      floodNearby: { within: true, inside: true, distM: 0 }
    });
    expect(r.level).toBe(2);
    expect(r.short).toBe('100-year floodplain');
  });
});
