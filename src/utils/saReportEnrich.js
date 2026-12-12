// On-demand resilient enrichment for the 314maps 5-template address/neighborhood reports.
// Runs only the tiny HTTP/2 range reads (PMTiles z14 + column-pruned hyparquet) needed
// for the chosen report template, bounded by Promise.allSettled + 4s per-layer timeout.

import { parquetReadObjects } from 'hyparquet';
import { compressors } from 'hyparquet-compressors';
import homeConfig from '../../config/home.config.js';
import { metersPerDegree, openParquet, parseWKB } from './saNeighborhood3d';
import { callTypePlain, humanCase } from './saPlainLanguage';
import { queryPmtilesPoint } from './saPmtilesLookup';
import { DEFAULT_REPORT_TEMPLATE, REPORT_TEMPLATES, getReportTemplate } from './saReportMeta';

export const DEFAULT_CATALOG_BASE = 'https://data.source.coop/tge-labs/st-louis-open-data-mirror';
export { DEFAULT_REPORT_TEMPLATE, REPORT_TEMPLATES, getReportTemplate };

const SITE_URL = String(homeConfig.siteUrl || 'https://research.taylorgeospatial.org/314maps').replace(/\/+$/, '');

// Relative paths inside the City of St. Louis mirror, used only as a fallback when the
// published index has not been hydrated (normally each entry's own dataUrl wins).
export const LAYER_PATHS = {
  parcelsPm: 'urban-development-and-planning/parcels/parcels.pmtiles',
  acsBlockGroups: 'demographics/acs-block-groups/acs-block-groups.parquet',
  acsBlockGroupsPm: 'demographics/acs-block-groups/acs-block-groups.pmtiles',
  schools: 'education-and-training/schools/schools.parquet',
  historicDistrictsPm: 'urban-development-and-planning/historic-districts/historic-districts.pmtiles',
  historicLandmarks: 'urban-development-and-planning/historic-landmarks/historic-landmarks.parquet',
  landUsePm: 'urban-development-and-planning/land-use/land-use.pmtiles',
  cityBlocksPm: 'urban-development-and-planning/city-blocks/city-blocks.pmtiles',
  leadServiceLines: 'health/lead-service-lines/lead-service-lines.parquet',
  floodControls: 'environment/flood-controls/flood-controls.parquet',
  holcPm: 'demographics/holc-redlining/holc-redlining.pmtiles',
  vacancyComposite: 'urban-development-and-planning/vacancy-composite/vacancy-composite.parquet',
  lraProperty: 'housing/lra-property/lra-property.parquet',
  marketValueAnalysisPm: 'housing/market-value-analysis/market-value-analysis.pmtiles',
  overturePlaces: 'business-and-industry/overture-places/overture-places.parquet',
  crime: 'law-safety-and-justice/crime/crime.parquet',
  policeDistrictsPm: 'law-safety-and-justice/police-districts/police-districts.pmtiles',
  csb311: 'government/csb-311-requests/csb-311-requests.parquet',
  tornado2025: 'law-safety-and-justice/tornado-damage-2025/tornado-damage-2025.parquet',
  sirenLocations: 'law-safety-and-justice/siren-locations/siren-locations.parquet',
  tifDistrictsPm: 'business-and-industry/tif-districts/tif-districts.pmtiles',
  cidPm: 'business-and-industry/community-improvement-districts/community-improvement-districts.pmtiles',
  sbdPm: 'business-and-industry/special-business-districts/special-business-districts.pmtiles',
  opportunityZonesPm: 'business-and-industry/opportunity-zones/opportunity-zones.pmtiles',
  taxAbatedParcels: 'business-and-industry/tax-abated-parcels/tax-abated-parcels.parquet'
};

export const TEMPLATE_SOURCE_IDS = {
  overview: [
    'parcels',
    'zoning',
    'floodplain',
    'city-boundary',
    'neighborhoods',
    'wards',
    'election-precincts',
    'election-results-nov-2024',
    'zip-codes',
    'acs-block-groups',
    'cdc-places',
    'holc-redlining',
    'lra-property',
    'vacancy-composite',
    'csb-311-requests',
    'crime',
    'schools'
  ],
  'real-estate': [
    'parcels',
    'zoning',
    'floodplain',
    'acs-block-groups',
    'market-value-analysis',
    'property-sales',
    'property-taxes',
    'historic-districts',
    'historic-landmarks',
    'schools',
    'tif-districts',
    'tax-abated-parcels'
  ],
  'land-survey': [
    'parcels',
    'city-blocks',
    'land-use',
    'zoning',
    'floodplain',
    'flood-controls',
    'lead-service-lines',
    'overture-buildings',
    'streets',
    'tif-districts',
    'community-improvement-districts',
    'special-business-districts',
    'opportunity-zones'
  ],
  environment: [
    'land-use',
    'floodplain',
    'flood-controls',
    'city-trees',
    'forest-park-trees',
    'parks',
    'overture-water',
    'overture-land-cover',
    'holc-redlining',
    'acs-block-groups',
    'cdc-places',
    'overture-places',
    'lead-service-lines'
  ],
  'crime-safety': [
    'crime',
    'police-districts',
    'csb-311-requests',
    'siren-locations',
    'tornado-damage-2025',
    'lra-property',
    'vacancy-composite',
    'wards',
    'neighborhoods',
    'schools'
  ]
};

export const IMAGERY_CATALOG_LINKS = {
  landCover: {
    id: 'overture-land-cover',
    title: 'Overture Land Cover',
    url: `${SITE_URL}/#/environment-and-risk/overture-land-cover/collection.json`
  },
  buildings: {
    id: 'overture-buildings',
    title: 'Overture Building Footprints',
    url: `${SITE_URL}/#/property-and-land/overture-buildings/collection.json`
  },
  cityTrees: {
    id: 'city-trees',
    title: 'City Tree Planting Sites',
    url: `${SITE_URL}/#/environment-and-risk/city-trees/collection.json`
  }
};

// Missouri's statewide public safety lookup, the state-level equivalent of the
// registry link the briefing used before.
export const SEX_OFFENDER_REGISTRY_URL = 'https://www.mshp.dps.missouri.gov/CJ38/search.jsp';

// City of St. Louis Strategic Land Use Plan categories. The category lives in the
// SLUP_LATES column, NOT in NAME (NAME is blank on 11,236 of 11,567 rows).
const SLUP_CATEGORIES = {
  NPA: 'Neighborhood Preservation Area',
  NDA: 'Neighborhood Development Area',
  NCA: 'Neighborhood Commercial Area',
  SMUA: 'Specialty Mixed-Use Area',
  RMUA: 'Regional Mixed-Use Area',
  OSA: 'Opportunity Site Area',
  IDA: 'Industrial Development Area',
  IPA: 'Industrial Preservation Area',
  RCA: 'Recreation / Conservation Area',
  IA: 'Institutional Area'
};

function slupCategoryName(code) {
  const c = String(code || '').trim().toUpperCase();
  if (!c) return '';
  return SLUP_CATEGORIES[c] || c;
}

