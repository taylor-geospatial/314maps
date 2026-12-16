import { describe, expect, it } from 'vitest';
import { Link } from 'stac-js';
import homeConfig from '../../config/home.config';
import {
  allEntries,
  childKind,
  civicInterestScore,
  cleanBlurb,
  closeMatches,
  entriesById,
  filterEntries,
  fold,
  homeGroups,
  humanFileSize,
  hydrateFromIndex,
  isRaster,
  isSpatial,
  parquetSource,
  querySnippets,
  rowCountOf,
  slugFromUrl,
  sortEntries
} from '../../src/utils/saHome';
import { formatFeatureProperties, formatFieldValue, humanizeFieldName, pickFeatureTitle } from '../../src/utils/saFeatureFormat';
import { isInStLouisCity, projectPoint } from '../../src/utils/saProjections';
import { looksLikeAddressQuery, placeKindLabel, searchLocalPlaces } from '../../src/utils/saGeocoder';
import { locationRelevance, pickField } from '../../src/utils/saDuckdb';
import { cleanStacEntity } from '../../src/utils/saStacClean';
import {
  buildSidebarCategories,
  clearCatalogIndexCache,
  getCachedCatalogGroups,
  setCachedCatalogGroups
} from '../../src/utils/saCatalogIndex';

const BASE = 'https://data.source.coop/tge-labs/314maps';

function makeLink(href, title = '') {
  const link = new Link({ href, rel: 'child', title, type: 'application/json' });
  link.getAbsoluteUrl = () => href;
  return link;
}

function makeAsset(href, type, roles, size = null) {
  return {
    href,
    type,
    roles,
    ...(size != null ? { 'file:size': size } : {}),
    getAbsoluteUrl: () => href
  };
}

function makeCollection({ id, title, description = '', keywords = [], rowCount = null, fileSize = null, spatial = true, crs = null }) {
  const assets = [makeAsset(`${BASE}/x/${id}/${id}.parquet`, 'application/vnd.apache.parquet', ['data'], fileSize)];
  const columns = [{ name: 'OBJECTID', type: 'integer' }];
  if (spatial) {
    assets.push(makeAsset(`${BASE}/x/${id}/${id}.pmtiles`, 'application/vnd.pmtiles', ['visual'], 999));
    columns.push({ name: 'geometry', type: 'string' });
  }
  const fields = {
    keywords,
    'table:columns': columns,
    ...(crs ? { 'proj:code': crs } : {})
  };
  return {
    id,
    title,
    description,
    isCollection: true,
    isCatalog: false,
    ...(rowCount != null ? { 'table:row_count': rowCount } : {}),
    getMetadata: key => fields[key] ?? null,
    getThumbnails: () => [],
    getAssets: () => assets
  };
}

function entry(order, id, title, { description = '', keywords = [], groupId = 'g', groupTitle = 'Group', rowCount = null } = {}) {
  return { order, id, title, description, keywords, groupId, groupTitle, rowCount, url: `${BASE}/${groupId}/${id}/collection.json` };
}

