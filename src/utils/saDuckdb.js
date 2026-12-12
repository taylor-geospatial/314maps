// Fast in-browser civic lookup engine for live "Around this address" briefings
// against Source Cooperative PMTiles & GeoParquet files (hyparquet Range GETs, zero backend).

import {
  buildBytesByKey,
  queryParquetBBox,
  querySharedNeighborhoodParquet,
  readParquetTable,
  readViaStopsTable
} from './saNeighborhood3d';
import { floodPlain } from './saPlainLanguage';
import { queryPmtilesPoint } from './saPmtilesLookup';
import { projectPoint } from './saProjections';

const DEFAULT_BASE = 'https://data.source.coop/isaaccorley/956maps';

let dbPromise = null;

// Joinable tabular datasets keyed by resolved civic area.
const ZIP_TABULAR_IDS = new Set([
  'hud-safmr-cameron-2026',
  'census-tiger-cameron-zctas',
  'tx-comptroller-cameron-sales-tax',
  'tx-comptroller-cameron-mixed-beverage',
  'tx-cameron-tabc-alcohol-licenses'
]);

const DISTRICT_TABULAR_IDS = new Set([
  'cameron-commissioner-precincts',
  'cameron-elections-2024-precincts',
  'cameron-voting-precincts-2026',
  'cameron-jp-constable-precincts'
]);

const TRACT_TABULAR_IDS = new Set([
  'epa-ejscreen-v232',
  'epa-ejscreen-cameron-2023',
  'cdc-places-cameron-2025',
  'census-acs5-cameron-2024',
  'census-tiger-cameron-tracts',
  'cejst-justice40-cameron',
  'hud-chas-cameron',
  'hud-hcv-tracts-cameron'
]);

// Core civic spatial layers always prioritized when inspecting a Cameron County address.
const CORE_LOCATION_IDS = new Set([
  'cameron-cad-parcels-2026',
  'cameron-address-points',
  'usa-structures-buildings',
  'cob-building-footprints',
  'fema-nfhl-flood-zones',
  'cob-ebfe-flood-risk',
  'noaa-slosh-storm-surge',
  'noaa-slr-inundation',
  'txdot-cameron-evacuation-routes',
  'cob-zoning-districts',
  'harlingen-zoning',
  'spi-zoning',
  'la-feria-zoning',
  'cameron-cities-2026',
  'census-starbase-boundary-2026',
  'cameron-commissioner-precincts',
  'census-tiger-cameron-zctas',
  'cameron-elections-2024-precincts',
  'tea-cameron-school-districts-2026',
  'tea-cameron-schools',
  'tea-cameron-accountability-2025',
  'tx-oag-colonias-2020',
  'census-acs5-cameron-2024',
  'epa-ejscreen-v232',
  'cdc-places-cameron-2025',
  'usda-ssurgo-soils',
  'usda-cropland-2024',
  'usgs-cameron-lidar-dem',
  'naip-cameron-2024',
  'naip-starbase-boca-chica-2024',
  'cob-resacas',
  'nhdplus-waterbodies',
  'usfws-nwi-wetlands',
  'usfws-critical-habitat',
  'usfws-wildlife-refuges',
  'usace-nld-levees',
  'usgs-wbd-watersheds',
  'cob-parks-boundaries',
  'harlingen-parks',
  'rgvmpo-collisions-severity',
  'cameron-municipal-crime-rates-2025',
  'cameron-fire-ems-stations',
  'cameron-hospitals',
  'cameron-police-stations',
  'fcc-bdc-cameron-h3',
  'cob-building-permits',
  'cameron-streets-911'
]);

// Countywide comparison or historical-only tables de-emphasized in location mode.
const CITYWIDE_ONLY_IDS = new Set([
  'bts-cameron-border-crossings'
]);

const inspectionsZipCountCache = new Map();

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

async function getInspectionsByZipMap(url, byteLength, signal) {
  if (inspectionsZipCountCache.has(url)) {
    return inspectionsZipCountCache.get(url);
  }
  const req = readParquetTable(url, byteLength, ['zip_code'], { signal })
    .then(rows => {
      const counts = new Map();
      for (const r of rows) {
        const z = sanitizeZip(r?.zip_code);
        if (z) {
          counts.set(z, (counts.get(z) || 0) + 1);
        }
      }
      return counts;
    })
    .catch(err => {
      inspectionsZipCountCache.delete(url);
      throw err;
    });
  inspectionsZipCountCache.set(url, req);
  return req;
}