// Market Value Analysis cluster letters (A-I) from the city's MVA.
const MVA_CLUSTER_MEANINGS = {
  A: 'Strongest market: high owner-occupancy, high sale prices, almost no vacancy',
  B: 'Strong market with steady sales and low vacancy',
  C: 'Stable middle market',
  D: 'Transitional market, mixed owner and rental',
  E: 'Transitional market with softening sale prices',
  F: 'Stressed market: rising vacancy and falling values',
  G: 'Distressed market with substantial vacancy',
  H: 'Severely distressed market',
  I: 'Weakest market: highest vacancy and lowest sale prices'
};

export function withTimeout(promise, ms = 4000, label = 'query') {
  let timer = null;
  return new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    Promise.resolve(promise).then(
      val => {
        clearTimeout(timer);
        resolve(val);
      },
      err => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export function haversineMiles(lat1, lon1, lat2, lon2) {
  if (![lat1, lon1, lat2, lon2].every(Number.isFinite)) {
    return Number.POSITIVE_INFINITY;
  }
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 3958.7613 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

export function bboxDistanceMiles4326(bbox, lon, lat) {
  if (!bbox || !Number.isFinite(lon) || !Number.isFinite(lat)) {
    return Number.POSITIVE_INFINITY;
  }
  const xmin = Number(bbox.xmin);
  const xmax = Number(bbox.xmax);
  const ymin = Number(bbox.ymin);
  const ymax = Number(bbox.ymax);
  if (![xmin, xmax, ymin, ymax].every(Number.isFinite)) {
    return Number.POSITIVE_INFINITY;
  }
  const nearLon = Math.max(xmin, Math.min(xmax, lon));
  const nearLat = Math.max(ymin, Math.min(ymax, lat));
  if (nearLon === lon && nearLat === lat) {
    return 0;
  }
  return haversineMiles(lat, lon, nearLat, nearLon);
}

function pointInFlatRings(rings, px, py) {
  let inside = false;
  for (const r of rings) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const xi = r[i];
      const yi = r[i + 1];
      const xj = r[j];
      const yj = r[j + 1];
      if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
  }
  return inside;
}

function distSqPointToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 0) {
    return wx * wx + wy * wy;
  }
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  const dx = px - (ax + t * vx);
  const dy = py - (ay + t * vy);
  return dx * dx + dy * dy;
}

function minDistSqToRingMiles(coords, lon, lat, miLon, miLat) {
  let best = Number.POSITIVE_INFINITY;
  if (!coords || coords.length < 2) return best;
  if (coords.length === 2) {
    const dx = (coords[0] - lon) * miLon;
    const dy = (coords[1] - lat) * miLat;
    return dx * dx + dy * dy;
  }
  for (let i = 0; i < coords.length - 2; i += 2) {
    const d2 = distSqPointToSegment(
      0,
      0,
      (coords[i] - lon) * miLon,
      (coords[i + 1] - lat) * miLat,
      (coords[i + 2] - lon) * miLon,
      (coords[i + 3] - lat) * miLat
    );
    if (d2 < best) best = d2;
  }
  return best;
}

/**
 * Exact distance in miles from (lon, lat) in EPSG:4326 to a WKB geometry
 * (Point, LineString, Polygon, or Multi* collection). Returns 0 when inside a polygon.
 */
export function pointToWkbDistanceMiles4326(wkb, lon, lat) {
  if (!wkb || !Number.isFinite(lon) || !Number.isFinite(lat)) {
    return Number.POSITIVE_INFINITY;
  }
  let parts;
  try {
    parts = parseWKB(wkb);
  }
  catch {
    return Number.POSITIVE_INFINITY;
  }
  if (!Array.isArray(parts) || parts.length === 0) {
    return Number.POSITIVE_INFINITY;
  }
  const m = metersPerDegree(lat);
  const miLon = m.lon / 1609.344;
  const miLat = m.lat / 1609.344;
  let bestSq = Number.POSITIVE_INFINITY;

  for (const part of parts) {
    if (Array.isArray(part)) {
      if (pointInFlatRings(part, lon, lat)) {
        return 0;
      }
      for (const ring of part) {
        const d2 = minDistSqToRingMiles(ring, lon, lat, miLon, miLat);
        if (d2 < bestSq) bestSq = d2;
      }
    }
    else if (part instanceof Float64Array) {
      const d2 = minDistSqToRingMiles(part, lon, lat, miLon, miLat);
      if (d2 < bestSq) bestSq = d2;
    }
  }
  return Number.isFinite(bestSq) ? Math.sqrt(bestSq) : Number.POSITIVE_INFINITY;
}

function bboxCenter4326(row) {
  const lat = Number(row?.Y ?? row?.POINT_Y ?? row?.Latitude ?? row?.latitude ?? row?.LATITUDE);
  const lon = Number(row?.X ?? row?.POINT_X ?? row?.Longitude ?? row?.longitude ?? row?.LONGITUDE);
  if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
    return { lat, lon };
  }
  const b = row?.bbox;
  if (!b) return null;
  const xmin = Number(b.xmin);
  const xmax = Number(b.xmax);
  const ymin = Number(b.ymin);
  const ymax = Number(b.ymax);
  if (![xmin, xmax, ymin, ymax].every(Number.isFinite)) return null;
  return { lat: (ymin + ymax) / 2, lon: (xmin + xmax) / 2 };
}

function toNum(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'bigint') return Number(v);
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Collapses the padded, double-spaced street addresses the city publishes
 * ("1200   MARKET ST ") into a readable one-line address.
 */
export function formatStreetAddress(raw) {
  const s = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  return humanCase(s);
}

function roundMiles(m) {
  if (!Number.isFinite(m)) return null;
  if (m < 0.05) return 0;
  return Math.round(m * 100) / 100;
}

function resolveUrl(base, entriesById, datasetId, fallbackRel, wantPm = false) {
  const entry = entriesById.get(datasetId);
  if (wantPm) {
    if (entry?.pmtilesUrl) return entry.pmtilesUrl;
    if (entry?.dataUrl && /\.parquet(\?.*)?$/i.test(entry.dataUrl)) {
      return entry.dataUrl.replace(/\.parquet(\?.*)?$/i, '.pmtiles$1');
    }
    return `${base}/${fallbackRel}`;
  }
  if (entry?.dataUrl) return entry.dataUrl;
  return `${base}/${fallbackRel}`;
}

// Row-group bbox statistics. The covering column is `bbox` on most City of St. Louis
// files but `geometry_bbox` on a few (csb-311-requests, crime), so the name is passed in.
function getRgBboxStats(rg, bboxColumn = 'bbox') {
  const out = {};
  for (const col of rg.columns || []) {
    const path = (col.meta_data?.path_in_schema || []).join('.');
    const stats = col.meta_data?.statistics;
    if (!stats) continue;
    if (path === `${bboxColumn}.xmin`) out.xmin = toNum(stats.min_value ?? stats.min);
    else if (path === `${bboxColumn}.xmax`) out.xmax = toNum(stats.max_value ?? stats.max);
    else if (path === `${bboxColumn}.ymin`) out.ymin = toNum(stats.min_value ?? stats.min);
    else if (path === `${bboxColumn}.ymax`) out.ymax = toNum(stats.max_value ?? stats.max);
  }
  return out;
}