describe('catalog accessors', () => {
  it('extracts slugs from catalog and collection URLs', () => {
    expect(slugFromUrl(`${BASE}/boundaries/catalog.json`)).toBe('boundaries');
    expect(slugFromUrl(`${BASE}/zoning-land-use/brownsville-zoning/collection.json`)).toBe('brownsville-zoning');
    expect(slugFromUrl('')).toBe('');
  });

  it('infers childKind from the loaded STAC object or the filename', () => {
    const catLink = makeLink('https://example.org/boundaries/catalog.json');
    const colLink = makeLink('https://example.org/boundaries/precincts/collection.json');
    expect(childKind(catLink, () => null)).toBe('catalog');
    expect(childKind(colLink, () => null)).toBe('collection');
    expect(childKind(catLink, () => ({ isCollection: true }))).toBe('collection');
  });

  it('expands categories into dataset entries, loaded or not', () => {
    const subUrl = `${BASE}/boundaries/catalog.json`;
    const loadedUrl = `${BASE}/boundaries/cameron-commissioner-precincts/collection.json`;
    const pendingUrl = `${BASE}/boundaries/cameron-county-boundary/collection.json`;
    const subCatalog = {
      id: 'boundaries',
      title: 'Boundaries',
      description: 'Civic districts.',
      isCatalog: true,
      isCollection: false,
      getStacLinksWithRel: rel => (rel === 'child'
        ? [makeLink(loadedUrl, 'Commissioner Precincts'), makeLink(pendingUrl, 'Cameron County Boundary')]
        : [])
    };
    const collection = makeCollection({
      id: 'cameron-commissioner-precincts',
      title: 'Commissioner Precincts',
      description: 'Four Cameron County commissioner precincts. Mirrored from the County.',
      rowCount: 4,
      fileSize: 204800
    });
    const store = new Map([[subUrl, subCatalog], [loadedUrl, collection]]);
    const groups = homeGroups([makeLink(subUrl, 'Boundaries')], url => store.get(url) || null);
    const [loaded, pending] = allEntries(groups);

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ id: 'boundaries', loaded: true });
    expect(loaded).toMatchObject({
      id: 'cameron-commissioner-precincts',
      order: 0,
      loaded: true,
      spatial: true,
      rowCount: 4,
      bytes: 204800,
      blurb: 'Four Cameron County commissioner precincts.',
      groupId: 'boundaries'
    });
    expect(pending).toMatchObject({
      id: 'cameron-county-boundary',
      title: 'Cameron County Boundary',
      order: 1,
      loaded: false,
      spatial: null,
      rowCount: null
    });
  });

  it('picks entries by id in the listed order and skips unknown ids', () => {
    const entries = [
      entry(0, 'alpha', 'Alpha'),
      entry(1, 'brownsville-zoning', 'Zoning'),
      entry(2, 'cameron-commissioner-precincts', 'Precincts')
    ];
    expect(entriesById(entries, ['cameron-commissioner-precincts', 'missing', 'brownsville-zoning']).map(e => e.id))
      .toEqual(['cameron-commissioner-precincts', 'brownsville-zoning']);
    expect(entriesById(null, ['a'])).toEqual([]);
  });

  it('formats file sizes', () => {
    expect(humanFileSize(204800)).toBe('200.0 KB');
    expect(humanFileSize(512)).toBe('512 B');
    expect(humanFileSize(0)).toBeNull();
  });

  it('reduces a description to its first sentence without markdown', () => {
    expect(cleanBlurb('Municipal limits for Soulard. Browse [314maps](https://example.org) for more.'))
      .toBe('Municipal limits for Soulard.');
    expect(cleanBlurb('a'.repeat(200), 20)).toBe(`${'a'.repeat(19)}…`);
    expect(cleanBlurb('')).toBe('');
  });

  it('handles missing inputs', () => {
    expect(rowCountOf(null)).toBeNull();
    expect(isSpatial(null)).toBe(false);
    expect(parquetSource(null)).toBeNull();
    expect(homeGroups(null, null)).toEqual([]);
  });
});