export function pickField(row, candidates) {
  if (!row || typeof row !== 'object') {
    return null;
  }
  const entries = Object.entries(row);
  for (const name of candidates) {
    const wanted = name.toLowerCase();
    for (const [k, v] of entries) {
      if (k.toLowerCase() === wanted && v !== null && v !== undefined && String(v).trim() !== '') {
        return v;
      }
    }
  }
  return null;
}

function resolveOptionalLayer(layerById, base, id, defaultRelPath, defaultCrs = 'EPSG:4326') {
  const entry = layerById.get(id);
  if (!entry && layerById.size > 0) {
    return null;
  }
  return {
    entry: entry || null,
    url: entry?.dataUrl || `${base}/${defaultRelPath}`,
    crs: entry?.crs || defaultCrs
  };
}

function resolvePmtilesUrl(layerById, base, id, defaultRelPath, optional = false) {
  const entry = layerById.get(id);
  if (optional && !entry && layerById.size > 0) {
    return null;
  }
  if (entry?.pmtilesUrl) {
    return entry.pmtilesUrl;
  }
  if (entry?.dataUrl && /\.parquet(\?.*)?$/i.test(entry.dataUrl)) {
    return entry.dataUrl.replace(/\.parquet(\?.*)?$/i, '.pmtiles$1');
  }
  return `${base}/${defaultRelPath}`;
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

function pickLowestSlrRow(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return null;
  }
  let best = rows[0];
  let bestFt = Number(pickField(best, ['slr_ft']) ?? Infinity);
  for (const r of rows) {
    const ft = Number(pickField(r, ['slr_ft']) ?? Infinity);
    if (Number.isFinite(ft) && ft < bestFt) {
      best = r;
      bestFt = ft;
    }
  }
  return best;
}

async function queryMunicipalZoning(layerById, base, lon, lat, signal) {
  const candidates = [
    {
      id: 'cob-zoning-districts',
      city: 'Brownsville',
      path: 'parcels-and-property/cob-zoning-districts/cob-zoning-districts.pmtiles',
      codeCols: ['Z_Cat', 'ZoningFNI', 'ZONING', 'ZONE'],
      descCols: ['COMMENTS', 'DESCRIPTION', 'ZONE_DESC']
    },
    {
      id: 'harlingen-zoning',
      city: 'Harlingen',
      path: 'parcels-and-property/harlingen-zoning/harlingen-zoning.pmtiles',
      codeCols: ['Zone', 'ZONING', 'ZONE_CODE'],
      descCols: ['SUP', 'Rezone', 'DESCRIPTION']
    },
    {
      id: 'spi-zoning',
      city: 'South Padre Island',
      path: 'parcels-and-property/spi-zoning/spi-zoning.pmtiles',
      codeCols: ['Layer', 'ZONING', 'ZONE'],
      descCols: ['ZoneDist', 'DESCRIPTION']
    },
    {
      id: 'la-feria-zoning',
      city: 'La Feria',
      path: 'parcels-and-property/la-feria-zoning/la-feria-zoning.pmtiles',
      codeCols: ['ZONE', 'DISTRICT'],
      descCols: ['DISTRICT', 'DESCRIPTION']
    }
  ];
  for (const cand of candidates) {
    const pmUrl = resolvePmtilesUrl(layerById, base, cand.id, cand.path, true);
    if (!pmUrl) continue;
    const rows = await queryPmtilesPoint(pmUrl, lon, lat, { limit: 1, signal }).catch(() => []);
    const row = rows[0];
    if (!row) continue;
    const code = pickField(row, cand.codeCols);
    const desc = pickField(row, cand.descCols);
    if (cand.id === 'la-feria-zoning' && (!code || /^no\s*zone$/i.test(String(code)))) {
      continue;
    }
    if (code || desc) {
      return {
        base: String(code || desc),
        baseDescription: desc && String(desc) !== String(code) ? String(desc) : '',
        specDistrict: '',
        specDistrictDescription: '',
        zoning: String(code || desc),
        caseNo: String(pickField(row, ['ORDINANCE_', 'SUP']) || ''),
        municipality: String(pickField(row, ['MUNICIPALITY', 'CITY']) || cand.city)
      };
    }
  }
  return null;
}