function rgMatchesBbox(rg, minLon, maxLon, minLat, maxLat, bboxColumn = 'bbox') {
  const s = getRgBboxStats(rg, bboxColumn);
  if (s.xmax != null && s.xmax < minLon) return false;
  if (s.xmin != null && s.xmin > maxLon) return false;
  if (s.ymax != null && s.ymax < minLat) return false;
  if (s.ymin != null && s.ymin > maxLat) return false;
  return true;
}

async function readParquetColumns(url, columns, { rgFilter = null, byteLength = null } = {}) {
  const { file, metadata, bboxColumn } = await openParquet(url, byteLength);
  const cols = Array.isArray(columns)
    ? columns.map(c => (c === 'bbox' ? bboxColumn : c))
    : columns;
  const alias = rows => {
    if (bboxColumn === 'bbox') return rows;
    for (const r of rows) {
      if (r && r.bbox === undefined && r[bboxColumn] !== undefined) r.bbox = r[bboxColumn];
    }
    return rows;
  };
  const rgs = metadata.row_groups || [];
  if (!rgFilter || rgs.length <= 1) {
    return parquetReadObjects({ file, metadata, compressors, columns: cols, utf8: false }).then(alias);
  }
  const ranges = [];
  let rowOffset = 0;
  for (const rg of rgs) {
    const count = Number(rg.num_rows || 0);
    if (rgFilter(rg, bboxColumn)) {
      const last = ranges[ranges.length - 1];
      if (last && last[1] === rowOffset) last[1] = rowOffset + count;
      else ranges.push([rowOffset, rowOffset + count]);
    }
    rowOffset += count;
  }
  if (ranges.length === 0) {
    return [];
  }
  const parts = await Promise.all(
    ranges.map(([rowStart, rowEnd]) =>
      parquetReadObjects({ file, metadata, compressors, columns: cols, rowStart, rowEnd, utf8: false })
    )
  );
  return alias(parts.flat());
}

// Reads only the row groups whose covering bbox overlaps a radius around the point.
// Essential for the big files (csb-311-requests is 1.52M rows, crime 389k).
function radiusRgFilter(lon, lat, radiusMiles) {
  const dLat = (radiusMiles + 0.05) / 69.172;
  const dLon = dLat / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  return (rg, bboxColumn) => rgMatchesBbox(rg, lon - dLon, lon + dLon, lat - dLat, lat + dLat, bboxColumn);
}

function topCounts(map, limit = 5) {
  const entries = [...map.entries()].sort((a, b) => b[1] - a[1]);
  const items = entries.slice(0, limit).map(([label, n]) => ({ label, n }));
  const other = entries.slice(limit).reduce((sum, [, n]) => sum + n, 0);
  return { items, other };
}

function timestampOf(raw) {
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

// ------------------------------------------------------------------ Layer Queries

async function queryParcel(base, entriesById, lon, lat) {
  const url = resolveUrl(base, entriesById, 'parcels', LAYER_PATHS.parcelsPm, true);
  const hits = await queryPmtilesPoint(url, lon, lat, { limit: 1, maxZoom: 14 });
  const hit = hits[0];
  if (!hit) return null;
  const assessed = toNum(hit.AsdTotal);
  const appraised = toNum(hit.AprLand);
  const landArea = toNum(hit.LANDAREA ?? hit.SQFT);
  const built = toNum(hit.FirstYearBuilt);
  return {
    parcelId: hit.ParcelId ? String(hit.ParcelId).trim() : '',
    handle: hit.HANDLE ? String(hit.HANDLE).trim() : '',
    siteAddr: formatStreetAddress(hit.SITEADDR),
    zoningCode: hit.Zoning ? String(hit.Zoning).trim() : '',
    owner: hit.OWNERNAME ? humanCase(hit.OWNERNAME) : '',
    ownerOccupied: /^y(es)?$/i.test(String(hit.OWNEROCC || '')),
    assessedTotal: assessed !== null && assessed > 0 ? assessed : null,
    appraisedLand: appraised !== null && appraised > 0 ? appraised : null,
    landAreaSqft: landArea !== null && landArea > 0 ? landArea : null,
    yearBuilt: built !== null && built > 1700 ? built : null,
    vacantLot: toNum(hit.VacantLot) === 1,
    ward: toNum(hit.Ward20 ?? hit.WARD),
    neighborhoodNum: toNum(hit.NBRHD)
  };
}

// ACS block-group rent & ownership profile, the closest thing the catalog has to the
// HUD Small Area Fair Market Rents the previous deployment used (HUD publishes SAFMRs
// by metro ZIP, which is not mirrored here).
async function queryRentMarket(base, entriesById, lon, lat) {
  const url = resolveUrl(base, entriesById, 'acs-block-groups', LAYER_PATHS.acsBlockGroupsPm, true);
  const hits = await queryPmtilesPoint(url, lon, lat, { limit: 1, maxZoom: 14 });
  const h = hits[0];
  if (!h) return null;
  return {
    geoid: h.geoid ? String(h.geoid) : '',
    medianRent: toNum(h.median_gross_rent),
    medianHomeValue: toNum(h.median_home_value),
    pctRentBurdened: toNum(h.pct_rent_burdened),
    pctSeverelyRentBurdened: toNum(h.pct_severely_rent_burdened),
    pctOwnerOccupied: toNum(h.pct_owner_occupied),
    pctVacantUnits: toNum(h.pct_vacant_units),
    housingUnits: toNum(h.housing_units),
    pctBuiltPre1940: toNum(h.pct_built_pre_1940),
    pctSingleFamily: toNum(h.pct_single_family)
  };
}

export function normalizeBroadbandHit(hit) {
  if (!hit) return null;
  const noInternet = toNum(hit.pct_no_internet);
  const noComputer = toNum(hit.pct_no_computer);
  const noVehicle = toNum(hit.pct_hh_no_vehicle);
  if (noInternet === null && noComputer === null) return null;
  let tier = '';
  if (noInternet !== null) {
    if (noInternet >= 30) tier = 'Severe digital divide';
    else if (noInternet >= 20) tier = 'High share offline';
    else if (noInternet >= 10) tier = 'Moderate share offline';
    else tier = 'Broadly connected';
  }
  return {
    geoid: hit.geoid ? String(hit.geoid) : '',
    pctNoInternet: noInternet,
    pctNoComputer: noComputer,
    pctNoVehicle: noVehicle,
    pctWorkFromHome: toNum(hit.pct_work_from_home),
    tier
  };
}

/**
 * Household connectivity from the ACS block groups. The FCC Broadband Data Collection
 * is not mirrored in this catalog, so this reports the demand side (households with no
 * internet subscription and no computer) rather than provider-reported availability.
 */
export async function queryBroadband(base, entriesById, lon, lat, queryPoint = queryPmtilesPoint) {
  const pmUrl = resolveUrl(base, entriesById, 'acs-block-groups', LAYER_PATHS.acsBlockGroupsPm, true);
  try {
    const hits = await queryPoint(pmUrl, lon, lat, { limit: 1, maxZoom: 14 });
    if (hits?.[0]) {
      return normalizeBroadbandHit(hits[0]);
    }
  }
  catch {
    // Fall back to exact WKB geometry distance on Parquet if PMTiles is unavailable.
  }
  const entry = entriesById.get('acs-block-groups');
  const url = resolveUrl(base, entriesById, 'acs-block-groups', LAYER_PATHS.acsBlockGroups, false);
  const rows = await readParquetColumns(
    url,
    ['geoid', 'pct_no_internet', 'pct_no_computer', 'pct_hh_no_vehicle', 'pct_work_from_home', 'bbox', 'geometry'],
    { byteLength: entry?.bytes }
  );
  let best = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const r of rows) {
    const bboxD = bboxDistanceMiles4326(r.bbox, lon, lat);
    if (bboxD > 1.5 || bboxD >= bestDist) continue;
    const d = r.geometry ? pointToWkbDistanceMiles4326(r.geometry, lon, lat) : bboxD;
    if (d < bestDist) {
      bestDist = d;
      best = r;
      if (d === 0) break;
    }
  }
  if (!best || bestDist > 1.5) return null;
  return normalizeBroadbandHit(best);
}

