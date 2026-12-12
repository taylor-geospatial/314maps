// On-demand resilient enrichment for 956maps 5-template address/neighborhood reports.
// Runs only the tiny HTTP/2 range reads (PMTiles z14 + column-pruned hyparquet) needed
// for the chosen report template, bounded by Promise.allSettled + 4s per-layer timeout.

import { parquetReadObjects } from 'hyparquet';
import { compressors } from 'hyparquet-compressors';
import homeConfig from '../../config/home.config.js';
import { metersPerDegree, openParquet, parseWKB } from './saNeighborhood3d';
import { callTypePlain, humanCase } from './saPlainLanguage';
import { queryPmtilesPoint } from './saPmtilesLookup';
import { DEFAULT_REPORT_TEMPLATE, REPORT_TEMPLATES, getReportTemplate } from './saReportMeta';

export const DEFAULT_CATALOG_BASE = 'https://data.source.coop/isaaccorley/956maps';
export { DEFAULT_REPORT_TEMPLATE, REPORT_TEMPLATES, getReportTemplate };

const SITE_URL = String(homeConfig.siteUrl || 'https://956maps.com').replace(/\/+$/, '');

export const LAYER_PATHS = {
  parcelsPm: 'parcels-and-property/cameron-cad-parcels-2026/cameron-cad-parcels-2026.pmtiles',
  hudFmr: 'economy-and-housing/hud-safmr-cameron-2026/hud-safmr-cameron-2026.parquet',
  fccBroadband: 'infrastructure-and-utilities/fcc-bdc-cameron-h3/fcc-bdc-cameron-h3.parquet',
  fccBroadbandPm: 'infrastructure-and-utilities/fcc-bdc-cameron-h3/fcc-bdc-cameron-h3.pmtiles',
  teaSchools: 'civic-and-boundaries/tea-cameron-schools/tea-cameron-schools.parquet',
  saraLomr: 'environment-and-water/fema-nfhl-bfe/fema-nfhl-bfe.parquet',
  eaaWells: 'environment-and-water/twdb-water-wells/twdb-water-wells.parquet',
  ssurgoPm: 'environment-and-water/usda-ssurgo-soils/usda-ssurgo-soils.pmtiles',
  geologyPm: 'environment-and-water/usgs-geologic-atlas/usgs-geologic-atlas.pmtiles',
  geologyPq: 'environment-and-water/usgs-geologic-atlas/usgs-geologic-atlas.parquet',
  habitatPm: 'environment-and-water/usfws-critical-habitat/usfws-critical-habitat.pmtiles',
  habitatPq: 'environment-and-water/usfws-critical-habitat/usfws-critical-habitat.parquet',
  wetlandsPm: 'environment-and-water/usfws-nwi-wetlands/usfws-nwi-wetlands.pmtiles',
  wetlandsPq: 'environment-and-water/usfws-nwi-wetlands/usfws-nwi-wetlands.parquet',
  saraWatershedsPm: 'environment-and-water/bpub-resaca-systems/bpub-resaca-systems.pmtiles',
  wbdWatershedsPm: 'environment-and-water/usgs-wbd-watersheds/usgs-wbd-watersheds.pmtiles',
  usaceDams: 'environment-and-water/usace-nid-dams/usace-nid-dams.parquet',
  saraWaterQuality: 'environment-and-water/bpub-resaca-water-quality/bpub-resaca-water-quality.parquet',
  usdaFoodAccessPm: 'economy-and-housing/census-acs5-cameron-2024/census-acs5-cameron-2024.pmtiles',
  usdaSnapMarkets: 'economy-and-housing/usda-snap-cameron-retailers/usda-snap-cameron-retailers.parquet',
  sapdOffenses: 'safety-and-emergency/fbi-nibrs-cameron-incidents/fbi-nibrs-cameron-incidents.parquet',
  bcso30d: 'safety-and-emergency/tcole-cameron-traffic-stops/tcole-cameron-traffic-stops.parquet',
  muniCrimePm: 'safety-and-emergency/cameron-municipal-crime-rates-2025/cameron-municipal-crime-rates-2025.pmtiles',
  bcsoPatrolPm: 'civic-and-boundaries/cameron-commissioner-precincts/cameron-commissioner-precincts.pmtiles',
  aampoCrashes: 'safety-and-emergency/rgvmpo-collisions-severity/rgvmpo-collisions-severity.parquet',
  esdFire: 'safety-and-emergency/cameron-fire-ems-stations/cameron-fire-ems-stations.parquet',
  haltSensors: 'infrastructure-and-utilities/usace-nld-levees/usace-nld-levees.parquet'
};

export const TEMPLATE_SOURCE_IDS = {
  overview: [
    'cameron-cad-parcels-2026',
    'fema-nfhl-flood-zones',
    'noaa-slr-inundation',
    'usda-ssurgo-soils',
    'cob-zoning-districts',
    'cameron-cities-2026',
    'cameron-commissioner-precincts',
    'tea-cameron-school-districts-2026',
    'census-tiger-cameron-zctas',
    'tx-oag-colonias-2020',
    'census-acs5-cameron-2024',
    'cameron-fire-ems-stations',
    'rgvmpo-collisions-severity'
  ],
  'real-estate': [
    'cameron-cad-parcels-2026',
    'cob-zoning-districts',
    'harlingen-zoning',
    'spi-zoning',
    'la-feria-zoning',
    'fema-nfhl-flood-zones',
    'noaa-slr-inundation',
    'usda-ssurgo-soils',
    'hud-safmr-cameron-2026',
    'fcc-bdc-cameron-h3',
    'tea-cameron-school-districts-2026',
    'tea-cameron-schools'
  ],
  'land-survey': [
    'cameron-cad-parcels-2026',
    'fema-nfhl-flood-zones',
    'fema-nfhl-bfe',
    'noaa-slr-inundation',
    'usgs-cameron-lidar-dem',
    'usace-nld-levees',
    'usda-ssurgo-soils',
    'usgs-geologic-atlas',
    'usfws-nwi-wetlands',
    'usfws-critical-habitat',
    'usgs-wbd-watersheds',
    'tceq-lpst-sites',
    'rrc-oil-gas-wells'
  ],
  agriculture: [
    'usda-ssurgo-soils',
    'usda-cropland-2024',
    'naip-cameron-2024',
    'usfws-critical-habitat',
    'usfws-nwi-wetlands',
    'nhdplus-waterbodies',
    'usgs-wbd-watersheds',
    'fema-nfhl-flood-zones',
    'usfws-wildlife-refuges',
    'usda-snap-cameron-retailers'
  ],
  'crime-safety': [
    'cameron-municipal-crime-rates-2025',
    'fbi-nibrs-cameron-incidents',
    'tcole-cameron-traffic-stops',
    'tx-oag-cameron-officer-shootings',
    'tx-oag-cameron-custodial-deaths',
    'rgvmpo-collisions-severity',
    'cameron-fire-ems-stations',
    'cameron-hospitals',
    'cameron-police-stations',
    'txdot-cameron-evacuation-routes'
  ]
};