describe('search', () => {
  const entries = [
    entry(0, 'airport-hazard-overlay', 'Airport Hazard Overlay District', {
      description: 'Height limits near Cameron County airports.',
      groupId: 'zoning-land-use',
      groupTitle: 'Zoning & Land Use'
    }),
    entry(1, 'texas-colonias', 'Texas Colonias Boundaries', {
      description: 'Unincorporated colonias outside municipal zoning limits.',
      groupId: 'boundaries',
      groupTitle: 'Boundaries & Governance'
    }),
    entry(2, 'streets', 'Street Centerlines', {
      description: 'Street segments used for business licensing.',
      groupId: 'transportation',
      groupTitle: 'Transportation & Mobility'
    }),
    entry(3, 'brownsville-zoning', 'Brownsville Zoning Districts', {
      description: 'Base zoning for each lot.',
      keywords: ['zoning', 'land use'],
      groupId: 'zoning-land-use',
      groupTitle: 'Zoning & Land Use'
    }),
    entry(4, 'txdot-crashes-severe', 'Severe Crashes', {
      description: 'Serious injury and fatal traffic crashes reported to TxDOT.',
      keywords: ['crashes', 'safety'],
      groupId: 'transportation',
      groupTitle: 'Transportation & Mobility'
    })
  ];

  it('folds accents and case', () => {
    expect(fold('Río Grande')).toBe('rio grande');
  });

  it('returns everything in catalog order without a query', () => {
    expect(filterEntries(entries).map(e => e.order)).toEqual([0, 1, 2, 3, 4]);
    expect(filterEntries(entries, { category: 'zoning-land-use' }).map(e => e.id))
      .toEqual(['airport-hazard-overlay', 'brownsville-zoning']);
  });

  it('ranks a title match above description and category matches', () => {
    expect(filterEntries(entries, { query: 'zoning' }).map(e => e.id))
      .toEqual(['brownsville-zoning', 'airport-hazard-overlay', 'texas-colonias']);
  });

  it('matches word starts while typing, but not inside description words', () => {
    expect(filterEntries(entries, { query: 'zon' })[0].id).toBe('brownsville-zoning');
    expect(filterEntries(entries, { query: 'bus' })).toEqual([]);
    expect(filterEntries(entries, { query: 'tree' }).map(e => e.id)).toEqual(['streets']);
  });

  it('requires every query word to match', () => {
    expect(filterEntries(entries, { query: 'zoning districts' }).map(e => e.id))
      .toEqual(['brownsville-zoning', 'airport-hazard-overlay']);
    expect(filterEntries(entries, { query: 'zoning nothing' })).toEqual([]);
  });

  it('treats singular and plural as the same word', () => {
    expect(filterEntries(entries, { query: 'street' }).map(e => e.id)).toEqual(['streets']);
    expect(filterEntries(entries, { query: 'crashes' })[0].id).toBe('txdot-crashes-severe');
    expect(filterEntries(entries, { query: 'crash' })[0].id).toBe('txdot-crashes-severe');
  });

  it('offers close matches for a misspelled word', () => {
    expect(filterEntries(entries, { query: 'zonning' })).toEqual([]);
    expect(closeMatches(entries, { query: 'zonning' }).map(e => e.id)).toEqual(['brownsville-zoning']);
    expect(closeMatches(entries, { query: 'qwertyxyz' })).toEqual([]);
    expect(closeMatches(entries, { query: 'zo' })).toEqual([]);
    const tagged = [entry(0, 'ahod', 'Airport Hazard Overlay', { keywords: ['zoning'] }), entry(1, 'brownsville-zoning', 'Zoning Districts')];
    expect(closeMatches(tagged, { query: 'zonning' }).map(e => e.id)).toEqual(['brownsville-zoning', 'ahod']);
  });

  it('sorts by name or row count without changing the input', () => {
    const rows = [entry(0, 'b', 'Beta', { rowCount: 5 }), entry(1, 'a', 'Alpha', { rowCount: null }), entry(2, 'c', 'Gamma', { rowCount: 90 })];
    expect(sortEntries(rows, 'title').map(e => e.id)).toEqual(['a', 'b', 'c']);
    expect(sortEntries(rows, 'rows').map(e => e.id)).toEqual(['c', 'b', 'a']);
    expect(sortEntries(rows, '')).toBe(rows);
    expect(rows.map(e => e.id)).toEqual(['b', 'a', 'c']);
  });
});