async function querySchools(base, entriesById, lon, lat) {
  const entry = entriesById.get('schools');
  const url = resolveUrl(base, entriesById, 'schools', LAYER_PATHS.schools, false);
  const rows = await readParquetColumns(
    url,
    ['USER_School_Name', 'USER_School_System', 'USER_Street_Address', 'USER_ZIP', 'POINT_X', 'POINT_Y', 'bbox'],
    { byteLength: entry?.bytes }
  );
  const scored = [];
  for (const r of rows) {
    const pt = bboxCenter4326(r);
    if (!pt) continue;
    const miles = haversineMiles(lat, lon, pt.lat, pt.lon);
    if (miles <= 3) {
      scored.push({
        name: humanCase(r.USER_School_Name || ''),
        system: humanCase(r.USER_School_System || ''),
        address: formatStreetAddress(r.USER_Street_Address),
        zip: r.USER_ZIP ? String(r.USER_ZIP).slice(0, 5) : '',
        miles: roundMiles(miles)
      });
    }
  }
  scored.sort((a, b) => a.miles - b.miles);
  return scored.slice(0, 5);
}

// Strategic Land Use Plan designation (the planning overlay on top of zoning).
async function queryLandUse(base, entriesById, lon, lat) {
  const url = resolveUrl(base, entriesById, 'land-use', LAYER_PATHS.landUsePm, true);
  const hits = await queryPmtilesPoint(url, lon, lat, { limit: 1, maxZoom: 14 });
  const h = hits[0];
  if (!h) return null;
  const code = h.SLUP_LATES ? String(h.SLUP_LATES).trim() : '';
  if (!code) return null;
  return {
    code,
    name: slupCategoryName(code),
    status: h.Status ? String(h.Status).trim() : '',
    geography: h.GEOGRAPHY ? humanCase(h.GEOGRAPHY) : '',
    acres: toNum(h.Acres),
    boundary: h.Boundary ? String(h.Boundary).trim() : ''
  };
}

async function queryCityBlock(base, entriesById, lon, lat) {
  const url = resolveUrl(base, entriesById, 'city-blocks', LAYER_PATHS.cityBlocksPm, true);
  const hits = await queryPmtilesPoint(url, lon, lat, { limit: 1, maxZoom: 14 });
  const h = hits[0];
  if (!h) return null;
  return {
    block: h.Name ? String(h.Name).trim() : '',
    handle: h.BLOCK_HANDLE ? String(h.BLOCK_HANDLE).trim() : '',
    onFloodBlock: toNum(h.OnFloodBlock) === 1,
    ward: toNum(h.Ward20 ?? h.WARD10),
    precinct: toNum(h.Precinct20),
    censusTract: h.CensTract20 ? String(h.CensTract20).trim() : '',
    policeDistrict: toNum(h.POLICEDIST),
    transDevDist: toNum(h.TransDevDist)
  };
}

/**
 * Lead service lines near the point. Material and replacement status are published as
 * numeric ArcGIS domain codes (status 0/1/2/3, material 0/84/89/109); the mirror also
 * carries decoded *_desc columns, which are the ones read here.
 */
async function queryLeadLines(base, entriesById, lon, lat) {
  const entry = entriesById.get('lead-service-lines');
  const url = resolveUrl(base, entriesById, 'lead-service-lines', LAYER_PATHS.leadServiceLines, false);
  const rows = await readParquetColumns(
    url,
    ['address', 'utilmaterial_desc', 'custmaterial_desc', 'utilstatus_desc', 'custstatus_desc', 'bbox'],
    { byteLength: entry?.bytes, rgFilter: radiusRgFilter(lon, lat, 0.25) }
  );
  let total = 0;
  let lead = 0;
  let unknown = 0;
  let galvanized = 0;
  let onSite = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const r of rows) {
    const pt = bboxCenter4326(r);
    if (!pt) continue;
    const d = haversineMiles(lat, lon, pt.lat, pt.lon);
    if (d > 0.25) continue;
    total++;
    const mats = [String(r.utilmaterial_desc || ''), String(r.custmaterial_desc || '')];
    if (mats.some(m => /^lead$/i.test(m))) lead++;
    else if (mats.some(m => /galvani/i.test(m))) galvanized++;
    if (mats.some(m => /^unknown$/i.test(m))) unknown++;
    if (d < bestD) {
      bestD = d;
      onSite = {
        address: formatStreetAddress(r.address),
        citySide: String(r.utilmaterial_desc || 'Unknown').trim(),
        ownerSide: String(r.custmaterial_desc || 'Unknown').trim(),
        cityStatus: String(r.utilstatus_desc || '').trim(),
        ownerStatus: String(r.custstatus_desc || '').trim(),
        miles: roundMiles(d)
      };
    }
  }
  if (total === 0) return null;
  return { radiusMiles: 0.25, total, lead, galvanized, unknown, nearest: onSite };
}

// City flood-control structures: floodwalls, levee closures and pump stations.
async function queryFloodControls(base, entriesById, lon, lat) {
  const entry = entriesById.get('flood-controls');
  const url = resolveUrl(base, entriesById, 'flood-controls', LAYER_PATHS.floodControls, false);
  const rows = await readParquetColumns(
    url,
    ['LOCATION', 'REACH', 'TYPE', 'CONTROL', 'FLOOD_STAGE', 'CLOSING_SEQUENCE', 'bbox', 'geometry'],
    { byteLength: entry?.bytes }
  );
  const all = [];
  for (const r of rows) {
    const bboxD = bboxDistanceMiles4326(r.bbox, lon, lat);
    if (bboxD > 6.05) continue;
    const d = r.geometry ? pointToWkbDistanceMiles4326(r.geometry, lon, lat) : bboxD;
    all.push({
      name: r.LOCATION ? humanCase(r.LOCATION) : 'Flood-control structure',
      reach: r.REACH ? String(r.REACH).trim() : '',
      type: r.TYPE ? humanCase(r.TYPE) : '',
      control: r.CONTROL ? humanCase(r.CONTROL) : '',
      floodStageFt: toNum(r.FLOOD_STAGE),
      closingSequence: r.CLOSING_SEQUENCE ? String(r.CLOSING_SEQUENCE).trim() : '',
      miles: roundMiles(d)
    });
  }
  all.sort((a, b) => a.miles - b.miles);
  return {
    nearest: all.slice(0, 3),
    within1MiCount: all.filter(s => s.miles <= 1).length
  };
}