export const IMAGERY_CATALOG_LINKS = {
  cropland: {
    id: 'usda-cropland-2024',
    title: 'USDA 2024 Cropland Data Layer (30m)',
    url: `${SITE_URL}/#/imagery-and-elevation/usda-cropland-2024/collection.json`
  },
  naip: {
    id: 'naip-cameron-2024',
    title: 'USDA 2024 NAIP Aerial Imagery',
    url: `${SITE_URL}/#/imagery-and-elevation/naip-cameron-2024/collection.json`
  },
  starbaseNaip: {
    id: 'naip-starbase-boca-chica-2024',
    title: 'USDA 2024 60cm Starbase & SPI Aerial Imagery',
    url: `${SITE_URL}/#/imagery-and-elevation/naip-starbase-boca-chica-2024/collection.json`
  }
};

export const DPS_SEX_OFFENDER_URL = 'https://publicsite.dps.texas.gov/SexOffenderRegistry';

const STATE_CD_GROUPS = {
  A: 'Single-Family Residential',
  B: 'Multifamily Residential',
  C: 'Vacant Land',
  D: 'Agricultural / Open Space',
  E: 'Rural Land & Improvements',
  F: 'Commercial / Industrial',
  J: 'Utility',
  M: 'Manufactured / Personal',
  X: 'Tax-Exempt / Civic'
};

const COWARDIN_SYSTEMS = {
  E: 'Estuarine',
  P: 'Palustrine',
  R: 'Riverine',
  L: 'Lacustrine',
  M: 'Marine'
};

function landUseGroupFromStateCd(code) {
  const s = String(code || '').trim().toUpperCase();
  if (!s) return '';
  if (s === 'F2') return 'Industrial';
  if (s === 'F1') return 'Commercial';
  return STATE_CD_GROUPS[s[0]] || s;
}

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
  const lat = Number(row?.Latitude ?? row?.latitude);
  const lon = Number(row?.Longitude ?? row?.longitude);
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

function formatHighwayRoad(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const ih = s.match(/^IH0*(\d+\w*)$/i);
  if (ih) return `I-${ih[1]}`;
  const us = s.match(/^US0*(\d+\w*)$/i);
  if (us) return `US-${us[1]}`;
  const sl = s.match(/^SL0*(\d+\w*)$/i);
  if (sl) return `Loop ${sl[1]}`;
  const sh = s.match(/^SH0*(\d+\w*)$/i);
  if (sh) return `SH-${sh[1]}`;
  const fm = s.match(/^FM0*(\d+\w*)$/i);
  if (fm) return `FM ${fm[1]}`;
  return humanCase(s);
}

function roundMiles(m) {
  if (!Number.isFinite(m)) return null;
  if (m < 0.05) return 0;
  return Math.round(m * 100) / 100;
}