describe('code snippets', () => {
  it('reads the data asset and reports geometry and CRS', () => {
    const spatial = makeCollection({ id: 'cameron-county-boundary', title: 'Cameron County Boundary', crs: 'EPSG:26915' });
    expect(parquetSource(spatial)).toEqual({
      url: `${BASE}/x/cameron-county-boundary/cameron-county-boundary.parquet`,
      spatial: true,
      raster: false,
      crs: 'EPSG:26915'
    });
    const table = makeCollection({ id: 'hud-fair-market-rents', title: 'HUD Fair Market Rents', spatial: false, crs: 'EPSG:26915' });
    expect(isSpatial(table)).toBe(false);
    expect(parquetSource(table)).toMatchObject({ spatial: false, crs: null });
  });

  it('names the CRS in spatial snippets and converts to lon/lat in Python', () => {
    const source = { url: `${BASE}/a.parquet`, spatial: true, crs: 'EPSG:26915' };
    const snippets = querySnippets(source);
    expect(snippets.duckdb).toContain('INSTALL spatial;');
    expect(snippets.duckdb).toContain('-- Geometry coordinates are in EPSG:26915.');
    expect(snippets.duckdb).toContain(source.url);
    expect(snippets.python).toContain('gpd.read_parquet');
    expect(snippets.python).toContain('gdf.to_crs(4326)');
    expect(querySnippets({ ...source, crs: 'EPSG:4326' }).python).not.toContain('to_crs');
  });

  it('uses pandas for tables and a fallback URL before anything has loaded', () => {
    const tabular = querySnippets({ url: `${BASE}/t.parquet`, spatial: false, crs: null });
    expect(tabular.duckdb).not.toContain('INSTALL spatial;');
    expect(tabular.python).toContain('pd.read_parquet');
    expect(querySnippets(null).duckdb).toContain('https://data.source.coop/tge-labs/st-louis-open-data-mirror/urban-development-and-planning/parcels/parcels.parquet');
  });
});

describe('index hydration and type filters', () => {
  const sampleIndex = {
    collections: [
      {
        id: 'cameron-commissioner-precincts',
        href: 'boundaries/cameron-commissioner-precincts/collection.json',
        subcatalog: 'boundaries',
        subcatalog_title: 'Boundaries & Governance',
        title: 'Commissioner Precincts',
        lead: 'Four Cameron County commissioner precincts.',
        keywords: ['precincts', 'districts'],
        spatial: true,
        crs: 'EPSG:4326',
        rows: 4,
        bytes: 40960,
        data: 'boundaries/cameron-commissioner-precincts/cameron-commissioner-precincts.parquet',
        thumbnail: 'boundaries/cameron-commissioner-precincts/thumbnail.png'
      },
      {
        id: 'hud-fair-market-rents',
        href: 'economy-demographics/hud-fair-market-rents/collection.json',
        subcatalog: 'economy-demographics',
        subcatalog_title: 'Economy & Demographics',
        title: 'HUD Fair Market Rents',
        lead: 'Small Area Fair Market Rents by ZIP code.',
        keywords: ['rent', 'housing'],
        spatial: false,
        rows: 19,
        bytes: 12000,
        data: 'economy-demographics/hud-fair-market-rents/hud-fair-market-rents.parquet'
      }
    ]
  };

  it('hydrates groups and entries directly from index.json', () => {
    const groups = hydrateFromIndex(sampleIndex, BASE);
    expect(groups).toHaveLength(2);
    const items = allEntries(groups);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      id: 'cameron-commissioner-precincts',
      url: `${BASE}/boundaries/cameron-commissioner-precincts/collection.json`,
      dataUrl: `${BASE}/boundaries/cameron-commissioner-precincts/cameron-commissioner-precincts.parquet`,
      // Declared thumbnails point at the CDN mirror (edge-cached a day),
      // with the publisher's own URL kept as the on-error fallback.
      thumbnail: 'https://tiles.portolan-sdi.org/thumbnails/x-314maps/boundaries/cameron-commissioner-precincts/thumbnail.png',
      thumbnailFallback: `${BASE}/boundaries/cameron-commissioner-precincts/thumbnail.png`,
      spatial: true,
      crs: 'EPSG:4326',
      rowCount: 4
    });
    expect(items[1]).toMatchObject({
      id: 'hud-fair-market-rents',
      spatial: false,
      crs: null,
      // No publisher thumbnail -> no CDN guess either: the placeholder
      // icon, never a guaranteed-404 image.
      thumbnail: null,
      thumbnailFallback: null
    });
  });

  it('filters entries by interactive map vs data table', () => {
    const items = allEntries(hydrateFromIndex(sampleIndex, BASE));
    expect(filterEntries(items, { type: 'map' }).map(e => e.id)).toEqual(['cameron-commissioner-precincts']);
    expect(filterEntries(items, { type: 'table' }).map(e => e.id)).toEqual(['hud-fair-market-rents']);
    expect(filterEntries(items, { type: 'all' })).toHaveLength(2);
  });
});

