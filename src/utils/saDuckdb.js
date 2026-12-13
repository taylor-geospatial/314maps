// Fast in-browser civic lookup engine for live "Around this address" briefings
// against Source Cooperative PMTiles & GeoParquet files (hyparquet Range GETs, zero backend).

import { lookupCityInsights } from './saCityInsights';
import { lookupCountyBriefing } from './saCountyBriefing';
import {
  COUNTY_BASE,
  DEFAULT_BASE,
  pickField,
  resolveOptionalLayer,
  resolvePmtilesUrl
} from './saLayerResolve';
import { queryParquetBBox, readParquetTable } from './saNeighborhood3d';
import { floodPlain } from './saPlainLanguage';
import { queryPmtilesNear, queryPmtilesPoint } from './saPmtilesLookup';
import { projectPoint } from './saProjections';

// Re-exported because callers (and the specs) have always imported them here.
export { COUNTY_BASE, pickField };

let dbPromise = null;

// Joinable tabular datasets keyed by resolved civic area.
const ZIP_TABULAR_IDS = new Set([
  'stlouis-county-zip-codes'
]);

const DISTRICT_TABULAR_IDS = new Set([
  'wards-2010',
  'polling-places',
  'election-results-nov-2024'
]);

const TRACT_TABULAR_IDS = new Set([
  'acs-tracts',
  'lodes-jobs',
  'market-value-analysis'
]);

// Core civic spatial layers always prioritized when inspecting a St. Louis address.
const CORE_LOCATION_IDS = new Set([
  'parcels',
  'overture-addresses',
  'overture-buildings',
  'zoning',
  'land-use',
  'city-blocks',
  'city-boundary',
  'municipal-boundaries',
  'county-boundary',
  'neighborhoods',
  'neighborhood-organizations',
  'wards',
  'election-precincts',
  'zip-codes',
  'election-results-nov-2024',
  'schools',
  'area-schools',
  'parks',
  'floodplain',
  'flood-controls',
  'acs-block-groups',
  'acs-tracts',
  'cdc-places',
  'holc-redlining',
  'lra-property',
  'vacancy-composite',
  'market-value-analysis',
  'csb-311-requests',
  'historic-districts',
  'historic-landmarks',
  'tif-districts',
  'community-improvement-districts',
  'special-business-districts',
  'opportunity-zones',
  'tax-abated-parcels',
  'crime',
  'police-districts',
  'siren-locations',
  'tornado-damage-2025',
  'lead-service-lines',
  'city-trees',
  'streets',
  'bike-infrastructure',
  'occupancy-permits',
  'business-licenses',
  'property-sales',
  'property-taxes',
  'overture-places'
]);

// Citywide comparison or historical-only tables de-emphasized in location mode.
const CITYWIDE_ONLY_IDS = new Set([
  'stlouis-gazetteer',
  'lodes-commutes',
  'parcels-history'
]);

export function warmDuckDB() {
  // Address lookups now run on lightweight hyparquet Range GETs shared with SaNeighborhood3d;
  // keep this export as a no-op so search focus never downloads the 9 MB DuckDB-WASM runtime.
}

export function getDuckDB() {
  if (dbPromise) {
    return dbPromise;
  }
  dbPromise = (async () => {
    const duckdb = await import('@duckdb/duckdb-wasm');
    const bundles = duckdb.getJsDelivrBundles();
    // Use eh (exception handling) single-threaded bundle: works on GitHub Pages without COOP/COEP.
    const bundle = bundles.eh || bundles.mvp;
    const workerUrl = URL.createObjectURL(
      new Blob([`importScripts("${bundle.mainWorker}");`], { type: 'text/javascript' })
    );
    const worker = new Worker(workerUrl);
    const logger = new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING);
    const db = new duckdb.AsyncDuckDB(logger, worker);
    await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
    URL.revokeObjectURL(workerUrl);
    // Force HTTP 206 Range reads instead of full-file GETs (75x speedup on large GeoParquets).
    await db.open({
      filesystem: {
        forceFullHTTPReads: false,
        allowFullHTTPReads: false
      }
    });

    const conn = await db.connect();
    try {
      await conn.query('SET enable_geoparquet_conversion = false;');
    }
    catch {
      // Older DuckDB builds ignore or default cleanly.
    }

    return { db, conn };
  })().catch(err => {
    dbPromise = null;
    throw err;
  });
  return dbPromise;
}

function crsKind(crs) {
  const text = String(crs || '');
  if (/26915/.test(text)) {
    return '26915';
  }
  if (/3857/.test(text)) {
    return '3857';
  }
  return '4326';
}

function pointDistanceMiles(bbox, crs, coords) {
  if (!bbox || !Number.isFinite(bbox.xmin) || !Number.isFinite(bbox.ymin)) {
    return Infinity;
  }
  const kind = crsKind(crs);
  if (kind === '26915') {
    return Math.hypot(bbox.xmin - coords.x26915, bbox.ymin - coords.y26915) / 1609.34;
  }
  if (kind === '3857') {
    const cosLat = Math.cos((coords.lat * Math.PI) / 180);
    return (Math.hypot(bbox.xmin - coords.x3857, bbox.ymin - coords.y3857) / 1609.34) * cosLat;
  }
  const cosLat = Math.cos((coords.lat * Math.PI) / 180);
  const dx = (bbox.xmin - coords.lon) * 69.172 * cosLat;
  const dy = (bbox.ymin - coords.lat) * 69.172;
  return Math.hypot(dx, dy);
}

function bboxForRadius(crs, coords, radiusMiles) {
  const kind = crsKind(crs);
  if (kind === '26915') {
    const r = radiusMiles * 1609.34;
    return { xmin: coords.x26915 - r, xmax: coords.x26915 + r, ymin: coords.y26915 - r, ymax: coords.y26915 + r };
  }
  if (kind === '3857') {
    const cosLat = Math.max(0.2, Math.cos((coords.lat * Math.PI) / 180));
    const r = (radiusMiles * 1609.34) / cosLat;
    return { xmin: coords.x3857 - r, xmax: coords.x3857 + r, ymin: coords.y3857 - r, ymax: coords.y3857 + r };
  }
  const cosLat = Math.max(0.2, Math.cos((coords.lat * Math.PI) / 180));
  const dLat = radiusMiles / 69.172;
  const dLon = dLat / cosLat;
  return { xmin: coords.lon - dLon, xmax: coords.lon + dLon, ymin: coords.lat - dLat, ymax: coords.lat + dLat };
}

// Nearest-elementary/middle/high, from the `area-schools` collection (NCES
// public 2024-25 + private PSS 2023-24; 533 points, both counties). Band
// membership is derived from each school's own grade span
// (grade_low/grade_high), not from its `level` column alone: `level`
// collapses any K/PK-through-7-or-later span to 'combined' -- 69% of the
// collection's private schools (mostly parochial K-8s) carry that label --
// so a query that only matched `level = 'elementary'` would miss most of
// them. A school is a candidate for a band whenever its grade span overlaps
// that band's range at all. See the collection's AGENTS.md "Quirks".
const SCHOOL_GRADE_BANDS = {
  elementary: [0, 5], // K-5
  middle: [6, 8],
  high: [9, 12]
};
const SCHOOL_BAND_ORDER = ['elementary', 'middle', 'high'];