async function queryHolcArea(base, entriesById, lon, lat) {
  const url = resolveUrl(base, entriesById, 'holc-redlining', LAYER_PATHS.holcPm, true);
  const hits = await queryPmtilesPoint(url, lon, lat, { limit: 1, maxZoom: 14 });
  const h = hits[0];
  if (!h) return null;
  return {
    grade: h.grade ? String(h.grade).trim().toUpperCase() : '',
    category: h.category ? String(h.category).trim() : '',
    areaLabel: h.label ? String(h.label).trim() : '',
    residential: Boolean(h.residential),
    commercial: Boolean(h.commercial),
    industrial: Boolean(h.industrial)
  };
}

async function queryVacancyArea(base, entriesById, lon, lat) {
  const entry = entriesById.get('vacancy-composite');
  const url = resolveUrl(base, entriesById, 'vacancy-composite', LAYER_PATHS.vacancyComposite, false);
  const rows = await readParquetColumns(
    url,
    ['STREET_ADD', 'TOLEMI_DEF', 'PROPERTY_T', 'LRA_OWNED_', 'VACANT_BUI', 'CONDEMNATI', 'BISA_SCORE', 'YEAR_BUILT', 'bbox'],
    { byteLength: entry?.bytes, rgFilter: radiusRgFilter(lon, lat, 0.25) }
  );
  let total = 0;
  let vacantBuildings = 0;
  let condemned = 0;
  let lraOwned = 0;
  const classes = new Map();
  let worst = null;
  let worstScore = -Infinity;
  for (const r of rows) {
    const pt = bboxCenter4326(r);
    if (!pt) continue;
    const d = haversineMiles(lat, lon, pt.lat, pt.lon);
    if (d > 0.25) continue;
    total++;
    if (toNum(r.VACANT_BUI) === 1) vacantBuildings++;
    if (toNum(r.CONDEMNATI) === 1) condemned++;
    if (toNum(r.LRA_OWNED_) === 1) lraOwned++;
    const def = r.TOLEMI_DEF ? humanCase(r.TOLEMI_DEF) : '';
    if (def) classes.set(def, (classes.get(def) || 0) + 1);
    const score = toNum(r.BISA_SCORE);
    if (score !== null && score > worstScore) {
      worstScore = score;
      worst = {
        address: formatStreetAddress(r.STREET_ADD),
        classification: def,
        propertyType: r.PROPERTY_T ? humanCase(r.PROPERTY_T) : '',
        blightScore: score,
        yearBuilt: toNum(r.YEAR_BUILT),
        miles: roundMiles(d)
      };
    }
  }
  if (total === 0) {
    return { radiusMiles: 0.25, total: 0, vacantBuildings: 0, condemned: 0, lraOwned: 0, items: [], other: 0, worst: null };
  }
  const { items, other } = topCounts(classes, 4);
  return { radiusMiles: 0.25, total, vacantBuildings, condemned, lraOwned, items, other, worst };
}

async function queryLandBank(base, entriesById, lon, lat) {
  const entry = entriesById.get('lra-property');
  const url = resolveUrl(base, entriesById, 'lra-property', LAYER_PATHS.lraProperty, false);
  const rows = await readParquetColumns(
    url,
    ['Address', 'Status', 'Usage', 'PropertyType', 'SideLotEligible', 'Acres', 'LRA_PRICING', 'WARD', 'bbox'],
    { byteLength: entry?.bytes, rgFilter: radiusRgFilter(lon, lat, 0.25) }
  );
  const nearby = [];
  let sideLots = 0;
  for (const r of rows) {
    const pt = bboxCenter4326(r);
    if (!pt) continue;
    const d = haversineMiles(lat, lon, pt.lat, pt.lon);
    if (d > 0.25) continue;
    if (/^y(es)?$/i.test(String(r.SideLotEligible || ''))) sideLots++;
    nearby.push({
      address: formatStreetAddress(r.Address),
      status: r.Status ? humanCase(r.Status) : '',
      usage: r.Usage ? humanCase(r.Usage) : '',
      propertyType: r.PropertyType ? humanCase(r.PropertyType) : '',
      sideLotEligible: /^y(es)?$/i.test(String(r.SideLotEligible || '')),
      acres: toNum(r.Acres),
      price: toNum(r.LRA_PRICING),
      miles: roundMiles(d)
    });
  }
  nearby.sort((a, b) => a.miles - b.miles);
  return {
    radiusMiles: 0.25,
    total: nearby.length,
    sideLotEligible: sideLots,
    nearest: nearby.slice(0, 3)
  };
}

async function queryMva(base, entriesById, lon, lat) {
  const url = resolveUrl(base, entriesById, 'market-value-analysis', LAYER_PATHS.marketValueAnalysisPm, true);
  const hits = await queryPmtilesPoint(url, lon, lat, { limit: 1, maxZoom: 14 });
  const h = hits[0];
  if (!h) return null;
  const cluster = h.MVACluster ? String(h.MVACluster).trim().toUpperCase() : '';
  const pct = v => {
    const n = toNum(v);
    return n === null ? null : Math.round(n * 1000) / 10;
  };
  return {
    cluster,
    meaning: MVA_CLUSTER_MEANINGS[cluster] || '',
    geoid: h.geoid ? String(h.geoid) : '',
    medianSalePrice: toNum(h.MSP2123_CA),
    pctOwnerOccupied: pct(h.PHHOO),
    pctVacantBuildings: pct(h.PVacBuild),
    pctDistressedSales: pct(h.PDSale2123),
    pctVacantResLand: pct(h.PVResLand),
    permitsPer10k: toNum(h.PPerm10k)
  };
}

export function summarizeFoodRetailRows(rows, lon, lat) {
  const FOOD_CATEGORIES = /grocery|supermarket|convenience_store|farmers_market|food|butcher|bakery|greengrocer/i;
  const retailers = [];
  let groceryWithinHalfMi = 0;
  for (const r of rows || []) {
    const pt = bboxCenter4326(r);
    if (!pt) continue;
    const d = haversineMiles(lat, lon, pt.lat, pt.lon);
    const category = String(r.basic_category ?? r.category ?? '').trim();
    const name = r.names && typeof r.names === 'object'
      ? String(r.names.primary || '')
      : String(r.names ?? r.name ?? '');
    if (!name) continue;
    const isFood = FOOD_CATEGORIES.test(category);
    const isFullGrocery = /grocery|supermarket|farmers_market/i.test(category);
    if (!isFood) continue;
    if (d <= 0.5 && isFullGrocery) groceryWithinHalfMi++;
    if (d <= 2) {
      retailers.push({
        name: humanCase(name),
        type: category ? humanCase(category.replace(/_/g, ' ')) : 'Food retail',
        isFullGrocery,
        miles: roundMiles(d),
        _d: d
      });
    }
  }
  retailers.sort((a, b) => a._d - b._d);
  const strip = ({ _d, ...rest }) => rest;
  return {
    groceryWithinHalfMi,
    groceries: retailers.filter(r => r.isFullGrocery).slice(0, 3).map(strip),
    nearestRetailers: retailers.slice(0, 3).map(strip)
  };
}