describe('St. Louis projections, local places, and location relevance', () => {
  it('validates St. Louis city bounds and projects Soulard to EPSG:26915 and EPSG:3857', () => {
    expect(isInStLouisCity(-90.1994, 38.6031)).toBe(true);
    expect(isInStLouisCity(-90.303, 38.6556)).toBe(true);
    expect(isInStLouisCity(-98.4861, 29.426)).toBe(false); // San Antonio
    const pt = projectPoint(-90.1994, 38.6031);
    // Soulard in NAD83 / UTM zone 15N is near (743880, 4276454).
    expect(pt.x26915).toBeGreaterThan(700000);
    expect(pt.x26915).toBeLessThan(800000);
    expect(pt.y26915).toBeGreaterThan(4250000);
    expect(pt.y26915).toBeLessThan(4300000);
    expect(pt.x3857).toBeLessThan(-10000000);
  });

  it('ranks local places and detects address-like queries (63xxx ZIPs)', () => {
    const places = [
      { k: 'municipality', n: 'Clayton', sub: 'St. Louis County city · 63105', c: [-90.3296, 38.6418] },
      { k: 'ward', n: 'Ward 7', sub: 'South St. Louis', c: [-90.26, 38.59] },
      { k: 'zip', n: '63104', sub: 'Soulard', c: [-90.1994, 38.6031] }
    ];
    const hits = searchLocalPlaces(places, 'clayton');
    expect(hits.length).toBeGreaterThanOrEqual(1);
    expect(hits[0]).toMatchObject({ label: 'Clayton', kindLabel: 'Municipality', lon: -90.3296, lat: 38.6418 });
    expect(placeKindLabel('zip')).toBe('ZIP Code');
    expect(looksLikeAddressQuery('1 Market St, St. Louis')).toBe(true);
    expect(looksLikeAddressQuery('63104')).toBe(true);
    expect(looksLikeAddressQuery('63110')).toBe(true);
    expect(looksLikeAddressQuery('parks')).toBe(false);
  });

  it('scores location relevance and assigns join-key badges', () => {
    const loc = { label: 'Downtown St. Louis', lon: -90.1994, lat: 38.627 };
    const briefing = {
      coverage: 'city',
      municipality: 'City of St. Louis',
      zip: '63103',
      ward: { number: '14' },
      councilDistrict: { number: '14' },
      neighborhoods: [{ name: 'Downtown West', type: 'Neighborhood' }],
      equityTract: { geoid: '295101255002', name: '29510125500' }
    };
    // A core spatial layer with no direct answer ranks 1.
    expect(locationRelevance({ id: 'parcels', spatial: true }, loc, briefing))
      .toEqual({ relevant: true, rank: 1, badge: null, answer: null });
    // County ZIP polygons are joined by the resolved ZIP.
    expect(locationRelevance({ id: 'stlouis-county-zip-codes', spatial: true }, loc, briefing))
      .toEqual({ relevant: true, rank: 2, badge: 'ZIP 63103', answer: null });
    // Ward-keyed tables get a ward badge.
    expect(locationRelevance({ id: 'wards-2010', spatial: true }, loc, briefing))
      .toEqual({ relevant: true, rank: 2, badge: 'Ward 14', answer: null });
    // Tract-keyed tables get a tract badge.
    expect(locationRelevance({ id: 'acs-tracts', spatial: true }, loc, briefing))
      .toEqual({ relevant: true, rank: 2, badge: 'Tract 125500', answer: null });
    // Layers that answer directly rank 0 with an inline answer.
    expect(locationRelevance({ id: 'neighborhoods', spatial: true }, loc, briefing))
      .toEqual({ relevant: true, rank: 0, badge: null, answer: 'Neighborhood: Downtown West' });
    // Citywide-only tables drop out of location mode.
    expect(locationRelevance({ id: 'stlouis-gazetteer', spatial: false }, loc, briefing).relevant).toBe(false);
    expect(locationRelevance({ id: 'parcels-history', spatial: true }, loc, briefing).relevant).toBe(false);
  });

  it('normalizes mirror host providers to Taylor Geospatial Engine and strips github/legacy links', () => {
    const cleaned = cleanStacEntity({
      description: 'Mirror hosted on [Source Cooperative](https://source.coop/example/314maps). Browse in the [314maps data browser](https://example.org/314maps/).',
      providers: [
        { name: 'City of St. Louis', roles: ['producer'], url: 'https://www.stlouis-mo.gov/' },
        { name: 'Community Mirror', roles: ['host'], url: 'https://github.com/example/314maps-catalog' }
      ],
      links: [
        { rel: 'self', href: 'https://data.source.coop/example/314maps/catalog.json' },
        { rel: 'via', href: 'https://www.stlouis-mo.gov/' },
        { rel: 'vcs', href: 'https://github.com/example/314maps-catalog' },
        { rel: 'issues', href: 'https://github.com/example/314maps-catalog/issues' },
        { rel: 'about', href: 'https://source.coop/example/314maps' },
        { rel: 'alternate', href: 'https://example.org/314maps/' }
      ]
    });

    const expectedSite = `${String(homeConfig.siteUrl).replace(/\/+$/, '')}/`;
    expect(cleaned.providers[1]).toEqual({
      name: 'Taylor Geospatial Engine',
      roles: ['host'],
      url: 'https://taylorgeospatial.org'
    });
    expect(cleaned.links.map(l => l.rel)).toEqual(['self', 'via']);
    expect(cleaned.description).toContain(expectedSite);
    expect(cleaned.description).not.toContain('source.coop/example');
    expect(cleaned.description).not.toContain('github.com');
  });
});