function schoolGradeOrdinal(grade) {
  if (grade === null || grade === undefined) {
    return null;
  }
  const s = String(grade).trim().toUpperCase();
  if (!s) return null;
  if (s === 'PK') return -1;
  if (s === 'K') return 0;
  const n = Number.parseInt(s, 10);
  return Number.isFinite(n) ? n : null;
}

/**
 * Which of elementary/middle/high a school row is a nearest-school candidate
 * for. Pure and exported so the band-overlap rule (the point of this
 * feature) is independently testable without a network fetch.
 */
export function schoolBandsForRow(row) {
  const low = schoolGradeOrdinal(pickField(row, ['grade_low']));
  const high = schoolGradeOrdinal(pickField(row, ['grade_high']));
  if (low !== null && high !== null) {
    return SCHOOL_BAND_ORDER.filter(band => {
      const [bandLow, bandHigh] = SCHOOL_GRADE_BANDS[band];
      return low <= bandHigh && high >= bandLow;
    });
  }
  // The handful of ungraded private rows (3 of 533, per AGENTS.md "Quirks")
  // carry no grade_low/grade_high at all; fall back to the collection's own
  // derived `level` column, which only ever names a single band for them.
  const level = String(pickField(row, ['level']) || '').toLowerCase();
  return SCHOOL_GRADE_BANDS[level] ? [level] : [];
}

/**
 * Nearest elementary/middle/high candidate per band, by straight-line
 * distance to each row's point bbox. Pure (takes already-fetched rows) so it
 * is testable without mocking the parquet fetch; `distanceFn` defaults to
 * the module's own bbox-corner distance helper but is overridable for tests.
 */
export function nearestSchoolsByBand(rows, crs, coords, distanceFn = pointDistanceMiles) {
  const best = { elementary: null, middle: null, high: null };
  const bestDist = { elementary: Infinity, middle: Infinity, high: Infinity };
  for (const r of rows || []) {
    const name = pickField(r, ['name']);
    if (!name || !r?.bbox) continue;
    const bands = schoolBandsForRow(r);
    if (bands.length === 0) continue;
    const d = distanceFn(r.bbox, crs, coords);
    for (const band of bands) {
      if (d < bestDist[band]) {
        bestDist[band] = d;
        best[band] = {
          name: String(name),
          type: String(pickField(r, ['type']) || ''),
          level: String(pickField(r, ['level']) || ''),
          miles: Math.round(d * 100) / 100
        };
      }
    }
  }
  return best;
}

// The briefing's "right here" radius: 150 m (a block and a bit), matching the
// radius quoted in the UI for nearby 311 / land-bank / vacancy / crime counts.
export const NEARBY_RADIUS_M = 150;
const NEARBY_RADIUS_MILES = NEARBY_RADIUS_M / 1609.344;
const ACTIVITY_WINDOW_MONTHS = 12;

// The lead service line inventory is an address-point layer, not a parcel layer, and
// one city block rarely holds enough surveyed points to read as a share. 400 m -- the
// same window the 3D diorama frames -- puts a few dozen to a few hundred addresses
// behind every percentage, which is what makes the meter stable between neighbours.
export const LEAD_RADIUS_M = 400;
const LEAD_RADIUS_MILES = LEAD_RADIUS_M / 1609.344;

// A point this close to a mapped floodplain polygon gets the flood row and the flood
// lens; everything further away gets neither, because the city floodplain layer is
// 329 polygons hugging the rivers and "not mapped" is not a finding.
export const FLOOD_NEAR_RADIUS_M = 250;

// The MVA is published per census block group, and an address pin can land in a
// street right-of-way or a sliver just outside the published geometry. Snapping to a
// block group whose edge is this close keeps the row honest (the snap distance is
// disclosed) without inventing a market where there is none.
export const MVA_SNAP_RADIUS_M = 150;

// Statuses that mean "this side of the service line is not known to be safe".
// Unknown dominates: the city has surveyed part of its network, and EPA replacement
// obligations attach to unknown material just as they do to confirmed lead.
const LEAD_FLAG_STATUSES = new Set(['unknown', 'lead', 'galvanized requiring replacement']);

function leadStatusOf(row, side) {
  // NOTE: material/status are numeric ArcGIS domain codes; the published parquet
  // carries decoded `*_desc` siblings and those are the only ones read here.
  // (collection.json's table:columns is stale and omits them -- a catalog-side fix.)
  const raw = pickField(row, [`${side}status_desc`]);
  return String(raw || '').trim().toLowerCase();
}

export function summarizeLeadServiceLines(rows) {
  const list = Array.isArray(rows) ? rows : [];
  let flagged = 0;
  let lead = 0;
  let unknown = 0;
  for (const r of list) {
    const util = leadStatusOf(r, 'util');
    const cust = leadStatusOf(r, 'cust');
    if (!util && !cust) {
      continue;
    }
    const isLead = util === 'lead' || cust === 'lead'
      || util === 'galvanized requiring replacement' || cust === 'galvanized requiring replacement';
    const isUnknown = util === 'unknown' || cust === 'unknown';
    if (LEAD_FLAG_STATUSES.has(util) || LEAD_FLAG_STATUSES.has(cust)) {
      flagged++;
    }
    if (isLead) {
      lead++;
    }
    else if (isUnknown) {
      unknown++;
    }
  }
  return {
    total: list.length,
    flagged,
    lead,
    unknown,
    radiusM: LEAD_RADIUS_M
  };
}

// Top-N category breakdown for the activity bar charts.
export function topCategories(labels, limit = 5) {
  const counts = new Map();
  for (const raw of labels) {
    const label = String(raw || '').trim();
    if (!label) continue;
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  return {
    items: sorted.slice(0, limit).map(([label, n]) => ({ label, n })),
    other: sorted.slice(limit).reduce((sum, [, n]) => sum + n, 0)
  };
}

function toTimestampMs(raw) {
  if (raw instanceof Date) {
    const t = raw.getTime();
    return Number.isNaN(t) ? null : t;
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw > 1e11 ? raw : raw * 1000;
  }
  if (typeof raw === 'bigint') {
    const n = Number(raw);
    return n > 1e11 ? n : n * 1000;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const t = Date.parse(raw);
    return Number.isNaN(t) ? null : t;
  }
  return null;
}

function pickWorstFloodRow(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return null;
  }
  const isHigh = row => {
    const sfha = String(pickField(row, ['SFHA_TF', 'SFHA']) || '').toUpperCase();
    const zone = String(pickField(row, ['FLD_ZONE', 'ZONE', 'FLOOD_ZONE']) || '');
    return sfha === 'T' || /^(A|AE|AH|AO|AR|V|VE)\b/i.test(zone);
  };
  return rows.find(isHigh) || rows[0];
}