async function queryFoodRetail(base, entriesById, lon, lat) {
  const entry = entriesById.get('overture-places');
  const url = resolveUrl(base, entriesById, 'overture-places', LAYER_PATHS.overturePlaces, false);
  const rows = await readParquetColumns(
    url,
    ['names', 'basic_category', 'confidence', 'bbox'],
    { byteLength: entry?.bytes, rgFilter: radiusRgFilter(lon, lat, 2) }
  );
  return summarizeFoodRetailRows(rows, lon, lat);
}

export function normalizeTractEquity(hit) {
  if (!hit) return null;
  const poverty = toNum(hit.pct_below_poverty);
  return {
    geoid: hit.geoid ? String(hit.geoid) : '',
    tract: hit.tract ? String(hit.tract) : '',
    category: poverty !== null && poverty >= 30
      ? 'High-poverty block group'
      : (poverty !== null && poverty >= 20 ? 'Elevated-poverty block group' : 'City of St. Louis block group'),
    lowIncome: poverty !== null && poverty >= 20,
    povertyRate: poverty,
    pctSnap: toNum(hit.pct_snap),
    medianHouseholdIncome: toNum(hit.median_hh_income),
    pctPeopleOfColor: toNum(hit.pct_people_of_color),
    pctNoVehicle: toNum(hit.pct_hh_no_vehicle),
    population: toNum(hit.population)
  };
}

async function queryTractEquity(base, entriesById, lon, lat) {
  const url = resolveUrl(base, entriesById, 'acs-block-groups', LAYER_PATHS.acsBlockGroupsPm, true);
  const hits = await queryPmtilesPoint(url, lon, lat, { limit: 1, maxZoom: 14 });
  return normalizeTractEquity(hits[0] || null);
}

async function queryHistoric(base, entriesById, lon, lat) {
  const pmUrl = resolveUrl(base, entriesById, 'historic-districts', LAYER_PATHS.historicDistrictsPm, true);
  const entry = entriesById.get('historic-landmarks');
  const pqUrl = resolveUrl(base, entriesById, 'historic-landmarks', LAYER_PATHS.historicLandmarks, false);
  const [districtRes, landmarkRes] = await Promise.allSettled([
    queryPmtilesPoint(pmUrl, lon, lat, { limit: 2, maxZoom: 14 }),
    readParquetColumns(pqUrl, ['bbox', 'geometry'], { byteLength: entry?.bytes })
  ]);
  const hits = districtRes.status === 'fulfilled' ? districtRes.value : [];
  const district = hits[0] || null;
  let landmarksWithinQuarterMi = 0;
  if (landmarkRes.status === 'fulfilled') {
    for (const r of landmarkRes.value) {
      const bboxD = bboxDistanceMiles4326(r.bbox, lon, lat);
      if (bboxD > 0.3) continue;
      const d = r.geometry ? pointToWkbDistanceMiles4326(r.geometry, lon, lat) : bboxD;
      if (d <= 0.25) landmarksWithinQuarterMi++;
    }
  }
  if (!district && landmarksWithinQuarterMi === 0) {
    return { district: null, landmarksWithinQuarterMi: 0 };
  }
  return {
    district: district
      ? {
        name: district.DISNAME ? humanCase(district.DISNAME) : '',
        designation: district.DIS_TYPE ? String(district.DIS_TYPE).trim() : '',
        number: district.DIS_NUM ? String(district.DIS_NUM).trim() : '',
        designatedYear: (() => {
          const ts = timestampOf(district.DIS_DATE);
          return ts ? new Date(ts).getUTCFullYear() : null;
        })()
      }
      : null,
    landmarksWithinQuarterMi
  };
}

// ---- Incentive & special districts (TIF / CID / SBD / Opportunity Zone / abatement)

async function queryIncentives(base, entriesById, lon, lat) {
  const tifUrl = resolveUrl(base, entriesById, 'tif-districts', LAYER_PATHS.tifDistrictsPm, true);
  const cidUrl = resolveUrl(base, entriesById, 'community-improvement-districts', LAYER_PATHS.cidPm, true);
  const sbdUrl = resolveUrl(base, entriesById, 'special-business-districts', LAYER_PATHS.sbdPm, true);
  const ozUrl = resolveUrl(base, entriesById, 'opportunity-zones', LAYER_PATHS.opportunityZonesPm, true);
  const abatedEntry = entriesById.get('tax-abated-parcels');
  const abatedUrl = resolveUrl(base, entriesById, 'tax-abated-parcels', LAYER_PATHS.taxAbatedParcels, false);

  const [tif, cid, sbd, oz, abated] = await Promise.allSettled([
    queryPmtilesPoint(tifUrl, lon, lat, { limit: 1, maxZoom: 14 }),
    queryPmtilesPoint(cidUrl, lon, lat, { limit: 1, maxZoom: 14 }),
    queryPmtilesPoint(sbdUrl, lon, lat, { limit: 1, maxZoom: 14 }),
    queryPmtilesPoint(ozUrl, lon, lat, { limit: 1, maxZoom: 14 }),
    readParquetColumns(abatedUrl, ['bbox'], { byteLength: abatedEntry?.bytes })
  ]);

  const districts = [];
  const first = res => (res.status === 'fulfilled' ? res.value?.[0] : null);
  const tifHit = first(tif);
  if (tifHit) {
    districts.push({
      kind: 'TIF',
      name: tifHit.Project_Name ? humanCase(tifHit.Project_Name) : String(tifHit.TIF_ID || 'TIF district'),
      detail: tifHit.Incentive_Status ? humanCase(tifHit.Incentive_Status) : ''
    });
  }
  const cidHit = first(cid);
  if (cidHit?.Name) {
    districts.push({
      kind: cidHit.DistrictTy ? String(cidHit.DistrictTy).trim() : 'CID',
      name: humanCase(cidHit.Name),
      detail: /^y(es)?$/i.test(String(cidHit.Active || '')) ? 'Active' : ''
    });
  }
  const sbdHit = first(sbd);
  if (sbdHit) {
    const sbdName = sbdHit.Name ?? sbdHit.NAME ?? sbdHit.DISTRICT;
    if (sbdName) {
      districts.push({ kind: 'SBD', name: humanCase(sbdName), detail: '' });
    }
  }
  const ozHit = first(oz);
  if (ozHit?.District_Name) {
    districts.push({ kind: 'OZ', name: humanCase(ozHit.District_Name), detail: 'Federal Opportunity Zone' });
  }

  let abatedWithinQuarterMi = 0;
  if (abated.status === 'fulfilled') {
    for (const r of abated.value) {
      if (bboxDistanceMiles4326(r.bbox, lon, lat) <= 0.25) abatedWithinQuarterMi++;
    }
  }

  if (districts.length === 0 && abatedWithinQuarterMi === 0) {
    return { districts: [], abatedWithinQuarterMi: 0 };
  }
  return { districts, abatedWithinQuarterMi };
}

// ---- Public safety