function cleanBase(catalogBaseUrl) {
  return String(catalogBaseUrl || DEFAULT_CATALOG_BASE).replace(/\/+$/, '');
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

function getRgBboxStats(rg) {
  const out = {};
  for (const col of rg.columns || []) {
    const path = (col.meta_data?.path_in_schema || []).join('.');
    const stats = col.meta_data?.statistics;
    if (!stats) continue;
    if (path === 'bbox.xmin') out.xmin = toNum(stats.min_value ?? stats.min);
    else if (path === 'bbox.xmax') out.xmax = toNum(stats.max_value ?? stats.max);
    else if (path === 'bbox.ymin') out.ymin = toNum(stats.min_value ?? stats.min);
    else if (path === 'bbox.ymax') out.ymax = toNum(stats.max_value ?? stats.max);
  }
  return out;
}

function rgMatchesBbox(rg, minLon, maxLon, minLat, maxLat) {
  const s = getRgBboxStats(rg);
  if (s.xmax != null && s.xmax < minLon) return false;
  if (s.xmin != null && s.xmin > maxLon) return false;
  if (s.ymax != null && s.ymax < minLat) return false;
  if (s.ymin != null && s.ymin > maxLat) return false;
  return true;
}

async function readParquetColumns(url, columns, { rgFilter = null, byteLength = null } = {}) {
  const { file, metadata } = await openParquet(url, byteLength);
  const rgs = metadata.row_groups || [];
  if (!rgFilter || rgs.length <= 1) {
    return parquetReadObjects({ file, metadata, compressors, columns, utf8: false });
  }
  const ranges = [];
  let rowOffset = 0;
  for (const rg of rgs) {
    const count = Number(rg.num_rows || 0);
    if (rgFilter(rg)) {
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
      parquetReadObjects({ file, metadata, compressors, columns, rowStart, rowEnd, utf8: false })
    )
  );
  return parts.flat();
}

function topCounts(map, limit = 5) {
  const entries = [...map.entries()].sort((a, b) => b[1] - a[1]);
  const items = entries.slice(0, limit).map(([label, n]) => ({ label, n }));
  const other = entries.slice(limit).reduce((sum, [, n]) => sum + n, 0);
  return { items, other };
}

// ------------------------------------------------------------------ Layer Queries

async function queryParcel(base, entriesById, lon, lat) {
  const url = resolveUrl(base, entriesById, 'cameron-cad-parcels-2026', LAYER_PATHS.parcelsPm, true);
  const hits = await queryPmtilesPoint(url, lon, lat, { limit: 1, maxZoom: 14 });
  const hit = hits[0];
  if (!hit) return null;
  const mkt = toNum(hit.market ?? hit.appraised ?? hit.MKT_VALUE);
  const acres = toNum(hit.acres ?? hit.GIS_AREA);
  const stateCd = hit.statecd ?? hit.STAT_LAND_USE ?? '';
  return {
    propId: hit.prop_id || hit.PROP_ID ? String(hit.prop_id ?? hit.PROP_ID).trim() : '',
    situsAddr: hit.situsdispl || hit.SITUS_ADDR ? humanCase(hit.situsdispl ?? hit.SITUS_ADDR) : '',
    landUseCode: String(stateCd).trim(),
    landUseGroup: hit.land_use_group ? String(hit.land_use_group).trim() : landUseGroupFromStateCd(stateCd),
    marketValue: mkt !== null && mkt > 0 ? mkt : null,
    area: acres !== null && acres > 0 ? acres : null,
    areaUnit: hit.GIS_AREA_UNIT ? String(hit.GIS_AREA_UNIT).trim() : 'Acres',
    legalDesc: hit.legal1 || hit.LEGAL_DESC ? String(hit.legal1 ?? hit.LEGAL_DESC).trim() : '',
    taxYear: toNum(hit.pyear ?? hit.TAX_YEAR) || 2026
  };
}

async function queryHudFmr(base, entriesById, lon, lat, zip) {
  const entry = entriesById.get('hud-safmr-cameron-2026');
  const url = resolveUrl(base, entriesById, 'hud-safmr-cameron-2026', LAYER_PATHS.hudFmr, false);
  const rows = await readParquetColumns(
    url,
    ['zip_code', 'GEOID', 'safmr_0br', 'safmr_1br', 'safmr_2br', 'safmr_3br', 'safmr_4br', 'bbox'],
    { byteLength: entry?.bytes }
  );
  const cleanZip = String(zip || '').trim().slice(0, 5);
  let match = null;
  if (cleanZip) {
    match = rows.find(r => String(r.zip_code || r.GEOID || '').trim().slice(0, 5) === cleanZip) || null;
  }
  if (!match) {
    let bestD = Number.POSITIVE_INFINITY;
    for (const r of rows) {
      const d = bboxDistanceMiles4326(r.bbox, lon, lat);
      if (d < bestD && d <= 2) {
        bestD = d;
        match = r;
      }
    }
  }
  if (!match) return null;
  return {
    zip: String(match.zip_code || match.GEOID || cleanZip).trim(),
    br0: toNum(match.safmr_0br),
    br1: toNum(match.safmr_1br),
    br2: toNum(match.safmr_2br),
    br3: toNum(match.safmr_3br),
    br4: toNum(match.safmr_4br)
  };
}

export function normalizeBroadbandHit(hit) {
  if (!hit) return null;
  const totalBsls = toNum(hit.TotalBSLs);
  const servedBsls = toNum(hit.ServedBSLs);
  const fiberBsls = toNum(hit.ServedBSLsFiber);
  const servedPct = toNum(hit.served_pct) ?? (totalBsls && servedBsls !== null ? Math.round((servedBsls / totalBsls) * 1000) / 10 : null);
  const fiberPct = toNum(hit.fiber_pct) ?? (totalBsls && fiberBsls !== null ? Math.round((fiberBsls / totalBsls) * 1000) / 10 : null);
  let tier = hit.broadband_tier ? String(hit.broadband_tier).trim() : '';
  if (!tier && servedPct !== null) {
    if (fiberPct !== null && fiberPct >= 50) tier = 'High Fiber';
    else if (servedPct >= 80) tier = 'Broadband Served';
    else if (servedPct > 0) tier = 'Partial Broadband';
    else tier = 'Unserved';
  }
  return {
    totalBsls,
    servedPct,
    fiberPct,
    providers: toNum(hit.UniqueProviders),
    fiberProviders: toNum(hit.UniqueProvidersFiber),
    tier
  };
}

export async function queryFccBroadband(base, entriesById, lon, lat, queryPoint = queryPmtilesPoint) {
  const pmUrl = resolveUrl(base, entriesById, 'fcc-bdc-cameron-h3', LAYER_PATHS.fccBroadbandPm, true);
  try {
    const hits = await queryPoint(pmUrl, lon, lat, { limit: 1, maxZoom: 14 });
    if (hits?.[0]) {
      return normalizeBroadbandHit(hits[0]);
    }
  }
  catch {
    // Fall back to exact WKB geometry distance on Parquet if PMTiles is unavailable.
  }
  const entry = entriesById.get('fcc-bdc-cameron-h3');
  const url = resolveUrl(base, entriesById, 'fcc-bdc-cameron-h3', LAYER_PATHS.fccBroadband, false);
  const rows = await readParquetColumns(
    url,
    [
      'TotalBSLs', 'ServedBSLs', 'ServedBSLsFiber', 'UniqueProviders', 'UniqueProvidersFiber',
      'bbox', 'geometry'
    ],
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

async function queryTeaSchools(base, entriesById, lon, lat) {
  const entry = entriesById.get('tea-cameron-schools');
  const url = resolveUrl(base, entriesById, 'tea-cameron-schools', LAYER_PATHS.teaSchools, false);
  const rows = await readParquetColumns(
    url,
    [
      'name', 'district_name', 'campus_type', 'low_grade', 'high_grade',
      'tea_2025_overall_rating', 'tea_2025_overall_score', 'tea_2025_number_of_students',
      'tea_2025_grades_served', 'latitude', 'longitude', 'bbox'
    ],
    { byteLength: entry?.bytes }
  );
  const scored = [];
  for (const r of rows) {
    const pt = bboxCenter4326(r);
    if (!pt) continue;
    const miles = haversineMiles(lat, lon, pt.lat, pt.lon);
    if (miles <= 5) {
      const grades = r.tea_2025_grades_served
        ? String(r.tea_2025_grades_served).trim()
        : [r.low_grade, r.high_grade].filter(Boolean).join(' – ');
      scored.push({
        name: humanCase(r.name || ''),
        district: humanCase(r.district_name || ''),
        type: String(r.campus_type || '').trim(),
        grades,
        rating: String(r.tea_2025_overall_rating || '').trim() || 'NR',
        score: toNum(r.tea_2025_overall_score),
        students: toNum(r.tea_2025_number_of_students),
        year: '2024–2025',
        miles: roundMiles(miles)
      });
    }
  }
  scored.sort((a, b) => a.miles - b.miles);
  return scored.slice(0, 5);
}

async function querySoilFull(base, entriesById, lon, lat) {
  const url = resolveUrl(base, entriesById, 'usda-ssurgo-soils', LAYER_PATHS.ssurgoPm, true);
  const hits = await queryPmtilesPoint(url, lon, lat, { limit: 1, maxZoom: 13 });
  const h = hits[0];
  if (!h) return null;
  return {
    name: h.muname ? String(h.muname).trim() : '',
    musym: h.musym ? String(h.musym).trim() : '',
    farmlandClass: h.farmlndcl ? String(h.farmlndcl).trim() : '',
    drainage: h.drclassdcd ? String(h.drclassdcd).trim() : '',
    hydroGroup: h.hydgrpdcd ? String(h.hydgrpdcd).trim() : '',
    floodFreq: h.flodfreqdcd ? String(h.flodfreqdcd).trim() : '',
    dwellingNoBasement: h.engdwobdcd ? String(h.engdwobdcd).trim() : '',
    dwellingWithBasement: '',
    corrosionConcrete: '',
    corrosionSteel: '',
    taxOrder: h.dom_taxorder ? String(h.dom_taxorder).trim() : '',
    taxClass: h.dom_taxsubgrp ? String(h.dom_taxsubgrp).trim() : '',
    aws100: toNum(h.aws0100wta)
  };
}

async function querySaraLomr(base, entriesById, lon, lat) {
  const entry = entriesById.get('fema-nfhl-bfe');
  const url = resolveUrl(base, entriesById, 'fema-nfhl-bfe', LAYER_PATHS.saraLomr, false);
  const rows = await readParquetColumns(
    url,
    ['BFE_LN_ID', 'ELEV', 'LEN_UNIT', 'V_DATUM', 'SOURCE_CIT', 'bbox', 'geometry'],
    { byteLength: entry?.bytes }
  );
  const nearby = [];
  for (const r of rows) {
    const bboxD = bboxDistanceMiles4326(r.bbox, lon, lat);
    if (bboxD > 1.05) continue;
    const d = r.geometry ? pointToWkbDistanceMiles4326(r.geometry, lon, lat) : bboxD;
    if (d <= 1.0) {
      const elev = toNum(r.ELEV);
      nearby.push({
        caseNo: elev !== null ? `BFE ${elev} ${String(r.LEN_UNIT || 'ft').trim()} (${String(r.V_DATUM || 'NAVD88').trim()})` : String(r.BFE_LN_ID || '').trim(),
        effDate: String(r.V_DATUM || 'NAVD88').trim(),
        year: null,
        source: String(r.SOURCE_CIT || 'FEMA NFHL').trim(),
        community: 'Cameron County',
        miles: roundMiles(d),
        _d: d
      });
    }
  }
  nearby.sort((a, b) => a._d - b._d);
  return {
    countWithin1Mi: nearby.length,
    nearest: nearby.slice(0, 3).map(({ _d, ...rest }) => rest)
  };
}

async function queryEaaWells(base, entriesById, lon, lat) {
  const entry = entriesById.get('twdb-water-wells');
  const url = resolveUrl(base, entriesById, 'twdb-water-wells', LAYER_PATHS.eaaWells, false);
  const rows = await readParquetColumns(
    url,
    ['StateWellNumber', 'PrimaryWaterUse', 'Elevation', 'AquiferCodeName', 'WellType', 'WellDepth', 'bbox'],
    { byteLength: entry?.bytes }
  );
  const nearby = [];
  for (const r of rows) {
    const pt = bboxCenter4326(r);
    if (!pt) continue;
    const d = haversineMiles(lat, lon, pt.lat, pt.lon);
    if (d <= 8) {
      nearby.push({
        name: r.StateWellNumber ? `TWDB Well ${String(r.StateWellNumber).trim()}` : 'TWDB Water Well',
        type: String(r.PrimaryWaterUse || r.WellType || '').trim(),
        status: r.WellDepth ? `${Math.round(Number(r.WellDepth))} ft depth` : '',
        zone: String(r.AquiferCodeName || 'Gulf Coast Aquifer').replace(/^\d+\w+\s*-\s*/, '').trim(),
        elevFt: toNum(r.Elevation),
        miles: roundMiles(d)
      });
    }
  }
  nearby.sort((a, b) => a.miles - b.miles);
  return nearby.slice(0, 3);
}

async function queryGeologyKarst(base, entriesById, lon, lat) {
  const pmUrl = resolveUrl(base, entriesById, 'usgs-geologic-atlas', LAYER_PATHS.geologyPm, true);
  const hits = await queryPmtilesPoint(pmUrl, lon, lat, { limit: 2, maxZoom: 10 }).catch(() => []);
  const unitHit = hits[0] || null;
  const code = unitHit?.ROCKUNIT_CD ? String(unitHit.ROCKUNIT_CD).trim() : '';
  return {
    unitCode: code,
    unitName: code ? `Quaternary Coastal / Rio Grande Delta (${code})` : '',
    period: code.startsWith('Q') ? 'Quaternary' : '',
    category: unitHit?.BEG_ORIGIN_CD ? `BEG Origin ${String(unitHit.BEG_ORIGIN_CD).trim()}` : 'Coastal Plain',
    nearestKarst: null,
    nearestFault: null
  };
}

async function queryCriticalHabitat(base, entriesById, lon, lat) {
  const entry = entriesById.get('usfws-critical-habitat');
  const pmUrl = resolveUrl(base, entriesById, 'usfws-critical-habitat', LAYER_PATHS.habitatPm, true);
  const pqUrl = resolveUrl(base, entriesById, 'usfws-critical-habitat', LAYER_PATHS.habitatPq, false);
  const [pmRes, pqRes] = await Promise.allSettled([
    queryPmtilesPoint(pmUrl, lon, lat, { limit: 2, maxZoom: 10 }),
    readParquetColumns(
      pqUrl,
      ['comname', 'sciname', 'status', 'listing_status', 'bbox', 'geometry'],
      { byteLength: entry?.bytes }
    )
  ]);
  const onSite = pmRes.status === 'fulfilled' && pmRes.value.length > 0 ? pmRes.value[0] : null;
  let nearest = null;
  let bestDist = Number.POSITIVE_INFINITY;
  if (pqRes.status === 'fulfilled') {
    for (const r of pqRes.value) {
      const bboxD = bboxDistanceMiles4326(r.bbox, lon, lat);
      if (bboxD > 10.05 || bboxD >= bestDist) continue;
      const d = r.geometry ? pointToWkbDistanceMiles4326(r.geometry, lon, lat) : bboxD;
      if (d < bestDist) {
        bestDist = d;
        nearest = {
          name: humanCase(r.comname || 'Critical habitat'),
          group: String(r.sciname || '').trim(),
          status: String(r.listing_status || r.status || '').trim(),
          miles: roundMiles(d)
        };
      }
    }
  }
  return {
    onSite: onSite ? humanCase(onSite.comname || 'Designated critical habitat') : '',
    nearest: nearest && bestDist <= 10 ? nearest : null
  };
}

async function queryWetlands(base, entriesById, lon, lat) {
  const entry = entriesById.get('usfws-nwi-wetlands');
  const pmUrl = resolveUrl(base, entriesById, 'usfws-nwi-wetlands', LAYER_PATHS.wetlandsPm, true);
  const pqUrl = resolveUrl(base, entriesById, 'usfws-nwi-wetlands', LAYER_PATHS.wetlandsPq, false);
  const dLat = 1.05 / 69.172;
  const dLon = dLat / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const [pmRes, pqRes] = await Promise.allSettled([
    queryPmtilesPoint(pmUrl, lon, lat, { limit: 1, maxZoom: 13 }),
    readParquetColumns(pqUrl, ['WETLAND_TYPE', 'ATTRIBUTE', 'ACRES', 'bbox', 'geometry'], {
      byteLength: entry?.bytes,
      rgFilter: rg => rgMatchesBbox(rg, lon - dLon, lon + dLon, lat - dLat, lat + dLat)
    })
  ]);
  const onSite = pmRes.status === 'fulfilled' && pmRes.value.length > 0 ? pmRes.value[0] : null;
  let countHalfMi = 0;
  let nearest = null;
  let bestDist = Number.POSITIVE_INFINITY;
  if (pqRes.status === 'fulfilled') {
    for (const r of pqRes.value) {
      const bboxD = bboxDistanceMiles4326(r.bbox, lon, lat);
      if (bboxD > 1.05) continue;
      const d = r.geometry ? pointToWkbDistanceMiles4326(r.geometry, lon, lat) : bboxD;
      if (d <= 0.5) countHalfMi++;
      if (d <= 1.0 && d < bestDist) {
        bestDist = d;
        const attrCode = String(r.ATTRIBUTE || '').trim().toUpperCase();
        nearest = {
          type: String(r.WETLAND_TYPE || 'Wetland').trim(),
          system: COWARDIN_SYSTEMS[attrCode[0]] || '',
          acres: toNum(r.ACRES),
          miles: roundMiles(d)
        };
      }
    }
  }
  return {
    onSiteType: onSite ? String(onSite.WETLAND_TYPE || '').trim() : '',
    countWithinHalfMi: countHalfMi,
    nearest
  };
}

async function queryWatersheds(base, entriesById, lon, lat) {
  const resacaUrl = resolveUrl(base, entriesById, 'bpub-resaca-systems', LAYER_PATHS.saraWatershedsPm, true);
  const wbdUrl = resolveUrl(base, entriesById, 'usgs-wbd-watersheds', LAYER_PATHS.wbdWatershedsPm, true);
  const [resacaRes, wbdRes] = await Promise.allSettled([
    queryPmtilesPoint(resacaUrl, lon, lat, { limit: 1, maxZoom: 14 }),
    queryPmtilesPoint(wbdUrl, lon, lat, { limit: 1, maxZoom: 9 })
  ]);
  const resaca = resacaRes.status === 'fulfilled' ? resacaRes.value[0] : null;
  const wbd = wbdRes.status === 'fulfilled' ? wbdRes.value[0] : null;
  if (!resaca && !wbd) return null;
  const sqKm = toNum(wbd?.areasqkm);
  return {
    saraBasin: resaca?.NAME ? String(resaca.NAME).trim() : (wbd?.name ? String(wbd.name).replace(/^\d+-/, '').trim() : ''),
    saraAreaSqMi: sqKm ? Math.round(sqKm * 0.386102 * 10) / 10 : null,
    huc12Name: wbd?.name ? String(wbd.name).replace(/^\d+-/, '').trim() : '',
    huc12: wbd?.huc12 ? String(wbd.huc12).trim() : '',
    huc8Name: ''
  };
}

async function queryUsaceDams(base, entriesById, lon, lat) {
  const entry = entriesById.get('usace-nid-dams');
  const url = resolveUrl(base, entriesById, 'usace-nid-dams', LAYER_PATHS.usaceDams, false);
  const rows = await readParquetColumns(
    url,
    [
      'NAME', 'RIVER_OR_STREAM', 'HAZARD_POTENTIAL', 'PRIMARY_PURPOSE',
      'NID_HEIGHT', 'YEAR_COMPLETED', 'NRCS_WATERSHED_DAM_AUTH', 'bbox'
    ],
    { byteLength: entry?.bytes }
  );
  const all = [];
  for (const r of rows) {
    const pt = bboxCenter4326(r);
    if (!pt) continue;
    const d = haversineMiles(lat, lon, pt.lat, pt.lon);
    all.push({
      name: String(r.NAME || '').trim(),
      stream: String(r.RIVER_OR_STREAM || '').trim(),
      hazard: String(r.HAZARD_POTENTIAL || '').trim(),
      purpose: String(r.PRIMARY_PURPOSE || '').trim(),
      heightFt: toNum(r.NID_HEIGHT),
      year: toNum(r.YEAR_COMPLETED),
      isNrcs: /^yes|true|1$/i.test(String(r.NRCS_WATERSHED_DAM_AUTH || '')),
      miles: roundMiles(d)
    });
  }
  all.sort((a, b) => a.miles - b.miles);
  const nrcs = all.filter(d => d.isNrcs);
  return {
    nearest: all.slice(0, 3),
    nearestNrcs: nrcs.slice(0, 2),
    within5MiCount: all.filter(d => d.miles <= 5).length
  };
}

async function queryWaterQuality(base, entriesById, lon, lat) {
  const entry = entriesById.get('bpub-resaca-water-quality');
  const url = resolveUrl(base, entriesById, 'bpub-resaca-water-quality', LAYER_PATHS.saraWaterQuality, false);
  const rows = await readParquetColumns(
    url,
    ['Site_Name', 'Location', 'Year', 'Turbidity', 'pH', 'DO', 'bbox'],
    { byteLength: entry?.bytes }
  );
  const bySite = new Map();
  for (const r of rows) {
    const pt = bboxCenter4326(r);
    if (!pt) continue;
    const name = String(r.Site_Name || r.Location || '').trim();
    if (!name) continue;
    const d = haversineMiles(lat, lon, pt.lat, pt.lon);
    const prev = bySite.get(name);
    if (!prev || (toNum(r.Year) || 0) > (prev._yr || 0)) {
      bySite.set(name, {
        name,
        waterbody: 'Brownsville Resaca System',
        watershed: 'Lower Rio Grande',
        live: false,
        ecoli: null,
        flowCfs: null,
        miles: roundMiles(d),
        _yr: toNum(r.Year) || 0
      });
    }
  }
  const list = [...bySite.values()].map(({ _yr, ...rest }) => rest);
  list.sort((a, b) => a.miles - b.miles);
  return list.slice(0, 3);
}

async function queryFoodAccess(base, entriesById, lon, lat) {
  const url = resolveUrl(base, entriesById, 'census-acs5-cameron-2024', LAYER_PATHS.usdaFoodAccessPm, true);
  const hits = await queryPmtilesPoint(url, lon, lat, { limit: 1, maxZoom: 14 });
  const h = hits[0];
  if (!h) return null;
  const childPov = toNum(h.B17020_calc_pctChildPovE);
  return {
    tractName: h.NAME ? String(h.NAME).trim() : '',
    category: childPov !== null && childPov >= 30 ? 'Elevated child poverty tract' : 'Cameron County Census Tract',
    lowIncome: childPov !== null && childPov >= 25,
    povertyRate: childPov,
    medianFamilyIncome: toNum(h.B19049_001E)
  };
}

export function summarizeSnapMarketRows(rows, lon, lat) {
  const markets = [];
  let snapWithin2Mi = 0;
  for (const r of rows || []) {
    const pt = bboxCenter4326(r);
    if (!pt) continue;
    const d = haversineMiles(lat, lon, pt.lat, pt.lon);
    const hasExplicitSnapFlag = r.snap_authorized !== undefined && r.snap_authorized !== null;
    const snapAuth = hasExplicitSnapFlag
      ? String(r.snap_authorized).trim().toLowerCase() === 'yes'
      : Boolean(r.Store_Name);
    if (d <= 2 && snapAuth) snapWithin2Mi++;
    const src = String(r.source_dataset || '').trim();
    const storeType = String(r.store_type ?? r.Store_Type ?? '').trim();
    const isMarket = src === 'USDA Farmers Market' || /farmers?\s*market/i.test(storeType);
    if (d <= 8) {
      markets.push({
        name: humanCase(r.name ?? r.Store_Name ?? ''),
        type: storeType || src || 'SNAP Retailer',
        address: humanCase(r.address ?? r.Store_Street_Address ?? ''),
        isMarket,
        miles: roundMiles(d),
        _d: d
      });
    }
  }
  markets.sort((a, b) => a._d - b._d);
  const strip = ({ _d, ...rest }) => rest;
  const farmersMarkets = markets.filter(m => m.isMarket).slice(0, 3).map(strip);
  return {
    snapWithin2Mi,
    farmersMarkets,
    nearestRetailers: markets.slice(0, 3).map(strip)
  };
}

async function querySnapMarkets(base, entriesById, lon, lat) {
  const entry = entriesById.get('usda-snap-cameron-retailers');
  const url = resolveUrl(base, entriesById, 'usda-snap-cameron-retailers', LAYER_PATHS.usdaSnapMarkets, false);
  const rows = await readParquetColumns(
    url,
    ['Store_Name', 'Store_Type', 'Store_Street_Address', 'Latitude', 'Longitude', 'bbox'],
    { byteLength: entry?.bytes }
  );
  return summarizeSnapMarketRows(rows, lon, lat);
}

export function formatAgencyName(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^CAMERON CO(?:UNTY)? SO$/i.test(s)) {
    return "Cameron County Sheriff's Office (CCSO)";
  }
  return humanCase(s)
    .replace(/\bPd\b/g, 'PD')
    .replace(/\bSo\b/g, 'SO')
    .replace(/\bCcso\b/g, 'CCSO')
    .replace(/\bTcole\b/g, 'TCOLE');
}

export function normalizeMunicipalCrime(h) {
  if (!h || (!h.municipality && !h.agency_name)) return null;
  const municipality = String(h.municipality || '').trim();
  const jurisdictionType = String(h.jurisdiction_type || '').trim();
  const isUnincorporated = /unincorporated/i.test(jurisdictionType) || /unincorporated/i.test(municipality);
  const isSanAntonio = /^brownsville$/i.test(municipality);
  const agencyName = String(h.agency_name || '').trim();

  const offenseCats = new Map();
  const catPairs = [
    ['Larceny / Theft', toNum(h.larceny)],
    ['Burglary', toNum(h.burglary)],
    ['Auto Theft', toNum(h.auto_theft)],
    ['Aggravated Assault', toNum(h.aggravated_assault)],
    ['Robbery', toNum(h.robbery)],
    ['Sexual Assault / Rape', toNum(h.rape)],
    ['Arson', toNum(h.arson)],
    ['Homicide', toNum(h.murder)],
    ['Human Trafficking', toNum(h.human_trafficking)]
  ];
  for (const [label, n] of catPairs) {
    if (n !== null && n > 0) {
      offenseCats.set(label, n);
    }
  }
  const { items, other } = topCounts(offenseCats, 4);

  return {
    municipality,
    jurisdictionType,
    isUnincorporated,
    isSanAntonio,
    ori: String(h.ori || '').trim(),
    agencyName,
    agencyLabel: formatAgencyName(agencyName),
    county: String(h.county || '').trim(),
    year: toNum(h.year) || 2025,
    population: toNum(h.population),
    offenses: toNum(h.offenses),
    ratePer100k: toNum(h.rate_per_100k),
    clearances: toNum(h.clearances),
    clearancePct: toNum(h.clearance_pct),
    arrests: toNum(h.arrests),
    monthsReported: toNum(h.months_reported),
    violentOffenses: toNum(h.violent_offenses),
    propertyOffenses: toNum(h.property_offenses),
    familyViolence: toNum(h.family_violence),
    tcoleStops: toNum(h.tcole_2025_stops),
    reportingStatus: String(h.reporting_status || '').trim(),
    offenseItems: items,
    offenseOther: other
  };
}

export function normalizeBcsoPatrolDistrict(h) {
  if (!h || (!h.Name && !h.Section_ && !h.COMM_PCT)) return null;
  if (h.COMM_PCT && !h.Name && !h.Section_) {
    const pct = String(h.COMM_PCT).trim();
    return {
      district: pct,
      nickName: String(h.COMM_NAME || '').trim(),
      code: String(h.VoterCode || '').trim(),
      section: 'CAMERON COUNTY',
      battalion: '',
      patrolRole: 'Cameron County Commissioner Precinct',
      isPrimary: true
    };
  }
  const patrolRole = String(h.patrol_role || '').trim();
  const section = String(h.Section_ || '').trim();
  const isPrimary = /primary/i.test(patrolRole) || (section !== '' && !/brownsville/i.test(section));
  return {
    district: String(h.Name || '').trim(),
    nickName: String(h.Nick_Name || '').replace(/_/g, ' ').trim(),
    code: String(h.Code || '').trim(),
    section,
    battalion: String(h.Battalion || h.section_battalion || '').trim(),
    patrolRole,
    isPrimary
  };
}

export async function queryMunicipalCrime(base, entriesById, lon, lat, queryPoint = queryPmtilesPoint) {
  const url = resolveUrl(base, entriesById, 'cameron-municipal-crime-rates-2025', LAYER_PATHS.muniCrimePm, true);
  const hits = await queryPoint(url, lon, lat, { limit: 1, maxZoom: 14 });
  return normalizeMunicipalCrime(hits?.[0] || null);
}

export async function queryBcsoPatrolDistrict(base, entriesById, lon, lat, queryPoint = queryPmtilesPoint) {
  const url = resolveUrl(base, entriesById, 'cameron-commissioner-precincts', LAYER_PATHS.bcsoPatrolPm, true);
  const hits = await queryPoint(url, lon, lat, { limit: 1, maxZoom: 10 });
  return normalizeBcsoPatrolDistrict(hits?.[0] || null);
}

async function querySapdOffensesZip(base, entriesById, municipality) {
  const entry = entriesById.get('fbi-nibrs-cameron-incidents');
  const url = resolveUrl(base, entriesById, 'fbi-nibrs-cameron-incidents', LAYER_PATHS.sapdOffenses, false);
  const rows = await readParquetColumns(
    url,
    ['municipality', 'offense_name', 'crime_against', 'year'],
    { byteLength: entry?.bytes }
  );
  const targetMuni = String(municipality || '').trim().toLowerCase();
  const counts = new Map();
  const against = new Map();
  let total = 0;
  let minYear = 9999;
  let maxYear = 0;
  for (const r of rows) {
    if (targetMuni && String(r.municipality || '').trim().toLowerCase() !== targetMuni) continue;
    total++;
    const code = callTypePlain(r.offense_name || 'Other');
    counts.set(code, (counts.get(code) || 0) + 1);
    const ag = humanCase(r.crime_against || '');
    if (ag) against.set(ag, (against.get(ag) || 0) + 1);
    const yr = toNum(r.year);
    if (yr && yr >= 2000 && yr <= 2100) {
      if (yr < minYear) minYear = yr;
      if (yr > maxYear) maxYear = yr;
    }
  }
  if (!total) return null;
  const { items, other } = topCounts(counts, 5);
  const scope = targetMuni ? humanCase(targetMuni) : 'Cameron County';
  const windowLabel = minYear <= maxYear ? `${minYear}–${maxYear} · ${scope}` : scope;
  return {
    zip: scope,
    total,
    windowLabel,
    items,
    other,
    byAgainst: Object.fromEntries(against)
  };
}

async function queryBcsoIncidents(base, entriesById, zip) {
  const entry = entriesById.get('tcole-cameron-traffic-stops');
  const url = resolveUrl(base, entriesById, 'tcole-cameron-traffic-stops', LAYER_PATHS.bcso30d, false);
  const rows = await readParquetColumns(
    url,
    ['year', 'agency_name', 'zip_code', 'total_stops', 'result_citation', 'result_arrest'],
    { byteLength: entry?.bytes }
  );
  const cleanZip = String(zip || '').trim().slice(0, 5);
  let maxYr = 0;
  for (const r of rows) {
    const yr = toNum(r.year) || 0;
    if (yr > maxYr) maxYr = yr;
  }
  const latest = rows.filter(r => (toNum(r.year) || 0) === maxYr);
  const matched = cleanZip
    ? latest.filter(r => String(r.zip_code || '').trim().slice(0, 5) === cleanZip)
    : [];
  const pool = matched.length > 0 ? matched : latest;
  const counts = new Map();
  let totalStops = 0;
  for (const r of pool) {
    const n = toNum(r.total_stops) || 0;
    totalStops += n;
    const label = formatAgencyName(r.agency_name || 'Law Enforcement');
    counts.set(label, (counts.get(label) || 0) + n);
  }
  const { items, other } = topCounts(counts, 5);
  return {
    total1Mi: totalStops,
    totalQuarterMi: 0,
    windowLabel: `${maxYr || 2025} TCOLE traffic stops`,
    division: matched.length > 0 ? `ZIP ${cleanZip}` : 'Cameron County',
    items,
    other
  };
}

async function querySevereCrashes(base, entriesById, lon, lat) {
  const entry = entriesById.get('rgvmpo-collisions-severity');
  const url = resolveUrl(base, entriesById, 'rgvmpo-collisions-severity', LAYER_PATHS.aampoCrashes, false);
  const dLat = 0.55 / 69.172;
  const dLon = dLat / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const rows = await readParquetColumns(
    url,
    [
      'Crash_Year', 'Crash_Seve', 'Crash_Deat', 'Street_Nam', 'Highway_Sy', 'Highway_Nu',
      'Pedestrian', 'Bicycle_Co', 'Latitude', 'Longitude', 'bbox'
    ],
    {
      byteLength: entry?.bytes,
      rgFilter: rg => rgMatchesBbox(rg, lon - dLon, lon + dLon, lat - dLat, lat + dLat)
    }
  );
  let totalHalfMi = 0;
  let totalQuarterMi = 0;
  let fatal = 0;
  let serious = 0;
  let pedOrBike = 0;
  const roadCounts = new Map();
  let minYr = 9999;
  let maxYr = 0;
  for (const r of rows) {
    const pt = bboxCenter4326(r);
    if (!pt) continue;
    const d = haversineMiles(lat, lon, pt.lat, pt.lon);
    if (d <= 0.5) {
      totalHalfMi++;
      if (d <= 0.25) totalQuarterMi++;
      const sev = String(r.Crash_Seve || '').toUpperCase();
      const deaths = toNum(r.Crash_Deat) || 0;
      if (deaths > 0 || sev.startsWith('K')) fatal += Math.max(1, deaths);
      else if (sev.startsWith('A')) serious += 1;
      if (String(r.Pedestrian || '').toUpperCase() === 'Y' || String(r.Bicycle_Co || '').toUpperCase() === 'Y') {
        pedOrBike += 1;
      }
      const yr = toNum(r.Crash_Year);
      if (yr) {
        if (yr < minYr) minYr = yr;
        if (yr > maxYr) maxYr = yr;
      }
      const rawRoad = r.Highway_Sy && r.Highway_Nu
        ? `${String(r.Highway_Sy).trim()}${String(r.Highway_Nu).trim()}`
        : String(r.Street_Nam || '').trim();
      if (rawRoad && !/^not reported$/i.test(rawRoad)) {
        const cleanRoad = formatHighwayRoad(rawRoad);
        roadCounts.set(cleanRoad, (roadCounts.get(cleanRoad) || 0) + 1);
      }
    }
  }
  const { items, other } = topCounts(roadCounts, 4);
  return {
    totalHalfMi,
    totalQuarterMi,
    fatal,
    serious,
    pedOrBike,
    windowLabel: minYr <= maxYr ? `${minYr}–${maxYr} · ½ mi` : '2014–2023 · ½ mi',
    topRoads: items,
    otherRoads: other
  };
}

async function queryEsdFire(base, entriesById, lon, lat) {
  const entry = entriesById.get('cameron-fire-ems-stations');
  const url = resolveUrl(base, entriesById, 'cameron-fire-ems-stations', LAYER_PATHS.esdFire, false);
  const rows = await readParquetColumns(
    url,
    ['name', 'facility_type', 'address', 'latitude', 'longitude', 'bbox'],
    { byteLength: entry?.bytes }
  );
  let best = null;
  let bestMiles = Number.POSITIVE_INFINITY;
  for (const r of rows) {
    const name = String(r.name || '').trim();
    if (!name || /fire\s*marshal/i.test(name)) continue;
    const pt = bboxCenter4326(r);
    if (!pt) continue;
    const miles = haversineMiles(lat, lon, pt.lat, pt.lon);
    if (miles < bestMiles) {
      bestMiles = miles;
      best = {
        name,
        agency: String(r.facility_type || 'Fire / EMS').trim(),
        address: String(r.address || '').trim(),
        miles: roundMiles(miles)
      };
    }
  }
  return best && bestMiles <= 15 ? best : null;
}

async function queryHaltSensors(base, entriesById, lon, lat) {
  const entry = entriesById.get('usace-nld-levees');
  const url = resolveUrl(base, entriesById, 'usace-nld-levees', LAYER_PATHS.haltSensors, false);
  const rows = await readParquetColumns(
    url,
    ['system_name', 'fema_accreditation_rating', 'levee_miles', 'bbox'],
    { byteLength: entry?.bytes }
  );
  const list = [];
  for (const r of rows) {
    const d = bboxDistanceMiles4326(r.bbox, lon, lat);
    if (d <= 20) {
      list.push({
        name: String(r.system_name || 'Rio Grande Levee System').trim(),
        status: /accredited/i.test(String(r.fema_accreditation_rating || '')) ? 1 : 0,
        lastUpdated: String(r.fema_accreditation_rating || '').trim(),
        miles: roundMiles(d)
      });
    }
  }
  list.sort((a, b) => a.miles - b.miles);
  return list.slice(0, 3);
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
 */
export async function enrichReportData(templateId, {
  location,
  briefing = null,
  catalogBaseUrl = DEFAULT_CATALOG_BASE,
  entries = [],
  timeoutMs = 4000
} = {}) {
  const template = getReportTemplate(templateId);
  const lon = Number(location?.lon);
  const lat = Number(location?.lat);
  if (template.id === 'overview' || !Number.isFinite(lon) || !Number.isFinite(lat)) {
    return { templateId: template.id, extras: {}, errors: {} };
  }

  const base = cleanBase(catalogBaseUrl);
  const entriesById = new Map((entries || []).filter(e => e?.id).map(e => [e.id, e]));
  const zip = briefing?.zip || '';
  const municipality = briefing?.municipality || '';

  let taskMap = {};
  if (template.id === 'real-estate') {
    taskMap = {
      parcel: () => queryParcel(base, entriesById, lon, lat),
      hudFmr: () => queryHudFmr(base, entriesById, lon, lat, zip),
      broadband: () => queryFccBroadband(base, entriesById, lon, lat),
      teaSchools: () => queryTeaSchools(base, entriesById, lon, lat)
    };
  }
  else if (template.id === 'land-survey') {
    taskMap = {
      soilFull: () => querySoilFull(base, entriesById, lon, lat),
      lomr: () => querySaraLomr(base, entriesById, lon, lat),
      eaaWells: () => queryEaaWells(base, entriesById, lon, lat),
      geology: () => queryGeologyKarst(base, entriesById, lon, lat),
      habitat: () => queryCriticalHabitat(base, entriesById, lon, lat),
      wetlands: () => queryWetlands(base, entriesById, lon, lat),
      watersheds: () => queryWatersheds(base, entriesById, lon, lat),
      dams: () => queryUsaceDams(base, entriesById, lon, lat)
    };
  }
  else if (template.id === 'agriculture') {
    taskMap = {
      soilFull: () => querySoilFull(base, entriesById, lon, lat),
      eaaWells: () => queryEaaWells(base, entriesById, lon, lat),
      watersheds: () => queryWatersheds(base, entriesById, lon, lat),
      waterQuality: () => queryWaterQuality(base, entriesById, lon, lat),
      dams: () => queryUsaceDams(base, entriesById, lon, lat),
      foodAccess: () => queryFoodAccess(base, entriesById, lon, lat),
      snapMarkets: () => querySnapMarkets(base, entriesById, lon, lat)
    };
  }
  else if (template.id === 'crime-safety') {
    taskMap = {
      municipalCrime: () => queryMunicipalCrime(base, entriesById, lon, lat),
      bcsoPatrol: () => queryBcsoPatrolDistrict(base, entriesById, lon, lat),
      sapdOffenses: () => querySapdOffensesZip(base, entriesById, municipality),
      bcso30d: () => queryBcsoIncidents(base, entriesById, zip),
      severeCrashes: () => querySevereCrashes(base, entriesById, lon, lat),
      esdFire: () => queryEsdFire(base, entriesById, lon, lat),
      haltSensors: () => queryHaltSensors(base, entriesById, lon, lat)
    };
  }

  const { result, errors } = await runTasks(taskMap, timeoutMs);
  return {
    templateId: template.id,
    extras: result,
    errors
  };
}