// St. Louis city zoning is a single citywide layer: one parcel-level polygon set whose
// `LAYER` column carries the district letter. The old multi-municipality candidate loop
// collapses to one lookup, with the parcel record's own `Zoning` code as a fallback for
// points that land in a street right-of-way with no zoning polygon.
async function queryCityZoning(layerById, base, lon, lat, signal) {
  const pmUrl = resolvePmtilesUrl(
    layerById,
    base,
    'zoning',
    'urban-development-and-planning/zoning/zoning.pmtiles',
    true
  );
  const parcelPm = resolvePmtilesUrl(
    layerById,
    base,
    'parcels',
    'urban-development-and-planning/parcels/parcels.pmtiles',
    true
  );

  const [zoneRows, parcelRows] = await Promise.all([
    pmUrl ? queryPmtilesPoint(pmUrl, lon, lat, { limit: 1, signal }).catch(() => []) : Promise.resolve([]),
    parcelPm ? queryPmtilesPoint(parcelPm, lon, lat, { limit: 1, signal }).catch(() => []) : Promise.resolve([])
  ]);

  const code = pickField(zoneRows[0] || {}, ['LAYER', 'ZONING', 'ZONE'])
    ?? pickField(parcelRows[0] || {}, ['Zoning', 'ZONING']);
  if (!code) {
    return null;
  }
  const handle = pickField(zoneRows[0] || {}, ['HANDLE'])
    ?? pickField(parcelRows[0] || {}, ['HANDLE', 'ParcelId']);
  return {
    base: String(code),
    baseDescription: '',
    specDistrict: '',
    specDistrictDescription: '',
    zoning: String(code),
    caseNo: handle ? String(handle) : '',
    municipality: ''
  };
}

function sanitizeZip(zip) {
  const match = String(zip || '').match(/\d{5}/);
  return match ? match[0] : null;
}

// "W 14 P 2" (election-precincts.name) -> "Ward 14 Precinct 02" (election-results F_Precinct).
export function precinctResultsKey(precinctName) {
  const raw = String(precinctName || '');
  const ward = raw.match(/W\s*0*(\d+)/i);
  const pct = raw.match(/P\s*0*(\d+)/i);
  if (!ward || !pct) {
    return '';
  }
  const pad = n => String(n).padStart(2, '0');
  return `Ward ${pad(ward[1])} Precinct ${pad(pct[1])}`;
}

const PRESIDENT_CONTEST_RE = /^FOR PRESIDENT AND VICE PRESIDENT$/i;

// Reduces the tabular Nov-2024 results table down to the presidential result for one precinct.
export function summarizePresidentialPrecinct(rows, resultsKey) {
  if (!Array.isArray(rows) || !resultsKey) {
    return null;
  }
  let registered = null;
  let turnout = null;
  let total = 0;
  const byChoice = [];
  for (const r of rows) {
    if (String(pickField(r, ['F_Precinct']) || '') !== resultsKey) {
      continue;
    }
    if (!PRESIDENT_CONTEST_RE.test(String(pickField(r, ['Contest_Title']) || ''))) {
      continue;
    }
    const votes = Number(pickField(r, ['Total_Votes']) ?? 0);
    if (Number.isFinite(votes) && votes > 0) {
      total += votes;
      byChoice.push({ name: String(pickField(r, ['Choice_Name']) || '').trim(), votes });
    }
    const reg = Number(pickField(r, ['Registered_Voters']));
    if (Number.isFinite(reg) && reg > 0) {
      registered = reg;
    }
    const t = Number(pickField(r, ['Turnout_Percentage']));
    if (Number.isFinite(t)) {
      turnout = Math.round(t * 10) / 10;
    }
  }
  if (byChoice.length === 0) {
    return null;
  }
  byChoice.sort((a, b) => b.votes - a.votes);
  const winner = byChoice[0];
  const runnerUp = byChoice[1] || { votes: 0 };
  const margin = total > 0 ? Math.round(((winner.votes - runnerUp.votes) / total) * 1000) / 10 : null;
  return {
    precinct: resultsKey,
    winner: winner.name,
    marginPct: margin,
    totalVotes: total,
    registeredVoters: registered,
    turnoutPct: turnout
  };
}