function sanitizeZip(zip) {
  const match = String(zip || '').match(/\d{5}/);
  return match ? match[0] : null;
}

export async function lookupLocation(
  point,
  { catalogBaseUrl = DEFAULT_BASE, entries = [], onStage = null, signal = null } = {}
) {
  const base = catalogBaseUrl.replace(/\/+$/, '');
  const coords = projectPoint(point.lon, point.lat);
  const { lon, lat } = coords;
  const layerById = new Map(
    (Array.isArray(entries) ? entries : [])
      .filter(e => e?.id)
      .map(e => [e.id, e])
  );

  // Presence-checked Cameron County PMTiles polygon layers (queried only once present in index.json).
  const placesPm = resolvePmtilesUrl(layerById, base, 'cameron-cities-2026', 'civic-and-boundaries/cameron-cities-2026/cameron-cities-2026.pmtiles', true);
  const starbasePm = resolvePmtilesUrl(layerById, base, 'census-starbase-boundary-2026', 'starbase-and-energy/census-starbase-boundary-2026/census-starbase-boundary-2026.pmtiles', true);
  const precinctPm = resolvePmtilesUrl(layerById, base, 'cameron-commissioner-precincts', 'civic-and-boundaries/cameron-commissioner-precincts/cameron-commissioner-precincts.pmtiles', true);
  const schoolPm = resolvePmtilesUrl(layerById, base, 'tea-cameron-school-districts-2026', 'civic-and-boundaries/tea-cameron-school-districts-2026/tea-cameron-school-districts-2026.pmtiles', true);
  const zipPm = resolvePmtilesUrl(layerById, base, 'census-tiger-cameron-zctas', 'civic-and-boundaries/census-tiger-cameron-zctas/census-tiger-cameron-zctas.pmtiles', true);
  const coloniasPm = resolvePmtilesUrl(layerById, base, 'tx-oag-colonias-2020', 'economy-and-housing/tx-oag-colonias-2020/tx-oag-colonias-2020.pmtiles', true);
  const tractPm = resolvePmtilesUrl(layerById, base, 'census-acs5-cameron-2024', 'economy-and-housing/census-acs5-cameron-2024/census-acs5-cameron-2024.pmtiles', true);
  const femaFloodPm = resolvePmtilesUrl(layerById, base, 'fema-nfhl-flood-zones', 'environment-and-water/fema-nfhl-flood-zones/fema-nfhl-flood-zones.pmtiles', true);
  const slrPm = resolvePmtilesUrl(layerById, base, 'noaa-slr-inundation', 'environment-and-water/noaa-slr-inundation/noaa-slr-inundation.pmtiles', true);
  const soilsPm = resolvePmtilesUrl(layerById, base, 'usda-ssurgo-soils', 'environment-and-water/usda-ssurgo-soils/usda-ssurgo-soils.pmtiles', true);
  const electionPm = resolvePmtilesUrl(layerById, base, 'cameron-elections-2024-precincts', 'civic-and-boundaries/cameron-elections-2024-precincts/cameron-elections-2024-precincts.pmtiles', true);
  const healthPm = resolvePmtilesUrl(layerById, base, 'cdc-places-cameron-2025', 'economy-and-housing/cdc-places-cameron-2025/cdc-places-cameron-2025.pmtiles', true);

  const fireLayer = resolveOptionalLayer(layerById, base, 'cameron-fire-ems-stations', 'safety-and-emergency/cameron-fire-ems-stations/cameron-fire-ems-stations.parquet', 'EPSG:4326');
  const hospitalLayer = resolveOptionalLayer(layerById, base, 'cameron-hospitals', 'safety-and-emergency/cameron-hospitals/cameron-hospitals.parquet', 'EPSG:4326');
  const crashLayer = resolveOptionalLayer(layerById, base, 'rgvmpo-collisions-severity', 'safety-and-emergency/rgvmpo-collisions-severity/rgvmpo-collisions-severity.parquet', 'EPSG:4326');
  const acsLayer = resolveOptionalLayer(layerById, base, 'census-acs5-cameron-2024', 'economy-and-housing/census-acs5-cameron-2024/census-acs5-cameron-2024.parquet', 'EPSG:4326');
  const bytesByKey = buildBytesByKey(entries);

  const briefing = {
    coords,
    stage: 0,
    coverage: 'county',
    municipality: null,
    councilDistrict: null,
    commissionerPrecinct: null,
    neighborhoods: [],
    colonia: null,
    schoolDistrict: null,
    zip: sanitizeZip(point.postal),
    zipPop: null,
    historicDistrict: null,
    equityTract: null,
    healthTract: null,
    election2024: null,
    sapdDistrict: null,
    safdArea: null,
    nearestFireStation: null,
    nearestHospital: null,
    nearestLibrary: null,
    zoning: null,
    floodZone: null,
    stormSurge: null,
    aquiferZone: null,
    soilType: null,
    nearestBusStop: null,
    recentPoliceCalls: null,
    nearby311: null,
    nearbyPermits: null,
    nearbyCrashes: null,
    businessesInZip: null,
    fireInspectionsInZip: null,
    topOffensesInZip: null
  };

  const isAborted = () => Boolean(signal?.aborted);
  const emit = stage => {
    briefing.stage = stage;
    if (!isAborted() && typeof onStage === 'function') {
      onStage({ ...briefing });
    }
  };

  const zoningPromise = queryMunicipalZoning(layerById, base, lon, lat, signal).catch(() => null);

  // Stage 1: All Cameron County civic + coastal risk polygon layers in parallel via PMTiles.
  const stage1Queries = [
    precinctPm ? queryPmtilesPoint(precinctPm, lon, lat, { limit: 1, signal }) : Promise.resolve([]),
    placesPm ? queryPmtilesPoint(placesPm, lon, lat, { limit: 1, signal }) : Promise.resolve([]),
    schoolPm ? queryPmtilesPoint(schoolPm, lon, lat, { limit: 1, signal }) : Promise.resolve([]),
    zipPm ? queryPmtilesPoint(zipPm, lon, lat, { limit: 1, signal }) : Promise.resolve([]),
    coloniasPm ? queryPmtilesPoint(coloniasPm, lon, lat, { limit: 2, signal }) : Promise.resolve([]),
    tractPm ? queryPmtilesPoint(tractPm, lon, lat, { limit: 1, signal }) : Promise.resolve([]),
    femaFloodPm ? queryPmtilesPoint(femaFloodPm, lon, lat, { limit: 4, signal }) : Promise.resolve([]),
    slrPm ? queryPmtilesPoint(slrPm, lon, lat, { limit: 4, signal }) : Promise.resolve([]),
    soilsPm ? queryPmtilesPoint(soilsPm, lon, lat, { limit: 1, signal }) : Promise.resolve([]),
    starbasePm ? queryPmtilesPoint(starbasePm, lon, lat, { limit: 1, signal }) : Promise.resolve([]),
    electionPm ? queryPmtilesPoint(electionPm, lon, lat, { limit: 1, signal }) : Promise.resolve([]),
    healthPm ? queryPmtilesPoint(healthPm, lon, lat, { limit: 1, signal }) : Promise.resolve([])
  ];

  const [s1, resolvedZoning] = await Promise.all([
    Promise.allSettled(stage1Queries),
    zoningPromise
  ]);
  if (isAborted()) {
    return briefing;
  }

  const pick = idx => (s1[idx]?.status === 'fulfilled' ? s1[idx].value : []);
  const pctRow = pick(0)[0];
  if (pctRow) {
    const rawPct = pickField(pctRow, ['COMM_PCT', 'PRECINCT', 'PCT', 'DISTRICT', 'TITLE']);
    const pctNum = rawPct !== null
      ? String(rawPct).replace(/^precinct\s+/i, '').replace(/^commissioner,?\s*pct\.?\s*/i, '').trim()
      : null;
    const pctName = pickField(pctRow, ['COMM_NAME', 'COMMISSIONER', 'NAME', 'REP']);
    if (pctNum) {
      briefing.commissionerPrecinct = { number: pctNum, name: String(pctName || '') };
      briefing.councilDistrict = { number: pctNum, name: String(pctName || '') };
    }
  }
  const placeRow = pick(1)[0] || pick(9)[0];
  if (placeRow) {
    const cityName = pickField(placeRow, ['CITY', 'BASENAME', 'NAME', 'NAMELSAD', 'MUNICIPALITY', 'PLACE_NAME']);
    if (cityName) {
      briefing.municipality = String(cityName);
      briefing.coverage = /brownsville/i.test(String(cityName)) ? 'brownsville' : 'municipal';
    }
  }
  const schoolRow = pick(2)[0];
  if (schoolRow) {
    const sdName = pickField(schoolRow, ['NAME20', 'NAME', 'NAME2', 'SDNAME', 'DISTRICT']);
    if (sdName) {
      briefing.schoolDistrict = {
        name: String(sdName),
        code: String(pickField(schoolRow, ['DISTRICT', 'DISTRICT_C', 'GEOID20', 'SDLEA']) || '')
      };
    }
  }
  const zipRow = pick(3)[0];
  if (zipRow) {
    const rawZip = pickField(zipRow, ['ZCTA5', 'GEOID', 'ZCTA5CE20', 'ZIP_CODE', 'ZIP']);
    if (rawZip) {
      briefing.zip = sanitizeZip(rawZip) || briefing.zip;
    }
    const rawPop = pickField(zipRow, ['POP100', 'TotPop2020', 'POPULATION', 'POP2020', 'POP']);
    if (rawPop !== null && Number.isFinite(Number(rawPop))) {
      briefing.zipPop = Number(rawPop);
    }
  }
  const coloniaRow = pick(4)[0];
  if (coloniaRow) {
    const colName = pickField(coloniaRow, ['COMM_NM', 'COLONIA_NM', 'NAME', 'ALTERNATEN']);
    if (colName) {
      briefing.colonia = {
        name: String(colName),
        classification: String(pickField(coloniaRow, ['COLOR_CLAS', 'INFRASTRUC', 'CLASS', 'STATUS']) || '')
      };
      briefing.neighborhoods = [{ name: String(colName), type: 'Colonia' }];
    }
  }
  const tractRow = pick(5)[0];
  if (tractRow) {
    briefing.equityTract = {
      geoid: String(pickField(tractRow, ['GEOID', 'GEOID20']) || ''),
      name: String(pickField(tractRow, ['NAME', 'NAMELSAD', 'TRACTCE']) || ''),
      equityScore: pickField(tractRow, ['B17020_calc_pctChildPovE', 'OVERALL_EQUITY_SCORE']),
      medianIncome: pickField(tractRow, ['B19049_001E', 'MED_HSHLD_INCOME', 'B19013_001E', 'MEDIAN_INCOME']),
      medianHomeValue: pickField(tractRow, ['B25077_001E']),
      population: pickField(tractRow, ['B01001_001E', 'total_population', 'POPULATION'])
    };
  }
  const floodRow = pickWorstFloodRow(pick(6));
  if (floodRow) {
    const zone = pickField(floodRow, ['FLD_ZONE', 'ZONE', 'FLOOD_ZONE']);
    if (zone) {
      const subtype = String(pickField(floodRow, ['ZONE_SUBTY', 'SUBTYPE', 'DESCRIPTION']) || '');
      const sfha = String(pickField(floodRow, ['SFHA_TF', 'SFHA']) || '').toUpperCase();
      const bfeRaw = pickField(floodRow, ['STATIC_BFE', 'BFE']);
      const bfeNum = bfeRaw !== null ? Number(bfeRaw) : null;
      briefing.floodZone = {
        zone: String(zone),
        subtype,
        highRisk: sfha === 'T' || /^(A|AE|AH|AO|AR|V|VE)\b/i.test(String(zone)),
        bfe: Number.isFinite(bfeNum) && bfeNum > -9000 ? bfeNum : null
      };
    }
  }
  const slrRow = pickLowestSlrRow(pick(7));
  if (slrRow) {
    const label = pickField(slrRow, ['scenario_label', 'SURGE_CAT', 'CATEGORY', 'NAME']);
    const ft = pickField(slrRow, ['slr_ft']);
    const cat = label ? String(label) : (ft !== null ? `+${ft} ft above MHHW` : null);
    if (cat) {
      briefing.stormSurge = {
        category: cat,
        name: cat,
        slrFt: ft !== null ? Number(ft) : null,
        detail: String(pickField(slrRow, ['datum_station', 'method', 'DESCRIPTION']) || '')
      };
    }
  }
  const soilRow = pick(8)[0];
  if (soilRow) {
    const name = pickField(soilRow, ['muname', 'MAP_UNIT_NAME', 'SOIL_NAME', 'NAME']);
    if (name) {
      const rawLep = pickField(soilRow, ['max_lep_r', 'lep_r', 'LEP_R', 'lep']);
      const lepNum = rawLep !== null ? Number(rawLep) : null;
      briefing.soilType = {
        name: String(name),
        symbol: String(pickField(soilRow, ['musym', 'SYMBOL']) || ''),
        drainage: String(pickField(soilRow, ['drclassdcd', 'DRAINAGE_CLASS', 'DRAINAGE']) || ''),
        hydroGroup: String(pickField(soilRow, ['hydgrpdcd', 'HYDRO_GROUP']) || ''),
        farmland: String(pickField(soilRow, ['farmlndcl', 'FARMLAND_CLASS']) || ''),
        dwellingRating: String(pickField(soilRow, ['engdwobdcd', 'ENGDWOBDCD']) || ''),
        lep: Number.isFinite(lepNum) ? lepNum : null
      };
    }
  }
  const elecRow = pick(10)[0];
  if (elecRow) {
    const pct = pickField(elecRow, ['precinct_num', 'VoterTabul']);
    const margin = Number(pickField(elecRow, ['pres_margin_r_minus_d_pct']));
    const winner = pickField(elecRow, ['pres_winner']);
    const total = Number(pickField(elecRow, ['pres_total_votes']));
    if (pct !== null) {
      briefing.election2024 = {
        precinct: String(pct),
        winner: String(winner || ''),
        marginRMinusD: Number.isFinite(margin) ? margin : null,
        totalVotes: Number.isFinite(total) ? total : null
      };
    }
  }
  const healthRow = pick(11)[0];
  if (healthRow) {
    const diabetes = Number(pickField(healthRow, ['diabetes_pct']));
    const uninsured = Number(pickField(healthRow, ['access2_pct']));
    if (Number.isFinite(diabetes) || Number.isFinite(uninsured)) {
      briefing.healthTract = {
        diabetesPct: Number.isFinite(diabetes) ? diabetes : null,
        uninsuredPct: Number.isFinite(uninsured) ? uninsured : null,
        obesityPct: Number(pickField(healthRow, ['obesity_pct'])) || null
      };
    }
  }
  if (resolvedZoning) {
    briefing.zoning = resolvedZoning;
  }

  emit(1);

  // Stage 2: Nearest emergency services, collisions within 1 mile, & ACS tract median income (hyparquet Range GETs).
  const stage2Queries = [
    fireLayer
      ? readParquetTable(fireLayer.url, fireLayer.entry?.bytes, ['name', 'address', 'bbox'], { signal, cacheFullTable: true }).then(rows => {
          let best = null;
          let bestDist = Infinity;
          for (const r of rows || []) {
            const name = pickField(r, ['name', 'NAME', 'STATION']);
            if (!name || !r?.bbox) continue;
            const d = pointDistanceMiles(r.bbox, fireLayer.crs, coords);
            if (d < bestDist) {
              bestDist = d;
              best = { name: String(name), address: String(pickField(r, ['address', 'ADDRESS']) || '') };
            }
          }
          return best ? { ...best, miles: Math.round(bestDist * 100) / 100 } : null;
        })
      : Promise.resolve(null),
    hospitalLayer
      ? readParquetTable(hospitalLayer.url, hospitalLayer.entry?.bytes, ['name', 'address', 'bbox'], { signal, cacheFullTable: true }).then(rows => {
          let best = null;
          let bestDist = Infinity;
          for (const r of rows || []) {
            const name = pickField(r, ['name', 'NAME', 'FACILITY']);
            if (!name || !r?.bbox) continue;
            const d = pointDistanceMiles(r.bbox, hospitalLayer.crs, coords);
            if (d < bestDist) {
              bestDist = d;
              best = { name: String(name), address: String(pickField(r, ['address', 'ADDRESS']) || '') };
            }
          }
          return best ? { ...best, miles: Math.round(bestDist * 100) / 100 } : null;
        })
      : Promise.resolve(null),
    crashLayer
      ? queryParquetBBox(
          crashLayer.url,
          crashLayer.entry?.bytes,
          bboxForRadius(crashLayer.crs, coords, 1.0),
          ['Crash_Seve', 'Crash_Year', 'Street_Nam', 'bbox'],
          { signal }
        ).then(res => {
          const hits = (res.rows || []).filter(r => pointDistanceMiles(r.bbox, crashLayer.crs, coords) <= 1.0);
          return { total: hits.length, radiusMiles: 1 };
        })
      : Promise.resolve(null),
    acsLayer && briefing.equityTract?.geoid && !briefing.equityTract.medianIncome
      ? readParquetTable(acsLayer.url, acsLayer.entry?.bytes, ['GEOID', 'B19049_001E', 'B01001_001E'], { signal, cacheFullTable: true }).then(rows => {
          const match = (rows || []).find(r => String(r?.GEOID || '') === briefing.equityTract.geoid);
          return match ? { medianIncome: Number(match.B19049_001E) || null, population: Number(match.B01001_001E) || null } : null;
        })
      : Promise.resolve(null)
  ];

  const s2 = await Promise.allSettled(stage2Queries);
  if (isAborted()) {
    return briefing;
  }

  const s2Patch = {};
  if (s2[0]?.status === 'fulfilled' && s2[0].value) {
    s2Patch.nearestFireStation = s2[0].value;
  }
  if (s2[1]?.status === 'fulfilled' && s2[1].value) {
    s2Patch.nearestHospital = s2[1].value;
  }
  if (s2[2]?.status === 'fulfilled' && s2[2].value) {
    s2Patch.nearbyCrashes = s2[2].value;
  }
  if (s2[3]?.status === 'fulfilled' && s2[3].value && briefing.equityTract) {
    s2Patch.equityTract = {
      ...briefing.equityTract,
      medianIncome: s2[3].value.medianIncome ?? briefing.equityTract.medianIncome,
      population: s2[3].value.population ?? briefing.equityTract.population
    };
  }
  void bytesByKey;
  void toTimestampMs;
  void getInspectionsByZipMap;
  void querySharedNeighborhoodParquet;
  void readViaStopsTable;
  Object.assign(briefing, s2Patch);

  emit(3);
  return briefing;
}