describe('curated popular ranking and map feature formatting', () => {
  it('ranks flagship St. Louis civic layers above 1-row and archived layers in popular sort', () => {
    const items = [
      { id: 'single-marker', title: 'Single Marker', spatial: true, rowCount: 1, order: 0, updated: '2026-12-01T00:00:00Z' },
      { id: 'covid-19-weekly-data', title: 'COVID-19 Weekly Summary Data', spatial: false, rowCount: 144, order: 1, updated: '2026-12-02T00:00:00Z' },
      { id: 'noaa-slosh-storm-surge', title: 'NOAA Storm Surge', spatial: true, rowCount: 512, order: 2, updated: '2026-12-06T00:00:00Z' },
      { id: 'parcels', title: 'Parcels', spatial: true, rowCount: 134298, order: 3, updated: '2026-12-05T00:00:00Z' }
    ];
    expect(civicInterestScore(items[3])).toBeGreaterThan(civicInterestScore(items[0]));
    expect(sortEntries(items, 'popular').map(e => e.id))
      .toEqual(['parcels', 'noaa-slosh-storm-surge', 'single-marker', 'covid-19-weekly-data']);
    expect(sortEntries(items, 'updated').map(e => e.id))
      .toEqual(['noaa-slosh-storm-surge', 'parcels', 'covid-19-weekly-data', 'single-marker']);

    const flagshipLayers = [
      'parcels',
      'floodplain',
      'crime',
      'neighborhoods',
      'zip-codes',
      'business-licenses',
      'csb-311-requests',
      'vacancy-composite',
      'holc-redlining',
      'cdc-places',
      'acs-tracts',
      'city-trees',
      'overture-buildings',
      'stlouis-county-zoning'
    ];
    for (const id of flagshipLayers) {
      expect(civicInterestScore({ id, title: id, spatial: true, rowCount: 6 })).toBeGreaterThan(500);
    }
  });

  it('humanizes map feature fields, avoids commas on IDs, and formats FEMA Zone VE distinctly', () => {
    expect(humanizeFieldName('BaseDescription')).toBe('Zoning description');
    expect(humanizeFieldName('CustomCamelField')).toBe('Custom camel field');
    expect(formatFieldValue('median_hh_income', 49515.4)).toEqual({ text: '$49,515', isUrl: false });
    expect(formatFieldValue('CASEID', 102002412700)).toEqual({ text: '102002412700', isUrl: false });
    expect(formatFieldValue('CensTract20', 2026)).toEqual({ text: '2026', isUrl: false });
    expect(formatFieldValue('EntryDate', 1733443200000).text).toContain('2024');
    expect(pickFeatureTitle({ Zoning: 'I', BaseDescription: 'Central Business District' })).toBe('I — Central Business District');
    expect(pickFeatureTitle({ Zoning: 'A' })).toBe('A — Single-family dwelling');
    expect(pickFeatureTitle({ FLD_ZONE: 'AE', FLOOD_TYPE: '100 Year', SFHA_TF: 'T' })).toBe('100-year floodplain · Zone AE');
    expect(pickFeatureTitle({ FLD_ZONE: 'AE', FLOODWAY: 'FLOODWAY', SFHA_TF: 'T' })).toBe('Floodway (very high risk) · Zone AE');
    expect(pickFeatureTitle({ FLD_ZONE: 'X PROTECTED BY LEVEE', FLOOD_TYPE: '500 Year', SFHA_TF: 'F' }))
      .toBe('Behind a levee · X Protected By Levee');
    expect(pickFeatureTitle({ grade: 'D', category: 'Hazardous' })).toBe('HOLC grade D · Hazardous');

    const formatted = formatFeatureProperties({
      OBJECTID: 42,
      GlobalID: '{abc}',
      Base: 'EH',
      Zoning: 'EH',
      ZoningDetail: 'EH',
      BaseDescription: 'Unknown code',
      EmptyVal: '<Null>'
    });
    expect(formatted.primary.map(r => r.label)).toEqual(['Base zoning', 'Zoning description']);
    expect(formatted.technical.map(r => r.key)).toEqual(['OBJECTID', 'GlobalID']);
  });

  it('recognizes COG raster collections as spatial and hydrates imagery-and-elevation cleanly', () => {
    const cogAsset = makeAsset(
      `${BASE}/imagery-and-elevation/naip-cameron-2024/naip-cameron-2024.tif`,
      'image/tiff; application=geotiff; profile=cloud-optimized',
      ['data'],
      105153178
    );
    const cogCollection = {
      id: 'naip-cameron-2024',
      title: 'USDA NAIP 2024 Aerial Imagery Mosaic (Cameron County)',
      isCollection: true,
      isCatalog: false,
      getMetadata: key => (key === 'proj:code' ? 'EPSG:3857' : null),
      getThumbnails: () => [],
      getAssets: () => [cogAsset]
    };
    expect(isRaster(cogCollection)).toBe(true);
    expect(isSpatial(cogCollection)).toBe(true);
    const src = parquetSource(cogCollection);
    expect(src).toMatchObject({ spatial: true, raster: true, crs: 'EPSG:3857' });
    const snips = querySnippets(src);
    expect(snips.duckdb).toContain('gdalinfo /vsicurl/');
    expect(snips.python).toContain('rasterio.open');

    const groups = hydrateFromIndex({
      collections: [
        {
          id: 'overture-land-cover',
          href: 'environment-and-risk/overture-land-cover/collection.json',
          subcatalog: 'environment-and-risk',
          title: 'Overture Land Cover (St. Louis)',
          data: 'environment-and-risk/overture-land-cover/overture-land-cover.tif',
          bytes: 105153178
        },
        {
          id: 'overture-buildings',
          href: 'property-and-land/overture-buildings/collection.json',
          subcatalog: 'property-and-land',
          title: 'Overture Buildings (St. Louis)',
          spatial: true,
          rows: 194132,
          data: 'property-and-land/overture-buildings/overture-buildings.parquet'
        }
      ]
    }, BASE);
    const imgGroup = groups.find(g => g.id === 'environment-and-risk');
    expect(imgGroup.title).toBe('Environment & Risk');
    expect(imgGroup.description).toContain('Floodplains and flood control structures');
    expect(imgGroup.entries[0]).toMatchObject({ raster: true, spatial: true });

    const all = allEntries(groups);
    expect(civicInterestScore(all[0])).toBeGreaterThan(500);
    expect(civicInterestScore(all[1])).toBeGreaterThan(500);
  });

  it('matches case-insensitive attributes via pickField and boosts core St. Louis layers in locationRelevance', () => {
    expect(pickField({ fld_zone: 'AE', sfha_tf: 'T' }, ['FLD_ZONE', 'ZONE'])).toBe('AE');
    // wards.pmtiles upper-cases its property names; pickField is case-insensitive.
    expect(pickField({ DISTRICT: '14', NAME: 'WARD 14' }, ['district', 'WARD'])).toBe('14');
    expect(pickField({ empty: '  ' }, ['empty', 'missing'])).toBeNull();

    const loc = { label: 'Forest Park', lon: -90.2869, lat: 38.6386 };
    expect(locationRelevance({ id: 'floodplain', spatial: true }, loc, { floodZone: { zone: 'X', highRisk: false } })).toEqual({
      relevant: true,
      rank: 0,
      badge: null,
      answer: 'Zone X · minimal flood risk'
    });
    expect(locationRelevance({ id: 'overture-buildings', spatial: true }, loc, {})).toEqual({
      relevant: true,
      rank: 1,
      badge: null,
      answer: null
    });
  });

  it('sorts sidebar category entries by Popular score and caches catalog groups by base URL', () => {
    clearCatalogIndexCache();
    expect(getCachedCatalogGroups(BASE)).toBeNull();

    const groups = hydrateFromIndex({
      collections: [
        {
          id: 'single-marker',
          href: 'civic-and-boundaries/single-marker/collection.json',
          subcatalog: 'civic-and-boundaries',
          subcatalog_title: 'Civic & Boundaries',
          title: 'Single Point Marker',
          spatial: true,
          rows: 1
        },
        {
          id: 'cameron-cities-2026',
          href: 'civic-and-boundaries/cameron-cities-2026/collection.json',
          subcatalog: 'civic-and-boundaries',
          subcatalog_title: 'Civic & Boundaries',
          title: 'Cameron County Municipalities',
          spatial: true,
          rows: 19
        },
        {
          id: 'census-tiger-cameron-zctas',
          href: 'civic-and-boundaries/census-tiger-cameron-zctas/collection.json',
          subcatalog: 'civic-and-boundaries',
          subcatalog_title: 'Civic & Boundaries',
          title: 'Cameron County ZIP Codes',
          spatial: true,
          rows: 17
        }
      ]
    }, BASE);

    setCachedCatalogGroups(`${BASE}/`, groups);
    expect(getCachedCatalogGroups(BASE)).toBe(groups);

    const sidebar = buildSidebarCategories(groups);
    expect(sidebar).toHaveLength(1);
    expect(sidebar[0].entries.map(e => e.id)).toEqual([
      'cameron-cities-2026',
      'census-tiger-cameron-zctas',
      'single-marker'
    ]);
    clearCatalogIndexCache();
  });
});