// Resolves against DEFAULT_BASE (the City of St. Louis mirror) and COUNTY_BASE (the
// St. Louis County mirror) only -- never against a caller-supplied base. The 314maps
// root catalog (config/home.config.js `catalogBaseUrl`) hosts metadata only, not data
// bytes, so it must never be plumbed in here. See AGENTS.md "Data wiring: base URLs".
export async function lookupLocation(
  point,
  { entries = [], onStage = null, signal = null, now = new Date() } = {}
) {
  const base = DEFAULT_BASE;
  const coords = projectPoint(point.lon, point.lat);
  const { lon, lat } = coords;
  const layerById = new Map(
    (Array.isArray(entries) ? entries : [])
      .filter(e => e?.id)
      .map(e => [e.id, e])
  );

  // Presence-checked City of St. Louis PMTiles polygon layers (queried only once present in index.json).
  const cityPm = resolvePmtilesUrl(layerById, base, 'city-boundary', 'urban-development-and-planning/city-boundary/city-boundary.pmtiles', true);
  const muniPm = resolvePmtilesUrl(layerById, COUNTY_BASE, 'municipal-boundaries', 'urban-planning/municipal-boundaries/municipal-boundaries.pmtiles', true);
  const neighborhoodPm = resolvePmtilesUrl(layerById, base, 'neighborhoods', 'urban-development-and-planning/neighborhoods/neighborhoods.pmtiles', true);
  const wardPm = resolvePmtilesUrl(layerById, base, 'wards', 'government/wards/wards.pmtiles', true);
  const precinctPm = resolvePmtilesUrl(layerById, base, 'election-precincts', 'government/election-precincts/election-precincts.pmtiles', true);
  const zipPm = resolvePmtilesUrl(layerById, base, 'zip-codes', 'government/zip-codes/zip-codes.pmtiles', true);
  const floodPm = resolvePmtilesUrl(layerById, base, 'floodplain', 'environment/floodplain/floodplain.pmtiles', true);
  const blockGroupPm = resolvePmtilesUrl(layerById, base, 'acs-block-groups', 'demographics/acs-block-groups/acs-block-groups.pmtiles', true);
  const healthPm = resolvePmtilesUrl(layerById, base, 'cdc-places', 'demographics/cdc-places/cdc-places.pmtiles', true);
  const holcPm = resolvePmtilesUrl(layerById, base, 'holc-redlining', 'demographics/holc-redlining/holc-redlining.pmtiles', true);
  const historicPm = resolvePmtilesUrl(layerById, base, 'historic-districts', 'urban-development-and-planning/historic-districts/historic-districts.pmtiles', true);
  const tifPm = resolvePmtilesUrl(layerById, base, 'tif-districts', 'business-and-industry/tif-districts/tif-districts.pmtiles', true);
  const cidPm = resolvePmtilesUrl(layerById, base, 'community-improvement-districts', 'business-and-industry/community-improvement-districts/community-improvement-districts.pmtiles', true);
  const mvaPm = resolvePmtilesUrl(layerById, base, 'market-value-analysis', 'housing/market-value-analysis/market-value-analysis.pmtiles', true);

  const schoolLayer = resolveOptionalLayer(layerById, base, 'schools', 'education-and-training/schools/schools.parquet', 'EPSG:4326');
  // Unlike `schools` (city facility registry, no grade data), `area-schools`
  // covers both St. Louis city and St. Louis County and carries a grade span,
  // so the nearest-elementary/middle/high rows below are never city-only.
  const areaSchoolLayer = resolveOptionalLayer(layerById, base, 'area-schools', 'education-and-training/area-schools/area-schools.parquet', 'EPSG:4326');
  const leadLayer = resolveOptionalLayer(layerById, base, 'lead-service-lines', 'health/lead-service-lines/lead-service-lines.parquet', 'EPSG:4326');
  const lraLayer = resolveOptionalLayer(layerById, base, 'lra-property', 'housing/lra-property/lra-property.parquet', 'EPSG:4326');
  const vacancyLayer = resolveOptionalLayer(layerById, base, 'vacancy-composite', 'urban-development-and-planning/vacancy-composite/vacancy-composite.parquet', 'EPSG:4326');
  const csb311Layer = resolveOptionalLayer(layerById, base, 'csb-311-requests', 'government/csb-311-requests/csb-311-requests.parquet', 'EPSG:4326');
  const electionLayer = resolveOptionalLayer(layerById, base, 'election-results-nov-2024', 'government/election-results-nov-2024/election-results-nov-2024.parquet', 'EPSG:4326');
  const crimeLayer = resolveOptionalLayer(layerById, base, 'crime', 'law-safety-and-justice/crime/crime.parquet', 'EPSG:4326');

  const briefing = {
    coords,
    stage: 0,
    coverage: 'region',
    municipality: null,
    ward: null,
    councilDistrict: null,
    neighborhoods: [],
    electionPrecinct: null,
    nearestSchool: null,
    // Nearest elementary/middle/high by grade-span overlap (area-schools) --
    // unlike nearestSchool above (city `schools` facility registry, kept for
    // the gazetteer's inline dataset answer), this is populated both inside
    // and outside the city.
    schoolsByLevel: null,
    zip: sanitizeZip(point.postal),
    zipPop: null,
    historicDistrict: null,
    equityTract: null,
    healthTract: null,
    holcGrade: null,
    incentiveDistricts: [],
    election2024: null,
    zoning: null,
    floodZone: null,
    floodNearby: null,
    marketValue: null,
    leadService: null,
    landBank: null,
    vacancy: null,
    nearby311: null,
    recentCrime: null,
    // Populated only outside the city limits (see saCountyBriefing.js).
    countyCivic: null,
    nationalTract: null,
    nationalHealth: null,
    // Populated only inside the city limits (see saCityInsights.js).
    recentSales: null,
    transit: null,
    places: null,
    permits: null,
    nearestPark: null,
    nearestFireStation: null
  };

  const isAborted = () => Boolean(signal?.aborted);
  const emit = stage => {
    briefing.stage = stage;
    if (!isAborted() && typeof onStage === 'function') {
      onStage({ ...briefing });
    }
  };

  const zoningPromise = queryCityZoning(layerById, base, lon, lat, signal).catch(() => null);

  // Stage 1: All City of St. Louis civic, equity and risk polygon layers in parallel via PMTiles.
  const stage1Queries = [
    wardPm ? queryPmtilesPoint(wardPm, lon, lat, { limit: 1, signal }) : Promise.resolve([]),
    cityPm ? queryPmtilesPoint(cityPm, lon, lat, { limit: 1, signal }) : Promise.resolve([]),
    neighborhoodPm ? queryPmtilesPoint(neighborhoodPm, lon, lat, { limit: 1, signal }) : Promise.resolve([]),
    zipPm ? queryPmtilesPoint(zipPm, lon, lat, { limit: 1, signal }) : Promise.resolve([]),
    historicPm ? queryPmtilesPoint(historicPm, lon, lat, { limit: 2, signal }) : Promise.resolve([]),
    blockGroupPm ? queryPmtilesPoint(blockGroupPm, lon, lat, { limit: 1, signal }) : Promise.resolve([]),
    floodPm ? queryPmtilesPoint(floodPm, lon, lat, { limit: 4, signal }) : Promise.resolve([]),
    holcPm ? queryPmtilesPoint(holcPm, lon, lat, { limit: 1, signal }) : Promise.resolve([]),
    muniPm ? queryPmtilesPoint(muniPm, lon, lat, { limit: 1, signal }) : Promise.resolve([]),
    precinctPm ? queryPmtilesPoint(precinctPm, lon, lat, { limit: 1, signal }) : Promise.resolve([]),
    healthPm ? queryPmtilesPoint(healthPm, lon, lat, { limit: 1, signal }) : Promise.resolve([]),
    tifPm ? queryPmtilesPoint(tifPm, lon, lat, { limit: 2, signal }) : Promise.resolve([]),
    cidPm ? queryPmtilesPoint(cidPm, lon, lat, { limit: 2, signal }) : Promise.resolve([]),
    // 13: is this address close enough to a mapped floodplain for flood to be a
    // finding rather than filler? Drives both the briefing row and the 3D flood lens.
    floodPm
      ? queryPmtilesNear(floodPm, lon, lat, { radiusM: FLOOD_NEAR_RADIUS_M, signal })
      : Promise.resolve({ hit: null, distM: null, inside: false }),
    // 14: MVA market cluster for the surrounding census block group.
    mvaPm
      ? queryPmtilesNear(mvaPm, lon, lat, { radiusM: MVA_SNAP_RADIUS_M, signal })
      : Promise.resolve({ hit: null, distM: null, inside: false })
  ];

  const [s1, resolvedZoning] = await Promise.all([
    Promise.allSettled(stage1Queries),
    zoningPromise
  ]);
  if (isAborted()) {
    return briefing;
  }

  const pick = idx => (s1[idx]?.status === 'fulfilled' ? s1[idx].value : []);
  const wardRow = pick(0)[0];
  if (wardRow) {
    const rawWard = pickField(wardRow, ['district', 'WARD', 'NAME', 'name']);
    const wardNum = rawWard !== null
      ? String(rawWard).replace(/^ward\s*/i, '').trim()
      : null;
    if (wardNum) {
      const pop = Number(pickField(wardRow, ['population', 'POPULATION']));
      briefing.ward = {
        number: wardNum,
        name: `Ward ${wardNum}`,
        population: Number.isFinite(pop) && pop > 0 ? pop : null
      };
      briefing.councilDistrict = { number: wardNum, name: `Ward ${wardNum}` };
    }
  }
  const cityRow = pick(1)[0];
  const muniRow = pick(8)[0];
  if (cityRow) {
    briefing.municipality = 'City of St. Louis';
    briefing.coverage = 'city';
  }
  else if (muniRow) {
    const muniName = pickField(muniRow, ['MUNICIPALITY', 'MUNI', 'NAME']);
    if (muniName) {
      briefing.municipality = String(muniName);
      briefing.coverage = 'municipal';
    }
  }
  const neighborhoodRow = pick(2)[0];
  if (neighborhoodRow) {
    const nbName = pickField(neighborhoodRow, ['NHD_NAME', 'NAME', 'NEIGHBORHOOD']);
    if (nbName) {
      briefing.neighborhoods = [{ name: String(nbName), type: 'Neighborhood' }];
    }
  }
  const zipRow = pick(3)[0];
  if (zipRow) {
    const rawZip = pickField(zipRow, ['ZCTA', 'NAME', 'ZIP_CODE', 'ZIP', 'GEOID']);
    if (rawZip) {
      briefing.zip = sanitizeZip(rawZip) || briefing.zip;
    }
  }
  const historicRow = pick(4)[0];
  if (historicRow) {
    const disName = pickField(historicRow, ['DISNAME', 'DIS_SHRT_N', 'NAME']);
    if (disName) {
      briefing.historicDistrict = {
        name: String(disName),
        classification: String(pickField(historicRow, ['DIS_TYPE']) || ''),
        number: String(pickField(historicRow, ['DIS_NUM']) || '')
      };
    }
  }
  const bgRow = pick(5)[0];
  if (bgRow) {
    briefing.equityTract = {
      geoid: String(pickField(bgRow, ['geoid', 'GEOID']) || ''),
      name: String(pickField(bgRow, ['tract', 'TRACT']) || ''),
      povertyPct: pickField(bgRow, ['pct_below_poverty']),
      medianIncome: pickField(bgRow, ['median_hh_income']),
      medianHomeValue: pickField(bgRow, ['median_home_value']),
      medianRent: pickField(bgRow, ['median_gross_rent']),
      vacantUnitsPct: pickField(bgRow, ['pct_vacant_units']),
      population: pickField(bgRow, ['population'])
    };
  }
  const floodRow = pickWorstFloodRow(pick(6));
  if (floodRow) {
    const zone = pickField(floodRow, ['FLD_ZONE', 'ZONE', 'FLOOD_ZONE']);
    if (zone) {
      // The city floodplain layer carries the 100/500-year label in FLOOD_TYPE,
      // where the national NFHL extract used ZONE_SUBTY.
      const subtype = String(pickField(floodRow, ['FLOOD_TYPE', 'ZONE_SUBTY', 'SUBTYPE']) || '');
      const sfha = String(pickField(floodRow, ['SFHA_TF', 'SFHA']) || '').toUpperCase();
      const floodway = String(pickField(floodRow, ['FLOODWAY']) || '');
      const bfeRaw = pickField(floodRow, ['STATIC_BFE', 'BFE']);
      const bfeNum = bfeRaw !== null ? Number(bfeRaw) : null;
      briefing.floodZone = {
        zone: String(zone),
        subtype: floodway ? `${floodway} ${subtype}`.trim() : subtype,
        highRisk: sfha === 'T' || /^(A|AE|AH|AO|AR|V|VE)\b/i.test(String(zone)),
        bfe: Number.isFinite(bfeNum) && bfeNum > -9000 ? bfeNum : null
      };
    }
  }
  const holcRow = pick(7)[0];
  if (holcRow) {
    const grade = pickField(holcRow, ['grade']);
    const category = pickField(holcRow, ['category']);
    if (grade || category) {
      briefing.holcGrade = {
        grade: String(grade || ''),
        category: String(category || ''),
        label: String(pickField(holcRow, ['label']) || '')
      };
    }
  }
  const precinctRow = pick(9)[0];
  if (precinctRow) {
    const pctName = pickField(precinctRow, ['name', 'NAME', 'PRECINCT']);
    if (pctName) {
      briefing.electionPrecinct = {
        name: String(pctName),
        resultsKey: precinctResultsKey(pctName)
      };
    }
  }
  const healthRow = pick(10)[0];
  if (healthRow) {
    // CDC PLACES columns in this mirror are bare measure names (diabetes, access2, obesity),
    // not the *_pct names the national extract used.
    const diabetes = Number(pickField(healthRow, ['diabetes', 'diabetes_pct']));
    const uninsured = Number(pickField(healthRow, ['access2', 'access2_pct']));
    if (Number.isFinite(diabetes) || Number.isFinite(uninsured)) {
      briefing.healthTract = {
        diabetesPct: Number.isFinite(diabetes) ? diabetes : null,
        uninsuredPct: Number.isFinite(uninsured) ? uninsured : null,
        obesityPct: Number(pickField(healthRow, ['obesity', 'obesity_pct'])) || null
      };
    }
  }
  const incentives = [];
  const tifRow = pick(11)[0];
  if (tifRow) {
    const name = pickField(tifRow, ['Project_Name', 'TIF_Location', 'TIF_ID']);
    if (name) {
      incentives.push({
        kind: 'TIF',
        name: String(name),
        detail: String(pickField(tifRow, ['Incentive_Status']) || '')
      });
    }
  }
  const cidRow = pick(12)[0];
  if (cidRow) {
    const name = pickField(cidRow, ['Name', 'NAME']);
    if (name) {
      incentives.push({
        kind: String(pickField(cidRow, ['DistrictTy']) || 'CID'),
        name: String(name),
        detail: ''
      });
    }
  }
  briefing.incentiveDistricts = incentives;
  if (resolvedZoning) {
    briefing.zoning = resolvedZoning;
  }

  // The city floodplain layer is 329 polygons along the Mississippi, the Des Peres
  // and the creeks, so most addresses are nowhere near one. Record the proximity
  // verdict rather than a "not mapped" reading: the briefing and the 3D view both
  // drop their flood affordance entirely when this is false.
  const floodNear = s1[13]?.status === 'fulfilled'
    ? s1[13].value
    : { hit: null, distM: null, inside: false };
  briefing.floodNearby = {
    within: Boolean(floodNear?.hit),
    inside: Boolean(floodNear?.inside),
    distM: Number.isFinite(floodNear?.distM) ? floodNear.distM : null,
    radiusM: FLOOD_NEAR_RADIUS_M
  };
  // A point inside a floodplain polygon that the z14 point query missed (tile edge,
  // sliver geometry) still deserves its zone reading.
  if (!briefing.floodZone && floodNear?.inside && floodNear.hit) {
    const nearZone = pickField(floodNear.hit, ['FLD_ZONE', 'ZONE', 'FLOOD_ZONE']);
    if (nearZone) {
      briefing.floodZone = {
        zone: String(nearZone),
        subtype: String(pickField(floodNear.hit, ['FLOOD_TYPE', 'ZONE_SUBTY', 'SUBTYPE']) || ''),
        highRisk: /^(A|AE|AH|AO|AR|V|VE)\b/i.test(String(nearZone)),
        bfe: null
      };
    }
  }

  const mvaNear = s1[14]?.status === 'fulfilled'
    ? s1[14].value
    : { hit: null, distM: null, inside: false };
  if (mvaNear?.hit) {
    const cluster = pickField(mvaNear.hit, ['MVACluster', 'mvacluster', 'cluster']);
    if (cluster) {
      briefing.marketValue = {
        cluster: String(cluster),
        geoid: String(pickField(mvaNear.hit, ['geoid', 'GEOID']) || ''),
        // 0 when the point is inside the block group; otherwise how far the nearest
        // one is, which the UI discloses rather than hiding.
        snappedM: mvaNear.inside ? 0 : (mvaNear.distM ?? null)
      };
    }
  }

  emit(1);

  // Every layer in stage 2 below is a City of St. Louis extract. Outside the
  // city line they return nothing -- and that nothing used to be rendered as
  // "None nearby", a false all-clear. They are not queried at all now; the rows
  // say what the layer covers instead, and stage 2b answers from county and
  // national sources.
  const isCity = briefing.coverage === 'city';

  // Stage 2: nearest school, land-bank & vacancy parcels and open 311 requests within
  // 150 m, plus the Nov-2024 presidential result for the resolved precinct
  // (hyparquet Range GETs with GeoParquet row-group bbox pruning).
  const nearbyBox = crs => bboxForRadius(crs, coords, NEARBY_RADIUS_MILES);
  const stage2Queries = [
    isCity && schoolLayer
      ? readParquetTable(schoolLayer.url, schoolLayer.entry?.bytes, ['USER_School_Name', 'USER_School_System', 'USER_Street_Address', 'bbox'], { signal, cacheFullTable: true }).then(rows => {
          let best = null;
          let bestDist = Infinity;
          for (const r of rows || []) {
            const name = pickField(r, ['USER_School_Name', 'name', 'NAME']);
            if (!name || !r?.bbox) continue;
            const d = pointDistanceMiles(r.bbox, schoolLayer.crs, coords);
            if (d < bestDist) {
              bestDist = d;
              best = {
                name: String(name),
                system: String(pickField(r, ['USER_School_System']) || ''),
                address: String(pickField(r, ['USER_Street_Address', 'address', 'ADDRESS']) || '')
              };
            }
          }
          return best ? { ...best, miles: Math.round(bestDist * 100) / 100 } : null;
        })
      : Promise.resolve(null),
    isCity && lraLayer
      ? queryParquetBBox(
          lraLayer.url,
          lraLayer.entry?.bytes,
          nearbyBox(lraLayer.crs),
          ['Address', 'Status', 'Usage', 'PropertyType', 'SideLotEligible', 'bbox'],
          { signal }
        ).then(res => {
          const hits = (res.rows || []).filter(r => pointDistanceMiles(r.bbox, lraLayer.crs, coords) <= NEARBY_RADIUS_MILES);
          if (hits.length === 0) {
            return { count: 0, radiusM: NEARBY_RADIUS_M, nearestAddress: '', sideLotEligible: 0 };
          }
          let nearest = hits[0];
          let nearestD = Infinity;
          let sideLots = 0;
          for (const r of hits) {
            if (/^y(es)?$/i.test(String(pickField(r, ['SideLotEligible']) || ''))) sideLots++;
            const d = pointDistanceMiles(r.bbox, lraLayer.crs, coords);
            if (d < nearestD) {
              nearestD = d;
              nearest = r;
            }
          }
          return {
            count: hits.length,
            radiusM: NEARBY_RADIUS_M,
            nearestAddress: String(pickField(nearest, ['Address']) || ''),
            sideLotEligible: sideLots
          };
        })
      : Promise.resolve(null),
    isCity && vacancyLayer
      ? queryParquetBBox(
          vacancyLayer.url,
          vacancyLayer.entry?.bytes,
          nearbyBox(vacancyLayer.crs),
          ['TOLEMI_DEF', 'PROPERTY_T', 'LRA_OWNED_', 'VACANT_BUI', 'CONDEMNATI', 'bbox'],
          { signal }
        ).then(res => {
          const hits = (res.rows || []).filter(r => pointDistanceMiles(r.bbox, vacancyLayer.crs, coords) <= NEARBY_RADIUS_MILES);
          if (hits.length === 0) {
            return { count: 0, radiusM: NEARBY_RADIUS_M, vacantBuildings: 0, condemned: 0, lraOwned: 0 };
          }
          const flag = (r, key) => Number(pickField(r, [key])) === 1;
          return {
            count: hits.length,
            radiusM: NEARBY_RADIUS_M,
            vacantBuildings: hits.filter(r => flag(r, 'VACANT_BUI')).length,
            condemned: hits.filter(r => flag(r, 'CONDEMNATI')).length,
            lraOwned: hits.filter(r => flag(r, 'LRA_OWNED_')).length
          };
        })
      : Promise.resolve(null),
    isCity && csb311Layer
      ? queryParquetBBox(
          csb311Layer.url,
          csb311Layer.entry?.bytes,
          nearbyBox(csb311Layer.crs),
          ['PLAIN_ENGLISH_NAME_FOR_PROBLEMCODE', 'PROBLEMCODE', 'STATUS', 'DATETIMECLOSED', 'DATETIMEINIT', 'bbox'],
          { signal }
        ).then(res => {
          const hits = (res.rows || []).filter(r => pointDistanceMiles(r.bbox, csb311Layer.crs, coords) <= NEARBY_RADIUS_MILES);
          const isOpen = r => {
            if (pickField(r, ['DATETIMECLOSED']) !== null) return false;
            return !/^(closed|cancel)/i.test(String(pickField(r, ['STATUS']) || ''));
          };
          const open = hits.filter(isOpen);
          const sinceMs = now.getTime() - ACTIVITY_WINDOW_MONTHS * 30.44 * 864e5;
          const recent = hits.filter(r => {
            const ts = toTimestampMs(pickField(r, ['DATETIMEINIT']));
            return ts !== null && ts >= sinceMs;
          });
          const labelOf = r => String(
            pickField(r, ['PLAIN_ENGLISH_NAME_FOR_PROBLEMCODE', 'PROBLEMCODE']) || 'Other'
          ).trim();
          const { items, other } = topCategories(recent.map(labelOf), 5);
          const openTop = topCategories(open.map(labelOf), 1).items[0] || null;
          return {
            open: open.length,
            total: recent.length,
            allTime: hits.length,
            radiusM: NEARBY_RADIUS_M,
            windowMonths: ACTIVITY_WINDOW_MONTHS,
            items,
            other,
            topProblem: openTop ? openTop.label : '',
            topProblemCount: openTop ? openTop.n : 0
          };
        })
      : Promise.resolve(null),
    isCity && crimeLayer
      ? queryParquetBBox(
          crimeLayer.url,
          crimeLayer.entry?.bytes,
          nearbyBox(crimeLayer.crs),
          ['NIBRSCategory', 'Offense', 'CrimeAgainst', 'IncidentDate', 'bbox'],
          { signal }
        ).then(res => {
          const hits = (res.rows || []).filter(r => pointDistanceMiles(r.bbox, crimeLayer.crs, coords) <= NEARBY_RADIUS_MILES);
          const sinceMs = now.getTime() - ACTIVITY_WINDOW_MONTHS * 30.44 * 864e5;
          const recent = hits.filter(r => {
            const ts = toTimestampMs(pickField(r, ['IncidentDate']));
            return ts !== null && ts >= sinceMs;
          });
          if (recent.length === 0) {
            return { total: 0, radiusM: NEARBY_RADIUS_M, windowMonths: ACTIVITY_WINDOW_MONTHS, items: [], other: 0 };
          }
          const { items, other } = topCategories(
            recent.map(r => String(pickField(r, ['NIBRSCategory', 'Offense']) || 'Other')),
            5
          );
          return {
            total: recent.length,
            radiusM: NEARBY_RADIUS_M,
            windowMonths: ACTIVITY_WINDOW_MONTHS,
            items,
            other
          };
        })
      : Promise.resolve(null),
    isCity && leadLayer
      ? queryParquetBBox(
          leadLayer.url,
          leadLayer.entry?.bytes,
          bboxForRadius(leadLayer.crs, coords, LEAD_RADIUS_MILES),
          // Decoded domain siblings only -- utilstatus/custstatus themselves are
          // numeric ArcGIS domain codes (0 Unknown, 1 Lead, 2 Non-Lead, 3 Galvanized).
          ['utilstatus_desc', 'custstatus_desc', 'bbox'],
          { signal }
        ).then(res => {
          const hits = (res.rows || []).filter(
            r => pointDistanceMiles(r.bbox, leadLayer.crs, coords) <= LEAD_RADIUS_MILES
          );
          return summarizeLeadServiceLines(hits);
        })
      : Promise.resolve(null),
    isCity && electionLayer && briefing.electionPrecinct?.resultsKey
      ? readParquetTable(
          electionLayer.url,
          electionLayer.entry?.bytes,
          ['F_Precinct', 'Contest_Title', 'Choice_Name', 'Total_Votes', 'Registered_Voters', 'Turnout_Percentage'],
          { signal, cacheFullTable: true }
        ).then(rows => summarizePresidentialPrecinct(rows, briefing.electionPrecinct.resultsKey))
      : Promise.resolve(null),
    // area-schools covers both St. Louis city and St. Louis County, so --
    // unlike every other stage-2 query above -- this one is never gated on
    // isCity. 533 rows in one row group: a single full-table fetch, then the
    // nearest-per-band search runs in JS.
    areaSchoolLayer
      ? readParquetTable(
          areaSchoolLayer.url,
          areaSchoolLayer.entry?.bytes,
          ['name', 'type', 'level', 'grade_low', 'grade_high', 'bbox'],
          { signal, cacheFullTable: true }
        ).then(rows => nearestSchoolsByBand(rows, areaSchoolLayer.crs, coords))
      : Promise.resolve(null)
  ];

  // Stage 2b, in the same wave as stage 2 so it costs wall time, not latency:
  // the rows that only one side of the city line can answer. Inside the city
  // that is sales / transit / places / permits / parks; outside it that is the
  // county's civic boundaries, the FEMA county flood delivery and the national
  // ACS + CDC tract files, which are the only mirrored sources that reach a
  // county address at all.
  const sidePromise = isCity
    ? lookupCityInsights(lon, lat, { layerById, signal, now }).catch(() => null)
    : lookupCountyBriefing(lon, lat, { layerById, signal }).catch(() => null);

  const [s2, side] = await Promise.all([
    Promise.allSettled(stage2Queries),
    sidePromise
  ]);
  if (isAborted()) {
    return briefing;
  }

  const s2Patch = {};
  if (s2[0]?.status === 'fulfilled' && s2[0].value) {
    s2Patch.nearestSchool = s2[0].value;
  }
  if (s2[1]?.status === 'fulfilled' && s2[1].value) {
    s2Patch.landBank = s2[1].value;
  }
  if (s2[2]?.status === 'fulfilled' && s2[2].value) {
    s2Patch.vacancy = s2[2].value;
  }
  if (s2[3]?.status === 'fulfilled' && s2[3].value) {
    s2Patch.nearby311 = s2[3].value;
  }
  if (s2[4]?.status === 'fulfilled' && s2[4].value) {
    s2Patch.recentCrime = s2[4].value;
  }
  if (s2[5]?.status === 'fulfilled' && s2[5].value) {
    s2Patch.leadService = s2[5].value;
  }
  if (s2[6]?.status === 'fulfilled' && s2[6].value) {
    s2Patch.election2024 = s2[6].value;
  }
  if (s2[7]?.status === 'fulfilled' && s2[7].value) {
    s2Patch.schoolsByLevel = s2[7].value;
  }
  Object.assign(briefing, s2Patch);

  if (side) {
    if (isCity) {
      Object.assign(briefing, side);
    }
    else {
      briefing.countyCivic = side.countyCivic || null;
      briefing.nationalTract = side.nationalTract || null;
      briefing.nationalHealth = side.nationalHealth || null;
      // Outside the city the flood meter is the county's FEMA delivery, and it
      // keeps the city row's conditional: a point nowhere near a mapped polygon
      // gets no flood row rather than a meaningless "Not mapped".
      if (side.countyFlood?.floodNearby) {
        briefing.floodNearby = side.countyFlood.floodNearby;
      }
      if (side.countyFlood?.floodZone) {
        briefing.floodZone = side.countyFlood.floodZone;
      }
      // The county zoning layer covers unincorporated areas only, so a point
      // inside a municipality is "zoned by <municipality>", not unzoned.
      if (!briefing.zoning && side.countyCivic?.zoning?.code) {
        briefing.zoning = {
          base: side.countyCivic.zoning.code,
          baseDescription: '',
          specDistrict: '',
          specDistrictDescription: '',
          zoning: side.countyCivic.zoning.code,
          caseNo: '',
          municipality: ''
        };
      }
    }
  }

  emit(3);
  return briefing;
}