export function normalizeCityCrime(summary) {
  if (!summary || !summary.total) return null;
  return {
    scope: summary.scope || 'City of St. Louis',
    agencyLabel: 'St. Louis Metropolitan Police Department (SLMPD)',
    radiusMiles: summary.radiusMiles,
    windowMonths: summary.windowMonths,
    total: summary.total,
    violent: summary.violent,
    property: summary.property,
    society: summary.society,
    firearmInvolved: summary.firearmInvolved,
    district: summary.district || '',
    neighborhood: summary.neighborhood || '',
    offenseItems: summary.items || [],
    offenseOther: summary.other || 0
  };
}

async function readCrimeRows(base, entriesById, lon, lat, radiusMiles, windowMonths, now) {
  const entry = entriesById.get('crime');
  const url = resolveUrl(base, entriesById, 'crime', LAYER_PATHS.crime, false);
  const rows = await readParquetColumns(
    url,
    ['NIBRSCategory', 'Offense', 'CrimeAgainst', 'FirearmUsed', 'District', 'Neighborhood', 'IncidentDate', 'bbox'],
    { byteLength: entry?.bytes, rgFilter: radiusRgFilter(lon, lat, radiusMiles) }
  );
  const sinceMs = now.getTime() - windowMonths * 30.44 * 864e5;
  const hits = [];
  for (const r of rows) {
    const pt = bboxCenter4326(r);
    if (!pt) continue;
    if (haversineMiles(lat, lon, pt.lat, pt.lon) > radiusMiles) continue;
    const ts = timestampOf(r.IncidentDate);
    if (ts === null || ts < sinceMs) continue;
    hits.push(r);
  }
  return hits;
}

async function queryCityCrime(base, entriesById, lon, lat, now) {
  const radiusMiles = 0.5;
  const windowMonths = 12;
  const hits = await readCrimeRows(base, entriesById, lon, lat, radiusMiles, windowMonths, now);
  if (hits.length === 0) return null;
  const counts = new Map();
  let violent = 0;
  let property = 0;
  let society = 0;
  let firearm = 0;
  let district = '';
  let neighborhood = '';
  for (const r of hits) {
    const label = callTypePlain(r.NIBRSCategory || r.Offense || 'Other');
    counts.set(label, (counts.get(label) || 0) + 1);
    const against = String(r.CrimeAgainst || '').toLowerCase();
    if (against.includes('person')) violent++;
    else if (against.includes('propert')) property++;
    else if (against.includes('societ')) society++;
    if (/^(?:y|yes|true|1)$/i.test(String(r.FirearmUsed || ''))) firearm++;
    if (!district && r.District) district = String(r.District).trim();
    if (!neighborhood && r.Neighborhood) neighborhood = humanCase(r.Neighborhood);
  }
  const { items, other } = topCounts(counts, 5);
  return normalizeCityCrime({
    scope: neighborhood ? `${neighborhood}, St. Louis` : 'City of St. Louis',
    radiusMiles,
    windowMonths,
    total: hits.length,
    violent,
    property,
    society,
    firearmInvolved: firearm,
    district,
    neighborhood,
    items,
    other
  });
}

export function normalizePoliceDistrict(hit) {
  if (!hit) return null;
  const num = toNum(hit.DISTNUM ?? hit.DISTNO);
  if (num === null) return null;
  return {
    district: String(num),
    agency: 'SLMPD',
    patrolRole: `SLMPD District ${num}`,
    isPrimary: true
  };
}

export async function queryPoliceDistrict(base, entriesById, lon, lat, queryPoint = queryPmtilesPoint) {
  const url = resolveUrl(base, entriesById, 'police-districts', LAYER_PATHS.policeDistrictsPm, true);
  const hits = await queryPoint(url, lon, lat, { limit: 1, maxZoom: 12 });
  return normalizePoliceDistrict(hits?.[0] || null);
}

async function queryCrimeOffenses(base, entriesById, lon, lat, now) {
  const radiusMiles = 0.5;
  const windowMonths = 36;
  const hits = await readCrimeRows(base, entriesById, lon, lat, radiusMiles, windowMonths, now);
  if (hits.length === 0) return null;
  const counts = new Map();
  const against = new Map();
  let minYear = 9999;
  let maxYear = 0;
  for (const r of hits) {
    const label = callTypePlain(r.Offense || r.NIBRSCategory || 'Other');
    counts.set(label, (counts.get(label) || 0) + 1);
    const ag = humanCase(r.CrimeAgainst || '');
    if (ag) against.set(ag, (against.get(ag) || 0) + 1);
    const ts = timestampOf(r.IncidentDate);
    if (ts !== null) {
      const yr = new Date(ts).getUTCFullYear();
      if (yr < minYear) minYear = yr;
      if (yr > maxYear) maxYear = yr;
    }
  }
  const { items, other } = topCounts(counts, 5);
  const scope = `½ mi radius`;
  return {
    scope,
    total: hits.length,
    windowLabel: minYear <= maxYear ? `${minYear}–${maxYear} · ${scope}` : scope,
    items,
    other,
    byAgainst: Object.fromEntries(against)
  };
}

async function queryCsb311(base, entriesById, lon, lat, now) {
  const entry = entriesById.get('csb-311-requests');
  const url = resolveUrl(base, entriesById, 'csb-311-requests', LAYER_PATHS.csb311, false);
  const radiusMiles = 0.25;
  const windowMonths = 12;
  const rows = await readParquetColumns(
    url,
    ['PLAIN_ENGLISH_NAME_FOR_PROBLEMCODE', 'PROBLEMCODE', 'STATUS', 'DATETIMEINIT', 'DATETIMECLOSED', 'SUBMITTO', 'bbox'],
    { byteLength: entry?.bytes, rgFilter: radiusRgFilter(lon, lat, radiusMiles) }
  );
  const sinceMs = now.getTime() - windowMonths * 30.44 * 864e5;
  const counts = new Map();
  let total = 0;
  let open = 0;
  let closedWithin = 0;
  let closedDaysSum = 0;
  for (const r of rows) {
    const pt = bboxCenter4326(r);
    if (!pt) continue;
    if (haversineMiles(lat, lon, pt.lat, pt.lon) > radiusMiles) continue;
    const opened = timestampOf(r.DATETIMEINIT);
    if (opened === null || opened < sinceMs) continue;
    total++;
    const label = callTypePlain(r.PLAIN_ENGLISH_NAME_FOR_PROBLEMCODE || r.PROBLEMCODE || 'Other');
    counts.set(label, (counts.get(label) || 0) + 1);
    const closed = timestampOf(r.DATETIMECLOSED);
    const status = String(r.STATUS || '');
    if (closed === null && !/^(closed|cancel)/i.test(status)) {
      open++;
    }
    else if (closed !== null && closed >= opened) {
      closedWithin++;
      closedDaysSum += (closed - opened) / 864e5;
    }
  }
  if (total === 0) return null;
  const { items, other } = topCounts(counts, 5);
  return {
    radiusMiles,
    windowMonths,
    total,
    open,
    medianDaysToClose: closedWithin > 0 ? Math.round((closedDaysSum / closedWithin) * 10) / 10 : null,
    windowLabel: `last ${windowMonths} months · ¼ mi`,
    items,
    other
  };
}