// Inline per-dataset answers shown under matching rows when a place is active,
// replacing repetitive "Covers this area" pills with concrete local facts.
const ROW_ANSWERS = {
  'cob-zoning-districts': b => (b?.zoning?.zoning && /brownsville/i.test(b.zoning.municipality || 'brownsville') ? `${b.zoning.zoning}${b.zoning.baseDescription ? ` · ${b.zoning.baseDescription}` : ''}` : null),
  'harlingen-zoning': b => (b?.zoning?.zoning && /harlingen/i.test(b.zoning.municipality || '') ? `${b.zoning.zoning}${b.zoning.baseDescription ? ` · ${b.zoning.baseDescription}` : ''}` : null),
  'spi-zoning': b => (b?.zoning?.zoning && /padre/i.test(b.zoning.municipality || '') ? `${b.zoning.zoning}${b.zoning.baseDescription ? ` · ${b.zoning.baseDescription}` : ''}` : null),
  'la-feria-zoning': b => (b?.zoning?.zoning && /feria/i.test(b.zoning.municipality || '') ? `${b.zoning.zoning}${b.zoning.baseDescription ? ` · ${b.zoning.baseDescription}` : ''}` : null),
  'cameron-cities-2026': b => (b?.municipality || 'Unincorporated Cameron County'),
  'census-starbase-boundary-2026': b => (/starbase/i.test(b?.municipality || '') ? 'Inside City of Starbase' : null),
  'cameron-commissioner-precincts': b => (b?.commissionerPrecinct ? `Precinct ${b.commissionerPrecinct.number}${b.commissionerPrecinct.name ? ` (${b.commissionerPrecinct.name})` : ''}` : null),
  'tea-cameron-school-districts-2026': b => (b?.schoolDistrict?.name || null),
  'cameron-school-districts': b => (b?.schoolDistrict?.name || null),
  'census-tiger-cameron-zctas': b => (b?.zip ? `ZIP ${b.zip}` : null),
  'tx-oag-colonias-2020': b => (b?.colonia?.name ? `Colonia: ${b.colonia.name}` : null),
  'fema-nfhl-flood-zones': b => {
    if (!b?.floodZone?.zone) {
      return null;
    }
    const info = floodPlain(b.floodZone.zone, b.floodZone.subtype, b.floodZone.highRisk ? 'T' : '');
    return `Zone ${b.floodZone.zone} · ${info.short.toLowerCase()}`;
  },
  'noaa-slr-inundation': b => (b?.stormSurge?.category ? `Coastal inundation: ${b.stormSurge.category}` : null),
  'usda-ssurgo-soils': b => (b?.soilType?.name ? b.soilType.name.split(',')[0].trim() : null),
  'census-acs5-cameron-2024': b => {
    if (!b?.equityTract?.name) {
      return null;
    }
    const inc = Number.isFinite(Number(b.equityTract.medianIncome)) && Number(b.equityTract.medianIncome) > 0
      ? ` · median income $${Math.round(Number(b.equityTract.medianIncome)).toLocaleString()}`
      : '';
    return `Tract ${b.equityTract.name.replace(/^census\s+tract\s+/i, '')}${inc}`;
  },
  'cdc-places-cameron-2025': b => (b?.healthTract?.diabetesPct ? `${b.healthTract.diabetesPct}% adult diabetes${b.healthTract.uninsuredPct ? ` · ${b.healthTract.uninsuredPct}% uninsured` : ''}` : null),
  'cameron-elections-2024-precincts': b => {
    if (!b?.election2024?.precinct) {
      return null;
    }
    const m = b.election2024.marginRMinusD;
    const marginStr = Number.isFinite(m) ? ` · ${m >= 0 ? `R+${m.toFixed(1)}` : `D+${Math.abs(m).toFixed(1)}`}%` : '';
    return `Voting Pct ${b.election2024.precinct}${marginStr}`;
  },
  'cameron-fire-ems-stations': b => (b?.nearestFireStation?.name ? `Nearest: ${b.nearestFireStation.name} (${b.nearestFireStation.miles} mi)` : null),
  'cameron-hospitals': b => (b?.nearestHospital?.name ? `Nearest: ${b.nearestHospital.name} (${b.nearestHospital.miles} mi)` : null),
  'rgvmpo-collisions-severity': b => (b?.nearbyCrashes?.total > 0 ? `${b.nearbyCrashes.total.toLocaleString()} injury/fatal collisions within 1 mi` : null)
};