// Inline per-dataset answers shown under matching rows when a place is active,
// replacing repetitive "Covers this area" pills with concrete local facts.
const ROW_ANSWERS = {
  zoning: b => (b?.zoning?.zoning ? `Zoned ${b.zoning.zoning}` : null),
  parcels: b => (b?.zoning?.zoning ? `Parcel zoned ${b.zoning.zoning}` : null),
  'city-boundary': b => (b?.coverage === 'city' ? 'Inside the City of St. Louis' : null),
  'municipal-boundaries': b => (b?.coverage === 'municipal' && b?.municipality ? b.municipality : null),
  neighborhoods: b => (b?.neighborhoods?.[0]?.name ? `Neighborhood: ${b.neighborhoods[0].name}` : null),
  wards: b => (b?.ward ? `Ward ${b.ward.number}${b.ward.population ? ` · ${b.ward.population.toLocaleString()} residents` : ''}` : null),
  'election-precincts': b => (b?.electionPrecinct?.name ? `Precinct ${b.electionPrecinct.name}` : null),
  'zip-codes': b => (b?.zip ? `ZIP ${b.zip}` : null),
  schools: b => (b?.nearestSchool?.name ? `Nearest: ${b.nearestSchool.name} (${b.nearestSchool.miles} mi)` : null),
  'area-schools': b => (b?.schoolsByLevel?.elementary?.name
    ? `Nearest elementary: ${b.schoolsByLevel.elementary.name} (${b.schoolsByLevel.elementary.miles} mi)`
    : null),
  floodplain: b => {
    if (!b?.floodZone?.zone) {
      return null;
    }
    const info = floodPlain(b.floodZone.zone, b.floodZone.subtype, b.floodZone.highRisk ? 'T' : '');
    return `Zone ${b.floodZone.zone} · ${info.short.toLowerCase()}`;
  },
  'historic-districts': b => (b?.historicDistrict?.name
    ? `${b.historicDistrict.name}${b.historicDistrict.classification ? ` (${b.historicDistrict.classification})` : ''}`
    : null),
  'holc-redlining': b => {
    const h = b?.holcGrade;
    if (!h) {
      return null;
    }
    return h.grade
      ? `1930s HOLC grade ${h.grade}${h.category ? ` · ${h.category}` : ''}`
      : (h.category ? `1930s HOLC: ${h.category} (ungraded)` : null);
  },
  'acs-block-groups': b => {
    if (!b?.equityTract?.geoid) {
      return null;
    }
    const inc = Number(b.equityTract.medianIncome);
    const incLabel = Number.isFinite(inc) && inc > 0
      ? ` · median income $${Math.round(inc).toLocaleString()}`
      : '';
    const tract = b.equityTract.name ? `Tract ${String(b.equityTract.name).slice(-6)}` : 'Block group';
    return `${tract}${incLabel}`;
  },
  'cdc-places': b => (b?.healthTract?.diabetesPct ? `${b.healthTract.diabetesPct}% adult diabetes${b.healthTract.uninsuredPct ? ` · ${b.healthTract.uninsuredPct}% uninsured` : ''}` : null),
  'election-results-nov-2024': b => {
    const e = b?.election2024;
    if (!e?.winner) {
      return null;
    }
    const margin = Number.isFinite(e.marginPct) ? ` +${e.marginPct.toFixed(1)}%` : '';
    const turnout = Number.isFinite(e.turnoutPct) ? ` · ${e.turnoutPct}% turnout` : '';
    return `${e.winner.split('/')[0].trim()}${margin}${turnout}`;
  },
  'lra-property': b => {
    const l = b?.landBank;
    if (!l) {
      return null;
    }
    return l.count > 0
      ? `${l.count} land-bank ${l.count === 1 ? 'parcel' : 'parcels'} within ${l.radiusM} m`
      : `No LRA land-bank parcels within ${l.radiusM} m`;
  },
  'vacancy-composite': b => {
    const v = b?.vacancy;
    if (!v) {
      return null;
    }
    return v.count > 0
      ? `${v.count} flagged ${v.count === 1 ? 'parcel' : 'parcels'} within ${v.radiusM} m${v.vacantBuildings > 0 ? ` · ${v.vacantBuildings} vacant ${v.vacantBuildings === 1 ? 'building' : 'buildings'}` : ''}`
      : `No vacancy flags within ${v.radiusM} m`;
  },
  'csb-311-requests': b => {
    const c = b?.nearby311;
    if (!c) {
      return null;
    }
    return c.open > 0
      ? `${c.open.toLocaleString()} open ${c.open === 1 ? 'request' : 'requests'} within ${c.radiusM} m${c.topProblem ? ` · top: ${c.topProblem}` : ''}`
      : `No open requests within ${c.radiusM} m`;
  },
  crime: b => {
    const c = b?.recentCrime;
    if (!c) {
      return null;
    }
    return c.total > 0
      ? `${c.total.toLocaleString()} ${c.total === 1 ? 'incident' : 'incidents'} within ${c.radiusM} m in ${c.windowMonths} months${c.items?.[0] ? ` · top: ${c.items[0].label}` : ''}`
      : `No incidents within ${c.radiusM} m in ${c.windowMonths} months`;
  },
  'lead-service-lines': b => {
    const l = b?.leadService;
    if (!l || !l.total) {
      return null;
    }
    const pct = Math.round((l.flagged / l.total) * 1000) / 10;
    return `${pct}% of ${l.total} service lines within ${l.radiusM} m unknown or lead`;
  },
  'market-value-analysis': b => {
    const m = b?.marketValue;
    if (!m?.cluster) {
      return null;
    }
    return /^[A-I]$/i.test(m.cluster)
      ? `2024 MVA market cluster ${m.cluster.toUpperCase()}`
      : '2024 MVA: insufficient sales data';
  },
  'tif-districts': b => {
    const tif = (b?.incentiveDistricts || []).find(d => d.kind === 'TIF');
    return tif ? `In TIF: ${tif.name}` : null;
  },
  'community-improvement-districts': b => {
    const cid = (b?.incentiveDistricts || []).find(d => d.kind !== 'TIF');
    return cid ? `In ${cid.kind}: ${cid.name}` : null;
  }
};