// 2025 tornado damage survey points (the 16 May 2025 EF3 crossed the city).
async function queryTornado2025(base, entriesById, lon, lat) {
  const entry = entriesById.get('tornado-damage-2025');
  const url = resolveUrl(base, entriesById, 'tornado-damage-2025', LAYER_PATHS.tornado2025, false);
  const rows = await readParquetColumns(
    url,
    ['efscale', 'damage_txt', 'dod_txt', 'windspeed', 'surveydate', 'bbox'],
    { byteLength: entry?.bytes }
  );
  const radiusMiles = 0.5;
  let total = 0;
  let maxWind = 0;
  const scales = new Map();
  let nearest = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const r of rows) {
    const pt = bboxCenter4326(r);
    if (!pt) continue;
    const d = haversineMiles(lat, lon, pt.lat, pt.lon);
    if (d > radiusMiles) continue;
    total++;
    const wind = toNum(r.windspeed);
    if (wind !== null && wind > maxWind) maxWind = wind;
    const scale = r.efscale ? String(r.efscale).trim().toUpperCase() : '';
    if (scale) scales.set(scale, (scales.get(scale) || 0) + 1);
    if (d < bestD) {
      bestD = d;
      nearest = {
        efScale: scale,
        damage: r.damage_txt ? String(r.damage_txt).replace(/\s*\[[^\]]*\]/g, '').trim() : '',
        degreeOfDamage: r.dod_txt ? String(r.dod_txt).trim() : '',
        windMph: wind,
        miles: roundMiles(d)
      };
    }
  }
  if (total === 0) return null;
  const { items, other } = topCounts(scales, 4);
  const worst = [...scales.keys()].sort().pop() || '';
  return { radiusMiles, total, worstEfScale: worst, maxWindMph: maxWind || null, items, other, nearest };
}

// Nearest outdoor warning siren. The city publishes no fire-station or hospital layer,
// so this is the emergency-infrastructure point layer that does exist.
async function queryNearestSiren(base, entriesById, lon, lat) {
  const entry = entriesById.get('siren-locations');
  const url = resolveUrl(base, entriesById, 'siren-locations', LAYER_PATHS.sirenLocations, false);
  const rows = await readParquetColumns(
    url,
    ['Siren', 'SIREN_LOCATION_ADDRESS', 'TYPE', 'Working', 'Date_Last_Tested', 'Location_Description', 'Xfield', 'Yfield', 'bbox'],
    { byteLength: entry?.bytes }
  );
  let best = null;
  let bestMiles = Number.POSITIVE_INFINITY;
  for (const r of rows) {
    const pt = bboxCenter4326(r);
    if (!pt) continue;
    const miles = haversineMiles(lat, lon, pt.lat, pt.lon);
    if (miles < bestMiles) {
      bestMiles = miles;
      const tested = timestampOf(r.Date_Last_Tested);
      best = {
        name: r.Siren ? String(r.Siren).trim() : 'Outdoor warning siren',
        address: formatStreetAddress(r.SIREN_LOCATION_ADDRESS),
        model: r.TYPE ? String(r.TYPE).trim() : '',
        working: /^(?:y|yes|true|1)$/i.test(String(r.Working || '')),
        lastTested: tested ? new Date(tested).toISOString().slice(0, 10) : '',
        miles: roundMiles(miles)
      };
    }
  }
  return best && bestMiles <= 5 ? best : null;
}

// ------------------------------------------------------------------ Orchestrator

async function runTasks(taskMap, timeoutMs) {
  const keys = Object.keys(taskMap);
  const settled = await Promise.allSettled(
    keys.map(k => withTimeout(taskMap[k](), timeoutMs, k))
  );
  const result = {};
  const errors = {};
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (settled[i].status === 'fulfilled') {
      result[key] = settled[i].value;
    }
    else {
      result[key] = null;
      errors[key] = settled[i].reason?.message || 'Unavailable';
    }
  }
  return { result, errors };
}

/**
 * Fetches on-demand specialized datasets for the selected report template.
 * Always resolves cleanly (never throws on individual slow/offline datasets).
 *
 * Resolves against DEFAULT_CATALOG_BASE (the City of St. Louis mirror) only -- never
 * against a caller-supplied base. The 314maps root catalog (config/home.config.js
 * `catalogBaseUrl`) hosts metadata only, not data bytes, so it must never be plumbed
 * in here. See AGENTS.md "Data wiring: base URLs".
 */
export async function enrichReportData(templateId, {
  location,
  briefing = null,
  entries = [],
  timeoutMs = 4000,
  now = new Date()
} = {}) {
  const template = getReportTemplate(templateId);
  const lon = Number(location?.lon);
  const lat = Number(location?.lat);
  if (template.id === 'overview' || !Number.isFinite(lon) || !Number.isFinite(lat)) {
    return { templateId: template.id, extras: {}, errors: {} };
  }

  const base = DEFAULT_CATALOG_BASE;
  const entriesById = new Map((entries || []).filter(e => e?.id).map(e => [e.id, e]));
  void briefing;

  let taskMap = {};
  if (template.id === 'real-estate') {
    taskMap = {
      parcel: () => queryParcel(base, entriesById, lon, lat),
      rentMarket: () => queryRentMarket(base, entriesById, lon, lat),
      broadband: () => queryBroadband(base, entriesById, lon, lat),
      schools: () => querySchools(base, entriesById, lon, lat),
      historic: () => queryHistoric(base, entriesById, lon, lat),
      mva: () => queryMva(base, entriesById, lon, lat)
    };
  }
  else if (template.id === 'land-survey') {
    taskMap = {
      parcel: () => queryParcel(base, entriesById, lon, lat),
      landUse: () => queryLandUse(base, entriesById, lon, lat),
      cityBlock: () => queryCityBlock(base, entriesById, lon, lat),
      floodControls: () => queryFloodControls(base, entriesById, lon, lat),
      leadLines: () => queryLeadLines(base, entriesById, lon, lat),
      incentives: () => queryIncentives(base, entriesById, lon, lat)
    };
  }
  else if (template.id === 'environment') {
    taskMap = {
      landUse: () => queryLandUse(base, entriesById, lon, lat),
      floodControls: () => queryFloodControls(base, entriesById, lon, lat),
      holcArea: () => queryHolcArea(base, entriesById, lon, lat),
      tractEquity: () => queryTractEquity(base, entriesById, lon, lat),
      foodRetail: () => queryFoodRetail(base, entriesById, lon, lat),
      leadLines: () => queryLeadLines(base, entriesById, lon, lat)
    };
  }
  else if (template.id === 'crime-safety') {
    taskMap = {
      cityCrime: () => queryCityCrime(base, entriesById, lon, lat, now),
      policeDistrict: () => queryPoliceDistrict(base, entriesById, lon, lat),
      crimeOffenses: () => queryCrimeOffenses(base, entriesById, lon, lat, now),
      csb311: () => queryCsb311(base, entriesById, lon, lat, now),
      tornado2025: () => queryTornado2025(base, entriesById, lon, lat),
      nearestSiren: () => queryNearestSiren(base, entriesById, lon, lat),
      vacancyArea: () => queryVacancyArea(base, entriesById, lon, lat),
      landBank: () => queryLandBank(base, entriesById, lon, lat)
    };
  }

  const { result, errors } = await runTasks(taskMap, timeoutMs);
  return {
    templateId: template.id,
    extras: result,
    errors
  };
}