export function rowAnswerFor(datasetId, briefing) {
  const fn = ROW_ANSWERS[datasetId];
  return fn ? fn(briefing) : null;
}

// Classifies how relevant a catalog dataset is to an active Cameron County location.
export function locationRelevance(entry, location, briefing) {
  if (!location || !entry) {
    return { relevant: true, rank: 0, badge: null, answer: null };
  }
  const id = entry.id || '';
  if (CITYWIDE_ONLY_IDS.has(id)) {
    return { relevant: false, rank: 99, badge: null, answer: null };
  }
  const answer = rowAnswerFor(id, briefing);
  if (id === 'tx-oag-colonias-2020') {
    if (briefing?.colonia?.name) {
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
  if (DISTRICT_TABULAR_IDS.has(id) && briefing?.commissionerPrecinct?.number != null) {
    return { relevant: true, rank: 2, badge: `Precinct ${briefing.commissionerPrecinct.number}`, answer: null };
  }
  if (TRACT_TABULAR_IDS.has(id) && briefing?.equityTract?.name) {
    const label = /^census\s+tract\b|^tract\b/i.test(briefing.equityTract.name)
      ? briefing.equityTract.name.replace(/^census\s+/i, '')
      : `Tract ${briefing.equityTract.name}`;
    return { relevant: true, rank: 2, badge: label, answer: null };
  }
  if (CORE_LOCATION_IDS.has(id)) {
    return { relevant: true, rank: 1, badge: null, answer: null };
  }
  if (entry.spatial) {
    return { relevant: true, rank: 3, badge: null, answer: null };
  }
  return { relevant: false, rank: 50, badge: null, answer: null };
}