export function rowAnswerFor(datasetId, briefing) {
  const fn = ROW_ANSWERS[datasetId];
  return fn ? fn(briefing) : null;
}

// Classifies how relevant a catalog dataset is to an active St. Louis location.
export function locationRelevance(entry, location, briefing) {
  if (!location || !entry) {
    return { relevant: true, rank: 0, badge: null, answer: null };
  }
  const id = entry.id || '';
  if (CITYWIDE_ONLY_IDS.has(id)) {
    return { relevant: false, rank: 99, badge: null, answer: null };
  }
  const answer = rowAnswerFor(id, briefing);
  if (id === 'holc-redlining') {
    if (briefing?.holcGrade) {
      return { relevant: true, rank: 0, badge: null, answer };
    }
    return { relevant: true, rank: 3, badge: null, answer: null };
  }
  if (answer) {
    return { relevant: true, rank: 0, badge: null, answer };
  }
  if (ZIP_TABULAR_IDS.has(id) && briefing?.zip) {
    return { relevant: true, rank: 2, badge: `ZIP ${briefing.zip}`, answer: null };
  }
  if (DISTRICT_TABULAR_IDS.has(id) && briefing?.ward?.number != null) {
    return { relevant: true, rank: 2, badge: `Ward ${briefing.ward.number}`, answer: null };
  }
  if (TRACT_TABULAR_IDS.has(id) && briefing?.equityTract?.name) {
    return { relevant: true, rank: 2, badge: `Tract ${String(briefing.equityTract.name).slice(-6)}`, answer: null };
  }
  if (CORE_LOCATION_IDS.has(id)) {
    return { relevant: true, rank: 1, badge: null, answer: null };
  }
  if (entry.spatial) {
    return { relevant: true, rank: 3, badge: null, answer: null };
  }
  return { relevant: false, rank: 50, badge: null, answer: null };
}
