// Live 1 km 3D pixel-art neighborhood engine:
// - Parallel HTTP/2 range reads via hyparquet against live Source Coop GeoParquets
//   (Overture buildings, city parcels, Overture water, CSB 311 requests, SLMPD crime incidents)
// - z14 PMTiles MVT decoding for pre-clipped city floodplain and city parks
// - Zero-dep WKB decode + even-odd scanline polygon voxelizer onto a fixed 160x160 grid
// - Adaptive 0.8 / 1.0 / 1.2 km window from built coverage, <1ms lens switching,
//   activity column binning, and municipal/county coverage detection.

import { VectorTile } from '@mapbox/vector-tile';
import { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects } from 'hyparquet';
import { compressors } from 'hyparquet-compressors';
import Pbf from 'pbf';
import { PMTiles } from 'pmtiles';
import { RANGE_REQUEST_INIT, openPmtilesSource } from './saRangeFetch';
import { getCachedCatalogGroups } from './saCatalogIndex';
import { callTypePlain, formatDistance, humanCase } from './saPlainLanguage';
import { isInStLouisCity, projectPoint } from './saProjections';

export const NB_BASE = 'https://data.source.coop/tge-labs/st-louis-open-data-mirror';

// Layers the 3D diorama draws from, all in the City of St. Louis mirror.
//
// Layers from the previous deployment with no St. Louis equivalent were dropped rather
// than faked: transit stops (Metro GTFS is not mirrored yet), building permits (the
// city's permit tables carry no geometry -- they join by parcel handle, so a radius
// query is not possible), flowlines, wildlife refuges and soil survey. The scene simply
// renders without them, and `loadNeighborhood3d` reports anything that failed in
// `unavailable` so the view can hide affected lenses instead of erroring.
export const NB_PATHS = {
  buildings: 'urban-development-and-planning/overture-buildings/overture-buildings.parquet',
  parcels: 'urban-development-and-planning/parcels/parcels.parquet',
  flood: 'environment/floodplain/floodplain.parquet',
  // Unlike every other PMTiles-backed layer here, the mirror's overture-water collection
  // does not publish a local .pmtiles sibling (its STAC `pmtiles` link instead points at
  // Overture's own externally-versioned global tile build) -- so this layer is read from
  // its GeoParquet only, same as buildings/parcels.
  water: 'environment/overture-water/overture-water.parquet',
  parks: 'leisure-and-culture/parks/parks.parquet',
  // The city's parcel-level vacancy composite is itself a polygon layer, so the
  // Housing lens reads it spatially and never needs the parcels.HANDLE join --
  // which would otherwise hit the DOUBLE->BIGINT->VARCHAR cast trap that silently
  // breaks every naive join against it.
  vacancy: 'urban-development-and-planning/vacancy-composite/vacancy-composite.parquet',
  calls311: 'government/csb-311-requests/csb-311-requests.parquet',
  crime: 'law-safety-and-justice/crime/crime.parquet'
};

// Default byte lengths from the published 314maps index (catalog/index.json)
export const DEFAULT_BYTES = {
  buildings: 27246275,
  parcels: 31605385,
  calls311: 83652949,
  crime: 20150000
};

const NB_ID_BY_KEY = {
  buildings: 'overture-buildings',
  parcels: 'parcels',
  calls311: 'csb-311-requests',
  crime: 'crime'
};

const INITIAL_FETCH_BY_FILE = {
  'overture-buildings.parquet': 512 * 1024,
  'parcels.parquet': 512 * 1024,
  'csb-311-requests.parquet': 512 * 1024,
  'crime.parquet': 256 * 1024
};

export function buildBytesByKey(entries) {
  if (!Array.isArray(entries) || entries.length === 0) {
    return {};
  }
  const byId = new Map();
  for (const e of entries) {
    if (e?.id && Number.isFinite(e.bytes) && e.bytes > 0) {
      byId.set(e.id, e.bytes);
    }
  }
  const out = {};
  for (const [key, id] of Object.entries(NB_ID_BY_KEY)) {
    const b = byId.get(id);
    if (b) {
      out[key] = b;
    }
  }
  return out;
}

// bytesByKey falls back to whatever catalog groups are cached under the 314maps root
// catalog base (saCatalogIndex's own default -- the catalog/STAC base, used only to look
// up byte-length hints for initial-fetch sizing). This is independent of NB_BASE, the
// mirror base the parquet/pmtiles URLs below always resolve against.
function resolveBytesByKey(bytesByKey) {
  if (bytesByKey && Object.keys(bytesByKey).length > 0) {
    return bytesByKey;
  }
  const groups = getCachedCatalogGroups();
  if (Array.isArray(groups) && groups.length > 0) {
    const entries = groups.flatMap(g => g?.entries || []);
    return buildBytesByKey(entries);
  }
  return {};
}

function initialFetchSizeFor(url, byteLength, explicitSize) {
  if (Number.isFinite(explicitSize) && explicitSize > 0) {
    return Number.isFinite(byteLength) && byteLength > 0
      ? Math.min(byteLength, explicitSize)
      : explicitSize;
  }
  if (Number.isFinite(byteLength) && byteLength > 0 && byteLength <= 65536) {
    return byteLength;
  }
  const fileName = String(url || '').split('/').pop()?.split('?')[0] || '';
  const hinted = INITIAL_FETCH_BY_FILE[fileName] || 128 * 1024;
  return Number.isFinite(byteLength) && byteLength > 0
    ? Math.min(byteLength, hinted)
    : hinted;
}

export const GRID = 160;
const M_PER_LEVEL = 3;
const MAX_LEVEL = 46;
const FT_PER_M = 3.280833333;
const M_TO_FT = 3.280839895;

// Ground classes (0-5 match existing renderer, 6-10 are neighborhood + flood drape)
export const G_LOT = 0;
export const G_STREET = 1;
export const G_PLAZA = 2;
export const G_PARK = 3;
export const G_WATER = 4;
export const G_BRIDGE = 5;
export const G_VACANT = 6;
export const G_UNKNOWN = 7;

// Housing-lens construction eras, from parcels.FirstYearBuilt (the year the oldest
// building on the parcel went up). The cuts are the city's own building history,
// not even quartiles: pre-1900 is the walking city, 1900-1939 the streetcar boom
// that built most of what still stands (63,526 of 134,298 parcels), 1940-1979 the
// post-war and urban-renewal decades, 1980+ everything since. 28,100 parcels carry
// no year at all and stay unknown rather than being guessed into a band.
export const E_UNKNOWN = 0;
export const E_PRE1900 = 1;
export const E_1900_1939 = 2;
export const E_1940_1979 = 3;
export const E_1980_PLUS = 4;

export const ERA_NAMES = ['Unknown', 'Pre-1900', '1900-1939', '1940-1979', '1980+'];

export function eraOfYear(year) {
  const y = Number(year);
  if (!Number.isFinite(y) || y <= 0) return E_UNKNOWN;
  if (y < 1900) return E_PRE1900;
  if (y < 1940) return E_1900_1939;
  if (y < 1980) return E_1940_1979;
  return E_1980_PLUS;
}

// Era -> MATERIALS index (saVoxelRenderer.js). Unknown falls back to muted context.
export const ERA_MAT = [17, 19, 20, 21, 22];
// Housing lens highlights.
export const MAT_VACANT_BUILDING = 23;
export const G_VACANT_LOT_DRAPE = 11;

// Flood classes
export const F_NONE = 0;
export const F_MODERATE = 1;
export const F_HIGH = 2;
export const F_FLOODWAY = 3;

export const FLOOD_ZONE_NAMES = ['none', 'moderate', 'high', 'floodway'];

// Occupancy classes, keyed on the Overture buildings `subtype` vocabulary.
export const OCC = {
  residential: 1,
  commercial: 2,
  civic: 3,
  education: 3,
  medical: 3,
  religious: 3,
  entertainment: 3,
  industrial: 4,
  transportation: 4,
  service: 4,
  military: 4,
  agricultural: 5,
  outbuilding: 6,
  Unclassified: 6
};

// Fallback heights in metres keyed on the Overture buildings `class` vocabulary,
// used only when a footprint carries neither `height` nor `num_floors`.
const H_FALLBACK = {
  house: 5,
  detached: 5,
  semidetached_house: 5,
  terrace: 6.5,
  bungalow: 4,
  apartments: 12,
  residential: 7,
  dormitory: 12,
  hotel: 18,
  retail: 6,
  supermarket: 7,
  commercial: 8,
  office: 15,
  kiosk: 3,
  industrial: 8,
  warehouse: 9,
  factory: 9,
  school: 8,
  university: 14,
  college: 12,
  kindergarten: 5,
  hospital: 20,
  church: 12,
  chapel: 8,
  cathedral: 24,
  civic: 9,
  government: 12,
  public: 10,
  museum: 11,
  library: 9,
  stadium: 20,
  garage: 3,
  garages: 3,
  shed: 3,
  carport: 3,
  greenhouse: 4,
  barn: 6,
  farm: 5,
  service: 4,
  parking: 9,
  transportation: 7
};

// Overture typically carries `height` in metres; where it does not, `num_floors`
// is the next best signal, then a class-based fallback.
const M_PER_FLOOR = 3.2;

function estimateBuildingHeightM(occ, prim, floors) {
  const nFloors = Number(floors);
  if (Number.isFinite(nFloors) && nFloors > 0) {
    return Math.max(2.5, nFloors * M_PER_FLOOR);
  }
  const cls = String(prim || '').trim().toLowerCase();
  if (cls && Object.prototype.hasOwnProperty.call(H_FALLBACK, cls)) {
    return H_FALLBACK[cls];
  }
  if (occ === 'residential') return 6;
  if (occ === 'commercial') return 8;
  if (occ === 'civic' || occ === 'education' || occ === 'medical' || occ === 'religious') return 9;
  if (occ === 'industrial' || occ === 'transportation' || occ === 'service') return 8;
  if (occ === 'agricultural' || occ === 'outbuilding') return 4;
  return 6;
}

// City parcel records carry a zoning district letter plus a vacant-lot flag, which
// together drive the voxel ground classes (lot / plaza / vacant).
function parcelLandUseFromZoning(zoning, vacantLot) {
  // parcels.VacantLot is an Access-style boolean: 0 / -1, never 1. Testing for 1
  // matched none of the 23,151 vacant parcels in the city, so no vacant lot had
  // ever reached the diorama -- they all fell through to their zoning class.
  if (Number(vacantLot) === -1 || Number(vacantLot) === 1) return 'Vacant';
  const code = String(zoning || '').trim().toUpperCase();
  if (!code) return '';
  const lead = code[0];
  if (lead === 'J' || lead === 'K') return 'Utility';
  if (lead === 'F' || lead === 'G' || lead === 'H' || lead === 'I') return 'Commercial';
  if (lead === 'L') return 'Exempt';
  return 'Residential';
}

// Material ids: 1-12 existing, 13 civic teal, 14 industrial slate, 15 flood-high,
// 16 flood-moderate, 17 muted context, 18 target address terracotta glow.
const OCC_MAT = [0, 1, 4, 13, 14, 5, 2];

// Activity beacon columns, keyed to the Gateway Stainless palette in
// src/theme/variables.scss: glazed terracotta-gold for 311 requests, brick red for crime.
export const ACTIVITY_COLORS = {
  311: { color: '#bd8634', capColor: '#f6e3b4' },
  crime: { color: '#a62f26', capColor: '#ef8e7e' }
};

const KIND_OFFSETS = {
  311: [1, 1],
  crime: [2, 2]
};

// The largest St. Louis County municipalities: an address matching one of these is
// outside the city limits, where only county-wide layers answer.
const SUBURBAN_CITIES = [
  'Florissant', 'Chesterfield', 'University City', 'Ballwin', 'Wildwood',
  'Kirkwood', 'Maryland Heights', 'Hazelwood', 'Webster Groves', 'Ferguson',
  'Clayton', 'Creve Coeur', 'Town and Country', 'Manchester', 'Brentwood',
  'Richmond Heights', 'Maplewood', 'Overland', 'Berkeley', 'Jennings',
  'Bridgeton', 'Olivette', 'Shrewsbury', 'Affton', 'Mehlville', 'Oakville',
  'Lemay', 'Spanish Lake', 'Normandy', 'Bellefontaine Neighbors',
  'Black Jack', 'Dellwood', 'Crestwood', 'Sunset Hills', 'Fenton',
  'Valley Park', 'Des Peres', 'Ladue', 'Frontenac', 'Glendale',
  'Rock Hill', 'Pagedale', 'Wellston', 'Pine Lawn', 'Vinita Park',
  'Hanley Hills', 'Velda Village Hills', 'Moline Acres', 'Riverview',
  'Calverton Park', 'Cool Valley', 'Northwoods', 'Country Club Hills',
  'Glen Echo Park', 'Uplands Park', 'Bel-Ridge', 'Bel-Nor', 'Greendale',
  'Eureka', 'Ellisville', 'Clarkson Valley', 'Grantwood Village',
  'Marlborough', 'Green Park', 'St. Ann', 'Woodson Terrace', 'Edmundson',
  'Breckenridge Hills', 'Charlack', 'Sycamore Hills', 'St. John',
  'Kinloch', 'East St. Louis', 'Cahokia Heights', 'Granite City'
];

const SUBURBAN_RE = new RegExp(`\\b(${SUBURBAN_CITIES.map(c => c.replace(/\./g, '\\.')).join('|')})\\b`, 'i');

// ---------------------------------------------------------------- Bounded LRU AsyncBuffer

const MAX_CACHE_BYTES = 40 * 1024 * 1024;
let globalCacheBytes = 0;
const globalLru = []; // [{ map, key, bytes }]

function evictLruIfNeeded() {
  while (globalCacheBytes > MAX_CACHE_BYTES && globalLru.length > 0) {
    const oldest = globalLru.shift();
    if (oldest.map.has(oldest.key)) {
      oldest.map.delete(oldest.key);
      globalCacheBytes = Math.max(0, globalCacheBytes - oldest.bytes);
    }
  }
}

function makeAbortError() {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('Aborted', 'AbortError');
  }
  const err = new Error('Aborted');
  err.name = 'AbortError';
  return err;
}

// One retry for a genuine network hiccup (observed in production as a bare
// net::ERR_ABORTED on the Activity fetches -- not our own AbortController,
// which we check for and never retry). Both `openParquet` and
// `createBoundedAsyncBuffer.slice` already evict their own cache entry on
// failure (see their own `.catch`), so simply calling `attempt()` again
// re-fetches only the range that actually failed; a successful first
// attempt pays nothing extra.
async function withOneRetry(attempt, signal) {
  try {
    return await attempt();
  }
  catch (err) {
    if (signal?.aborted || err?.name === 'AbortError') {
      throw err;
    }
    return await attempt();
  }
}

function createBoundedAsyncBuffer(raw) {
  const byteLength = raw.byteLength;
  const pinned = []; // footer suffix slices kept for session
  const cache = new Map(); // "start:end" -> Promise<ArrayBuffer>

  return {
    byteLength,
    slice(start, end = byteLength) {
      const s = start < 0 ? Math.max(0, byteLength + start) : start;
      const e = Math.min(byteLength, end);
      const len = Math.max(0, e - s);

      // Serve sub-ranges from already-fetched pinned footer buffers
      for (const entry of pinned) {
        if (s >= entry.start && e <= entry.end) {
          return entry.promise.then(buf => buf.slice(s - entry.start, e - entry.start));
        }
      }

      const key = `${s}:${e}`;
      if (cache.has(key)) {
        return cache.get(key);
      }

      const promise = Promise.resolve(raw.slice(s, e)).catch(err => {
        cache.delete(key);
        throw err;
      });

      const isFooterSuffix = e === byteLength && len <= 1536 * 1024;
      if (isFooterSuffix) {
        pinned.push({ start: s, end: e, promise });
      } else {
        cache.set(key, promise);
        globalCacheBytes += len;
        globalLru.push({ map: cache, key, bytes: len });
        evictLruIfNeeded();
      }
      return promise;
    }
  };
}

function withSignalFile(file, signal) {
  if (!signal) {
    return file;
  }
  return {
    byteLength: file.byteLength,
    slice(start, end) {
      if (signal.aborted) {
        return Promise.reject(makeAbortError());
      }
      return new Promise((resolve, reject) => {
        const onAbort = () => reject(makeAbortError());
        signal.addEventListener('abort', onAbort, { once: true });
        Promise.resolve(file.slice(start, end)).then(
          val => {
            signal.removeEventListener('abort', onAbort);
            resolve(val);
          },
          err => {
            signal.removeEventListener('abort', onAbort);
            reject(err);
          }
        );
      });
    }
  };
}

// ---------------------------------------------------------------- GeoParquet & PMTiles Fetch

const pqCache = new Map();
const pmCache = new Map();
const fullTableCache = new Map();
const sharedLayerCache = new Map();
const MAX_SHARED_CACHE = 32;
let footersPrefetched = false;

function statNum(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'bigint') return Number(v);
  return NaN;
}

// GeoParquet "covering" column name. Most St. Louis city/county mirror files call it
// `bbox`, but some (notably government/csb-311-requests) ship it as `geometry_bbox`,
// and collection metadata is not a reliable guide — so sniff the real schema per file.
export const BBOX_COLUMN_CANDIDATES = ['bbox', 'geometry_bbox'];

export function detectBboxColumn(metadata) {
  const names = Array.isArray(metadata?.schema)
    ? new Set(metadata.schema.map(s => s?.name).filter(Boolean))
    : new Set();
  for (const candidate of BBOX_COLUMN_CANDIDATES) {
    if (names.has(candidate)) {
      return candidate;
    }
  }
  return BBOX_COLUMN_CANDIDATES[0];
}

function rowGroupBoxes(metadata, bboxColumn = 'bbox') {
  const boxes = new Float64Array(metadata.row_groups.length * 4);
  const starts = new Float64Array(metadata.row_groups.length + 1);
  let start = 0;
  metadata.row_groups.forEach((rg, i) => {
    starts[i] = start;
    start += Number(rg.num_rows);
    const box = [-Infinity, Infinity, -Infinity, Infinity];
    for (const col of rg.columns) {
      const path = col.meta_data?.path_in_schema?.join('.');
      const s = col.meta_data?.statistics;
      if (!s) continue;
      if (path === `${bboxColumn}.xmin`) {
        const n = statNum(s.min_value ?? s.min);
        if (!Number.isNaN(n)) box[0] = n;
      } else if (path === `${bboxColumn}.xmax`) {
        const n = statNum(s.max_value ?? s.max);
        if (!Number.isNaN(n)) box[1] = n;
      } else if (path === `${bboxColumn}.ymin`) {
        const n = statNum(s.min_value ?? s.min);
        if (!Number.isNaN(n)) box[2] = n;
      } else if (path === `${bboxColumn}.ymax`) {
        const n = statNum(s.max_value ?? s.max);
        if (!Number.isNaN(n)) box[3] = n;
      }
    }
    boxes.set(box, i * 4);
  });
  starts[metadata.row_groups.length] = start;
  return { boxes, starts };
}

function existingColumns(metadata, requested, bboxColumn = 'bbox') {
  if (!Array.isArray(requested) || !Array.isArray(metadata?.schema)) {
    return requested;
  }
  const available = new Set(metadata.schema.slice(1).map(s => s?.name).filter(Boolean));
  const mapped = requested.map(col => (col === 'bbox' ? bboxColumn : col));
  const filtered = mapped.filter(col => available.has(col));
  return filtered.length > 0 ? filtered : mapped;
}

// Normalizes a row read from a file whose covering column is not literally `bbox`
// so every downstream consumer can keep reading `row.bbox`.
function withBboxAlias(rows, bboxColumn) {
  if (bboxColumn === 'bbox' || !Array.isArray(rows)) {
    return rows;
  }
  for (const r of rows) {
    if (r && r.bbox === undefined && r[bboxColumn] !== undefined) {
      r.bbox = r[bboxColumn];
    }
  }
  return rows;
}

export function openParquet(url, byteLength, { initialFetchSize = null } = {}) {
  if (!pqCache.has(url)) {
    const req = (async () => {
      const opts = {
        url,
        requestInit: RANGE_REQUEST_INIT,
        ...(Number.isFinite(byteLength) && byteLength > 0 ? { byteLength } : {})
      };
      const raw = await asyncBufferFromUrl(opts);
      const file = createBoundedAsyncBuffer(raw);
      const fetchSize = initialFetchSizeFor(url, file.byteLength, initialFetchSize);
      const metadata = await parquetMetadataAsync(file, { geoparquet: false, initialFetchSize: fetchSize });
      const bboxColumn = detectBboxColumn(metadata);
      return { file, metadata, bboxColumn, ...rowGroupBoxes(metadata, bboxColumn) };
    })().catch(err => {
      pqCache.delete(url);
      throw err;
    });
    pqCache.set(url, req);
  }
  return pqCache.get(url);
}

export async function readParquetTable(url, byteLength, columns, { signal = null, cacheFullTable = false } = {}) {
  if (signal?.aborted) {
    throw makeAbortError();
  }
  const cacheKey = cacheFullTable ? `${url}|${(columns || []).join(',')}` : null;
  if (cacheKey && fullTableCache.has(cacheKey)) {
    return fullTableCache.get(cacheKey);
  }
  const attempt = async () => {
    const pq = await openParquet(url, byteLength);
    if (signal?.aborted) {
      throw makeAbortError();
    }
    const cols = columns ? existingColumns(pq.metadata, columns, pq.bboxColumn) : undefined;
    const rows = await parquetReadObjects({
      file: withSignalFile(pq.file, signal),
      metadata: pq.metadata,
      columns: cols,
      compressors,
      utf8: false
    });
    return withBboxAlias(rows, pq.bboxColumn);
  };
  const run = withOneRetry(attempt, signal);
  if (cacheKey) {
    const cached = run.catch(err => {
      fullTableCache.delete(cacheKey);
      throw err;
    });
    fullTableCache.set(cacheKey, cached);
    return cached;
  }
  return run;
}

export async function queryParquetBBox(url, byteLength, box, columns, { where = null, signal = null } = {}) {
  if (signal?.aborted) {
    throw makeAbortError();
  }
  const attempt = async () => {
    const pq = await openParquet(url, byteLength);
    if (signal?.aborted) {
      throw makeAbortError();
    }
    const { boxes, starts, metadata } = pq;
    const ranges = [];
    for (let i = 0; i < metadata.row_groups.length; i++) {
      const o = i * 4;
      if (boxes[o] > box.xmax || boxes[o + 1] < box.xmin || boxes[o + 2] > box.ymax || boxes[o + 3] < box.ymin) {
        continue;
      }
      const last = ranges[ranges.length - 1];
      if (last && last[1] === starts[i]) last[1] = starts[i + 1];
      else ranges.push([starts[i], starts[i + 1]]);
    }
    const baseCols = columns.includes('bbox') ? columns : [...columns, 'bbox'];
    const cols = existingColumns(metadata, baseCols, pq.bboxColumn);
    const file = withSignalFile(pq.file, signal);
    const chunks = await Promise.all(
      ranges.map(([rowStart, rowEnd]) =>
        parquetReadObjects({ file, metadata, columns: cols, rowStart, rowEnd, compressors, utf8: false })
          .then(rows => withBboxAlias(rows, pq.bboxColumn))
      )
    );
    if (signal?.aborted) {
      throw makeAbortError();
    }
    const out = [];
    for (const rows of chunks) {
      for (const r of rows) {
        const b = r.bbox;
        if (!b || b.xmin > box.xmax || b.xmax < box.xmin || b.ymin > box.ymax || b.ymax < box.ymin) continue;
        if (where && !where(r)) continue;
        out.push(r);
      }
    }
    return {
      rows: out,
      rowGroups: ranges.reduce((a, [s, e]) => a + (e - s), 0),
      rgCount: metadata.row_groups.length
    };
  };
  return withOneRetry(attempt, signal);
}

const SHARED_LAYER_COLS = {
  calls311: ['PLAIN_ENGLISH_NAME_FOR_PROBLEMCODE', 'PROBLEMCODE', 'STATUS', 'DATETIMEINIT', 'DATETIMECLOSED', 'bbox'],
  crime: ['NIBRSCategory', 'Offense', 'CrimeAgainst', 'IncidentDate', 'bbox']
};

export { SHARED_LAYER_COLS };

export function querySharedNeighborhoodParquet(key, lon, lat, {
  bytesByKey = null,
  urlOverride = null,
  byteLengthOverride = null,
  signal = null
} = {}) {
  const resolvedBytes = resolveBytesByKey(bytesByKey);
  const url = urlOverride || `${NB_BASE}/${NB_PATHS[key]}`;
  const byteLength = byteLengthOverride ?? resolvedBytes[key];

  const cacheKey = `${url}|${Number(lon).toFixed(5)},${Number(lat).toFixed(5)}`;
  if (sharedLayerCache.has(cacheKey)) {
    const hit = sharedLayerCache.get(cacheKey);
    if (!signal) {
      return hit;
    }
    return new Promise((resolve, reject) => {
      if (signal.aborted) {
        reject(makeAbortError());
        return;
      }
      const onAbort = () => reject(makeAbortError());
      signal.addEventListener('abort', onAbort, { once: true });
      hit.then(
        val => {
          signal.removeEventListener('abort', onAbort);
          resolve(val);
        },
        err => {
          signal.removeEventListener('abort', onAbort);
          reject(err);
        }
      );
    });
  }

  const proj = projectPoint(lon, lat);
  const win = nbWindow(lon, lat, proj.x26915, proj.y26915, 600);
  const cols = SHARED_LAYER_COLS[key];
  const req = queryParquetBBox(url, byteLength, win.g, cols, { signal }).catch(err => {
    sharedLayerCache.delete(cacheKey);
    throw err;
  });

  sharedLayerCache.set(cacheKey, req);
  if (sharedLayerCache.size > MAX_SHARED_CACHE) {
    const oldest = sharedLayerCache.keys().next().value;
    sharedLayerCache.delete(oldest);
  }
  return req;
}

function lon2tile(lon, z) {
  return ((lon + 180) / 360) * 2 ** z;
}

function lat2tile(lat, z) {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
}

export function openPMTiles(url) {
  if (!pmCache.has(url)) {
    pmCache.set(url, new PMTiles(openPmtilesSource(url)));
  }
  return pmCache.get(url);
}

export async function queryPMTilesBBox(url, box, { zoom = 14, signal = null } = {}) {
  if (signal?.aborted) {
    throw makeAbortError();
  }
  const pm = openPMTiles(url);
  const header = await pm.getHeader();
  if (signal?.aborted) {
    throw makeAbortError();
  }
  const z = Math.min(zoom, header?.maxZoom ?? zoom);
  const x0 = Math.floor(lon2tile(box.xmin, z));
  const x1 = Math.floor(lon2tile(box.xmax, z));
  const y0 = Math.floor(lat2tile(box.ymax, z));
  const y1 = Math.floor(lat2tile(box.ymin, z));
  const jobs = [];
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      jobs.push([x, y]);
    }
  }
  const n = 2 ** z;
  const tiles = await Promise.all(
    jobs.map(async ([x, y]) => {
      if (signal?.aborted) return null;
      const t = await pm.getZxy(z, x, y, signal || undefined);
      return t?.data ? { x, y, vt: new VectorTile(new Pbf(new Uint8Array(t.data))) } : null;
    })
  );
  const rows = [];
  for (const t of tiles) {
    if (!t) continue;
    for (const name of Object.keys(t.vt.layers)) {
      const layer = t.vt.layers[name];
      const ext = layer.extent;
      for (let i = 0; i < layer.length; i++) {
        const f = layer.feature(i);
        const rings = f.loadGeometry().map(ring => {
          const a = new Float64Array(ring.length * 2);
          for (let k = 0; k < ring.length; k++) {
            a[2 * k] = ((t.x + ring[k].x / ext) / n) * 360 - 180;
            const yy = Math.PI * (1 - (2 * (t.y + ring[k].y / ext)) / n);
            a[2 * k + 1] = (Math.atan(Math.sinh(yy)) * 180) / Math.PI;
          }
          return a;
        });
        if (f.type === 3) rows.push({ ...f.properties, polys: [rings] });
        else if (f.type === 2) rows.push({ ...f.properties, lines: rings });
      }
    }
  }
  return { rows, tiles: jobs.length, z };
}

/**
 * Prefetches the 7 Parquet footers and 2 PMTiles headers on search box focus or idle
 * so cold first searches paint at warm speed (~0.8-1.2 s). Safe to call repeatedly.
 * Always against NB_BASE (the City of St. Louis mirror) -- see AGENTS.md "Data wiring".
 */
export function prefetchNeighborhoodFooters({ bytesByKey = null } = {}) {
  if (footersPrefetched) {
    return Promise.resolve();
  }
  footersPrefetched = true;
  const pqUrl = k => `${NB_BASE}/${NB_PATHS[k]}`;
  const pmUrl = k => pqUrl(k).replace(/\.parquet$/, '.pmtiles');
  const bytes = resolveBytesByKey(bytesByKey);

  const jobs = [
    ...['buildings', 'parcels', 'calls311', 'crime', 'water'].map(k =>
      openParquet(pqUrl(k), bytes[k]).catch(() => null)
    ),
    ...['flood', 'parks'].map(k =>
      openPMTiles(pmUrl(k)).getHeader().catch(() => null)
    )
  ];
  return Promise.all(jobs).then(() => undefined);
}

export function clearNeighborhoodCache() {
  pqCache.clear();
  pmCache.clear();
  fullTableCache.clear();
  sharedLayerCache.clear();
  footersPrefetched = false;
  globalLru.length = 0;
  globalCacheBytes = 0;
}

// ---------------------------------------------------------------- Window & Geometry Math

export function metersPerDegree(lat) {
  const p = (lat * Math.PI) / 180;
  return {
    lat: 111132.92 - 559.82 * Math.cos(2 * p) + 1.175 * Math.cos(4 * p),
    lon: 111412.84 * Math.cos(p) - 93.5 * Math.cos(3 * p)
  };
}

export function nbWindow(lon, lat, x2278, y2278, fetchHalfM = 600) {
  const m = metersPerDegree(lat);
  const dLon = fetchHalfM / m.lon;
  const dLat = fetchHalfM / m.lat;
  const hf = fetchHalfM * FT_PER_M + 50;
  return {
    lon,
    lat,
    fetchHalfM,
    g: { xmin: lon - dLon, xmax: lon + dLon, ymin: lat - dLat, ymax: lat + dLat },
    f: { xmin: x2278 - hf, xmax: x2278 + hf, ymin: y2278 - hf, ymax: y2278 + hf }
  };
}

// Zero-dep WKB decoder (LE/BE, ISO 1000/2000/3000, EWKB Z/M/SRID, Point/Line/Poly/Multi*)
export function parseWKB(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(view.buffer, view.byteOffset, view.byteLength);
  let o = 0;
  const out = [];

  function geom() {
    const le = dv.getUint8(o) === 1;
    o += 1;
    let t = dv.getUint32(o, le);
    o += 4;
    let dims = 2;
    if (t & 0x80000000) dims++;
    if (t & 0x40000000) dims++;
    if (t & 0x20000000) o += 4;
    t &= 0xffff;
    if (t >= 3000) {
      dims = 4;
      t -= 3000;
    } else if (t >= 2000) {
      dims = 3;
      t -= 2000;
    } else if (t >= 1000) {
      dims = 3;
      t -= 1000;
    }

    const readPts = () => {
      const n = dv.getUint32(o, le);
      o += 4;
      const a = new Float64Array(n * 2);
      for (let i = 0; i < n; i++) {
        a[2 * i] = dv.getFloat64(o, le);
        a[2 * i + 1] = dv.getFloat64(o + 8, le);
        o += 8 * dims;
      }
      return a;
    };

    if (t === 1) {
      const a = new Float64Array([dv.getFloat64(o, le), dv.getFloat64(o + 8, le)]);
      o += 8 * dims;
      out.push(a);
    } else if (t === 2) {
      out.push(readPts());
    } else if (t === 3) {
      const nr = dv.getUint32(o, le);
      o += 4;
      const rings = [];
      for (let r = 0; r < nr; r++) rings.push(readPts());
      out.push(rings);
    } else if (t >= 4 && t <= 7) {
      const n = dv.getUint32(o, le);
      o += 4;
      for (let i = 0; i < n; i++) geom();
    }
  }

  geom();
  return out;
}

const hasGeom = r => Boolean(r && (r.wkb || r.polys || r.lines));

function clonePolys(polys) {
  return polys.map(poly => poly.map(ring => new Float64Array(ring)));
}

function cloneLines(lines) {
  return lines.map(line => new Float64Array(line));
}

function geomOf(r) {
  if (r.polys) return clonePolys(r.polys);
  if (r.lines) return cloneLines(r.lines);
  return parseWKB(r.wkb);
}

export function makeFrame(lon, lat, halfM, grid = GRID) {
  const m = metersPerDegree(lat);
  const cell = (2 * halfM) / grid;
  const sx = m.lon / cell;
  const sy = m.lat / cell;
  const ox = halfM / cell;
  return {
    lon,
    lat,
    halfM,
    cell,
    W: grid,
    H: grid,
    gx: x => (x - lon) * sx + ox,
    gy: y => ox - (y - lat) * sy,
    ringToGrid(a) {
      for (let i = 0; i < a.length; i += 2) {
        a[i] = (a[i] - lon) * sx + ox;
        a[i + 1] = ox - (a[i + 1] - lat) * sy;
      }
      return a;
    }
  };
}

// Builds the affine from the briefing's metric CRS (EPSG:26915, UTM 15N) onto the
// voxel grid. Derived from the projection function itself, so it is unit-agnostic.
export function makeMetricToGrid(frame, proj = (lo, la) => {
  const p = projectPoint(lo, la);
  return [p.x26915, p.y26915];
}) {
  const d = 0.002;
  const [x0, y0] = proj(frame.lon, frame.lat);
  const [xe, ye] = proj(frame.lon + d, frame.lat);
  const [xn, yn] = proj(frame.lon, frame.lat + d);
  const gx0 = frame.gx(frame.lon);
  const gy0 = frame.gy(frame.lat);
  const gxe = frame.gx(frame.lon + d) - gx0;
  const gyn = frame.gy(frame.lat + d) - gy0;
  const a = (xe - x0) / gxe;
  const c = (ye - y0) / gxe;
  const b = (xn - x0) / gyn;
  const e = (yn - y0) / gyn;
  const det = a * e - b * c;
  return (X, Y) => {
    const dx = X - x0;
    const dy = Y - y0;
    return [gx0 + (e * dx - b * dy) / det, gy0 + (-c * dx + a * dy) / det];
  };
}

// ---------------------------------------------------------------- Scanline Rasterizer

let keyBuf = new Float64Array(4096);

export function fillPolygon(rings, W, H, cb) {
  let n = 0;
  const stride = W + 4;
  let k = 0;
  for (const r of rings) {
    const len = r.length;
    for (let i = 0; i < len - 2; i += 2) {
      let x1 = r[i];
      let y1 = r[i + 1];
      let x2 = r[i + 2];
      let y2 = r[i + 3];
      if (y1 === y2) continue;
      if (y1 > y2) {
        let t = x1; x1 = x2; x2 = t;
        t = y1; y1 = y2; y2 = t;
      }
      let j0 = Math.ceil(y1 - 0.5);
      let j1 = Math.ceil(y2 - 0.5) - 1;
      if (j1 < 0 || j0 > H - 1) continue;
      if (j0 < 0) j0 = 0;
      if (j1 > H - 1) j1 = H - 1;
      const slope = (x2 - x1) / (y2 - y1);
      for (let j = j0; j <= j1; j++) {
        let x = x1 + (j + 0.5 - y1) * slope;
        if (x < -1) x = -1;
        else if (x > W + 1) x = W + 1;
        if (k >= keyBuf.length) {
          const nb = new Float64Array(keyBuf.length * 2);
          nb.set(keyBuf);
          keyBuf = nb;
        }
        keyBuf[k++] = j * stride + (x + 2);
      }
    }
  }
  if (k < 2) return 0;
  const keys = keyBuf.subarray(0, k).sort();
  for (let i = 0; i + 1 < k; i += 2) {
    const ka = keys[i];
    const j = Math.floor(ka / stride);
    const xa = ka - j * stride - 2;
    const xb = keys[i + 1] - j * stride - 2;
    let i0 = Math.ceil(xa - 0.5);
    let i1 = Math.ceil(xb - 0.5) - 1;
    if (i0 < 0) i0 = 0;
    if (i1 > W - 1) i1 = W - 1;
    const row = j * W;
    for (let x = i0; x <= i1; x++) {
      cb(row + x);
      n++;
    }
  }
  return n;
}

export function strokeLine(a, W, H, radius, cb) {
  const r2 = radius * radius;
  const ir = Math.ceil(radius);
  for (let i = 0; i < a.length - 2; i += 2) {
    const x1 = a[i];
    const y1 = a[i + 1];
    const x2 = a[i + 2];
    const y2 = a[i + 3];
    if (
      (x1 < -ir && x2 < -ir) ||
      (x1 > W + ir && x2 > W + ir) ||
      (y1 < -ir && y2 < -ir) ||
      (y1 > H + ir && y2 > H + ir)
    ) {
      continue;
    }
    const steps = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 0.4));
    for (let s = 0; s <= steps; s++) {
      const x = x1 + ((x2 - x1) * s) / steps;
      const y = y1 + ((y2 - y1) * s) / steps;
      const cx = Math.floor(x);
      const cy = Math.floor(y);
      for (let dy = -ir; dy <= ir; dy++) {
        const yy = cy + dy;
        if (yy < 0 || yy >= H) continue;
        for (let dx = -ir; dx <= ir; dx++) {
          const xx = cx + dx;
          if (xx < 0 || xx >= W) continue;
          const ddx = xx + 0.5 - x;
          const ddy = yy + 0.5 - y;
          if (ddx * ddx + ddy * ddy <= r2) cb(yy * W + xx);
        }
      }
    }
  }
}

function pointInRings(rings, x, y) {
  let inside = false;
  for (const r of rings) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const xi = r[i];
      const yi = r[i + 1];
      const xj = r[j];
      const yj = r[j + 1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
  }
  return inside;
}

function ringArea(r) {
  let s = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    s += (r[j] + r[i]) * (r[j + 1] - r[i + 1]);
  }
  return Math.abs(s / 2);
}

// ---------------------------------------------------------------- Adaptive Window

export function pickHalfSize(bRaw, lon, lat) {
  const p = (lat * Math.PI) / 180;
  const mLon = 111412.84 * Math.cos(p);
  const mLat = 110860;
  let area = 0;
  for (const b of bRaw) {
    const dx = (b.cx - lon) * mLon;
    const dy = (b.cy - lat) * mLat;
    if (Math.abs(dx) <= 500 && Math.abs(dy) <= 500) {
      area += (Number(b.r.sqft) || 0) / 10.7639;
    }
  }
  const coverage = area / 1e6;
  if (coverage >= 0.22) return { halfM: 400, coverage };
  if (coverage < 0.07) return { halfM: 600, coverage };
  return { halfM: 500, coverage };
}

// ---------------------------------------------------------------- Voxelizer

export function voxelizeNeighborhood(rows, opts) {
  const nowFn = typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
  const t0 = nowFn();
  const { lon, lat } = opts;

  const bRaw = [];
  for (const r of rows.buildings || []) {
    if (!hasGeom(r)) continue;
    const polys = geomOf(r);
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (const poly of polys) {
      const ring = poly[0];
      if (!ring) continue;
      for (let i = 0; i < ring.length - 2; i += 2) {
        sx += ring[i];
        sy += ring[i + 1];
        n++;
      }
    }
    if (!n) continue;
    bRaw.push({ r, polys, cx: sx / n, cy: sy / n });
  }
  const tDecode = nowFn();

  const picked = pickHalfSize(bRaw, lon, lat);
  const halfM = opts.halfM || picked.halfM;
  const F = makeFrame(lon, lat, halfM, opts.grid || GRID);
  const { W, H } = F;
  const N = W * H;
  const toMetric = opts.projMetric ? makeMetricToGrid(F, opts.projMetric) : null;

  const ground = new Uint8Array(N).fill(rows.parcels ? G_STREET : G_UNKNOWN);
  const flood = new Uint8Array(N);
  // Housing lens grids: construction era per cell (from the parcel underneath) and
  // a vacant-building mask (from the city's vacancy composite).
  const era = new Uint8Array(N);
  const vacantBldg = new Uint8Array(N);
  const bIdx = new Int32Array(N).fill(-1);
  const topZ = new Uint8Array(N);
  const featId = new Uint16Array(N);

  // Parcels -> lots vs streets (streets emerge as gaps between parcels)
  for (const r of rows.parcels || []) {
    if (!hasGeom(r)) continue;
    const lu = r.lu || '';
    const cls = /Vacant|Agricultural|Rural/i.test(lu)
      ? G_VACANT
      : /Exempt|Commercial|Utility/i.test(lu)
        ? G_PLAZA
        : G_LOT;
    const pEra = Number(r.era) || E_UNKNOWN;
    for (const poly of geomOf(r)) {
      for (const ring of poly) F.ringToGrid(ring);
      fillPolygon(poly, W, H, i => {
        ground[i] = cls;
        era[i] = pEra;
      });
    }
  }

  // Vacancy composite -> which parcels carry a vacant *building* (as opposed to a
  // vacant lot, which the parcel roll's own flag already gives us).
  for (const r of rows.vacancy || []) {
    if (!hasGeom(r)) continue;
    // VACANT_BUI is a 0/1 flag, not a null-flag: "IS NOT NULL" would match everything.
    if (Number(r.VACANT_BUI ?? r.vacant_bui) !== 1) continue;
    for (const poly of geomOf(r)) {
      for (const ring of poly) F.ringToGrid(ring);
      fillPolygon(poly, W, H, i => {
        vacantBldg[i] = 1;
      });
    }
  }

  // Parks and water
  const features = [];
  for (const r of rows.parks || []) {
    if (!hasGeom(r)) continue;
    const name = r.TEXT_ || r.name || r.names || r.ParkName || 'Park';
    const id = features.push({ kind: 'park', name, type: r.NEW_CLASS || r.CLASS || r.type || '' });
    for (const poly of geomOf(r)) {
      // Every City of St. Louis mirror GeoParquet is WGS84 lon/lat, and PMTiles rings
      // are already unprojected, so park rings never need the metric transform.
      for (const ring of poly) {
        F.ringToGrid(ring);
      }
      fillPolygon(poly, W, H, i => {
        ground[i] = G_PARK;
        featId[i] = id;
      });
    }
  }

  for (const r of rows.water || []) {
    if (!hasGeom(r)) continue;
    // Overture's `names` is a struct ({ primary, common, rules }), not a plain string.
    const namesPrimary = r.names && typeof r.names === 'object' ? r.names.primary : r.names;
    const name = namesPrimary || r.Name || r.NAME || r.name || (r.subtype ? humanCase(r.subtype) : 'Waterway');
    const id = features.push({ kind: 'water', name });
    if (r.polys) {
      for (const poly of r.polys) {
        for (const ring of poly) F.ringToGrid(ring);
        fillPolygon(poly, W, H, i => {
          ground[i] = ground[i] === G_STREET ? G_BRIDGE : G_WATER;
          featId[i] = id;
        });
      }
      continue;
    }
    const widthM = /Mississippi|Missouri/i.test(name) ? 24 : /River|Canal/i.test(name) ? 10 : /Creek|Branch|Stream/i.test(name) ? 6 : 5;
    const rad = Math.max(0.6, widthM / 2 / F.cell);
    // The GeoParquet source (no local PMTiles for this layer, see NB_PATHS.water) can decode
    // to either ring-arrays (Polygon/MultiPolygon water bodies -- the Mississippi near
    // Soulard is one) or flat coordinate arrays (LineString/MultiLineString streams), so
    // each WKB part is dispatched by shape rather than assumed to always be a line.
    for (const part of geomOf(r)) {
      if (Array.isArray(part)) {
        for (const ring of part) F.ringToGrid(ring);
        fillPolygon(part, W, H, i => {
          ground[i] = ground[i] === G_STREET ? G_BRIDGE : G_WATER;
          featId[i] = id;
        });
        continue;
      }
      F.ringToGrid(part);
      strokeLine(part, W, H, rad, i => {
        ground[i] = ground[i] === G_STREET ? G_BRIDGE : G_WATER;
        featId[i] = id;
      });
    }
  }

  // Flood zones
  for (const r of rows.flood || []) {
    if (!hasGeom(r)) continue;
    const sfha = r.sfha ?? r.SFHA_TF;
    const subty = String(r.subty ?? r.FLOOD_TYPE ?? r.ZONE_SUBTY ?? '').toUpperCase();
    const floodway = String(r.FLOODWAY ?? '').toUpperCase();
    const zone = String(r.zone ?? r.FLD_ZONE ?? '').toUpperCase();
    const isHigh = sfha === 'T' || /^(?:A|AE|AH|AO|AR)$/.test(zone) || /\b100\s*YEAR\b/.test(subty);
    const cls = isHigh
      ? (/FLOODWAY/.test(floodway) || /FLOODWAY/.test(subty) ? F_FLOODWAY : F_HIGH)
      : (/0\.2\s*PCT|\b500\s*YEAR\b|PROTECTED\s*BY\s*LEVEE/.test(`${zone} ${subty}`) ? F_MODERATE : F_NONE);
    if (!cls) continue;
    for (const poly of geomOf(r)) {
      for (const ring of poly) F.ringToGrid(ring);
      fillPolygon(poly, W, H, i => {
        if (cls > flood[i]) flood[i] = cls;
      });
    }
  }

  // Buildings (taller wins on shared cells; landmark tower height capped within 22 m)
  const mLonCell = F.cell;
  const tgx = F.gx(lon);
  const tgy = F.gy(lat);
  const buildings = [];
  let target = -1;
  let targetDist = Infinity;
  const marks = opts.landmarks || [];

  for (const b of bRaw) {
    const gcx = F.gx(b.cx);
    const gcy = F.gy(b.cy);
    if (gcx < -8 || gcy < -8 || gcx > W + 8 || gcy > H + 8) continue;
    const r = b.r;
    let hM = Number(r.h);
    let hEst = false;
    if (!(hM > 0)) {
      hM = estimateBuildingHeightM(r.occ, r.prim, r.floors);
      hEst = true;
    }
    for (const p of b.polys) {
      for (const ring of p) F.ringToGrid(ring);
    }

    let name = null;
    let tower = null;
    for (const m of marks) {
      if (!Number.isFinite(m.lon) || !Number.isFinite(m.lat)) continue;
      const mx = F.gx(m.lon);
      const my = F.gy(m.lat);
      if (Math.abs(mx - gcx) < 40 && Math.abs(my - gcy) < 40 && b.polys.some(p => pointInRings(p, mx, my))) {
        name = m.name;
        const mh = (Number(m.height_ft) || 0) / 3.2808;
        if (mh > hM) {
          tower = {
            mx,
            my,
            r2: (22 / F.cell) ** 2,
            z: Math.min(MAX_LEVEL, Math.round(mh / M_PER_LEVEL)),
            hM: mh
          };
        }
      }
    }

    const z = Math.max(1, Math.min(MAX_LEVEL, Math.round(hM / M_PER_LEVEL)));
    const idx = buildings.length;
    const occ = OCC[r.occ] || 6;
    let cells = 0;
    let fMax = 0;
    let areaG = 0;
    let vacant = 0;
    // A footprint can straddle parcels, so the building takes the era covering the
    // most of it rather than whichever cell happened to be sampled last.
    const eraVotes = [0, 0, 0, 0, 0];

    for (const p of b.polys) {
      areaG += ringArea(p[0]);
      cells += fillPolygon(p, W, H, i => {
        let zc = z;
        if (tower) {
          const dx = (i % W) + 0.5 - tower.mx;
          const dy = Math.floor(i / W) + 0.5 - tower.my;
          if (dx * dx + dy * dy <= tower.r2) zc = tower.z;
        }
        if (zc >= topZ[i]) {
          topZ[i] = zc;
          bIdx[i] = idx;
        }
        if (flood[i] > fMax) fMax = flood[i];
        eraVotes[era[i]]++;
        if (vacantBldg[i]) vacant = 1;
      });
    }

    let bEra = E_UNKNOWN;
    let bEraN = 0;
    // Start at 1: "unknown" never outvotes a real era that covers part of the pad.
    for (let e = 1; e < eraVotes.length; e++) {
      if (eraVotes[e] > bEraN) {
        bEraN = eraVotes[e];
        bEra = e;
      }
    }

    if (cells === 0) {
      const ci = Math.floor(gcx);
      const cj = Math.floor(gcy);
      if (ci < 0 || cj < 0 || ci >= W || cj >= H || areaG * F.cell * F.cell < 12) continue;
      const i = cj * W + ci;
      if (bIdx[i] < 0) {
        topZ[i] = z;
        bIdx[i] = idx;
        cells = 1;
        fMax = flood[i];
        bEra = era[i];
        vacant = vacantBldg[i];
      } else {
        continue;
      }
    }

    const distM = Math.hypot(gcx - tgx, gcy - tgy) * mLonCell;
    if (b.polys.some(p => pointInRings(p, tgx, tgy))) {
      target = idx;
      targetDist = -1;
    } else if (targetDist >= 0 && distM < targetDist && distM < 35) {
      target = idx;
      targetDist = distM;
    }

    buildings.push({
      id: r.id,
      occ,
      occLabel: r.occ || 'Unclassified',
      prim: r.prim || '',
      addr: r.addr || '',
      name,
      hM: Math.round((tower ? tower.hM : hM) * 10) / 10,
      hEst: tower ? false : hEst,
      z: tower ? tower.z : z,
      sqft: Math.round(Number(r.sqft) || 0),
      distM: Math.round(distM),
      flood: fMax,
      era: bEra,
      vacant,
      gx: gcx,
      gy: gcy
    });
  }

  // Activity pins (auto-detect EPSG:4326 degrees vs EPSG:2279 feet)
  const pins = [];
  const addPts = (list, kind) => {
    for (const r of list || []) {
      const rx = Number(r.x);
      const ry = Number(r.y);
      if (!Number.isFinite(rx) || !Number.isFinite(ry)) continue;
      let gx;
      let gy;
      // Activity pins arrive as lon/lat from the WGS84 mirrors; the projected branch
      // is kept so a non-degree source can still be placed without reprojecting upstream.
      const isProjected = Math.abs(rx) > 180 || Math.abs(ry) > 90;
      if (isProjected) {
        if (!toMetric) continue;
        [gx, gy] = toMetric(rx, ry);
      } else {
        gx = F.gx(rx);
        gy = F.gy(ry);
      }
      if (gx < 0 || gy < 0 || gx >= W || gy >= H) continue;
      pins.push({ kind, gx, gy, row: r });
    }
  };
  addPts(rows.calls311, '311');
  addPts(rows.crime, 'crime');

  const stats = {
    halfM,
    coverage: Math.round(picked.coverage * 1000) / 1000,
    cell: F.cell,
    buildings: buildings.length,
    buildingCells: 0,
    floodHighBuildings: 0,
    floodModBuildings: 0,
    eraBuildings: [0, 0, 0, 0, 0],
    vacantBuildings: 0,
    vacantLotCells: 0,
    msDecode: tDecode - t0,
    msTotal: 0
  };
  for (let i = 0; i < N; i++) {
    if (bIdx[i] >= 0) stats.buildingCells++;
    if (ground[i] === G_VACANT) stats.vacantLotCells++;
  }
  for (const b of buildings) {
    if (b.flood >= F_HIGH) stats.floodHighBuildings++;
    else if (b.flood === F_MODERATE) stats.floodModBuildings++;
    stats.eraBuildings[b.era] = (stats.eraBuildings[b.era] || 0) + 1;
    if (b.vacant) stats.vacantBuildings++;
  }
  stats.msTotal = nowFn() - t0;

  return {
    W,
    H,
    cell: F.cell,
    halfM,
    center: { lon, lat },
    target: { gx: tgx, gy: tgy, building: target },
    ground,
    flood,
    era,
    vacantBldg,
    bIdx,
    topZ,
    featId,
    buildings,
    features,
    pins,
    stats
  };
}

// ---------------------------------------------------------------- Lenses & Activity Columns

export function sceneForLens(scene, lens = 'neighborhood') {
  const { W, H, bIdx, topZ, buildings, ground, flood, target } = scene;
  const N = W * H;
  const cols = new Array(N);
  const g = new Uint8Array(ground);
  const groundLid = new Uint32Array(N);

  for (let i = 0; i < N; i++) {
    const bi = bIdx[i];
    if (lens === 'flood' && flood[i]) {
      // Flood drape: 8 floodway, 9 SFHA, 10 moderate (see GROUND_COLORS).
      // Minimal flood leaves ground untouched; water stays teal.
      if (g[i] !== G_WATER) {
        g[i] = flood[i] === F_FLOODWAY ? 8 : flood[i] === F_HIGH ? 9 : 10;
      }
    }
    else if (lens === 'housing' && g[i] === G_VACANT) {
      // Vacant lots get their own ground tile, so a block that lost its houses
      // reads as missing teeth rather than as ordinary open ground.
      g[i] = G_VACANT_LOT_DRAPE;
    }
    if (scene.featId[i]) {
      groundLid[i] = 0x10000 + scene.featId[i];
    }
    if (bi < 0) continue;
    const b = buildings[bi];
    let mat;
    if (bi === target.building) mat = 18;
    else if (lens === 'flood') mat = b.flood >= F_HIGH ? 15 : b.flood === F_MODERATE ? 16 : 17;
    // A vacant building overrides its era: the point of the Housing lens is that
    // age and abandonment are the same story in North City, and the override is
    // what makes the two legible together.
    else if (lens === 'housing') mat = b.vacant ? MAT_VACANT_BUILDING : (ERA_MAT[b.era] || 17);
    else if (lens === 'activity') mat = 17;
    else mat = OCC_MAT[b.occ] || 2;
    cols[i] = [[0, topZ[i], mat, bi + 1]];
  }

  return {
    W,
    H,
    ground: g,
    groundLid,
    cols,
    topZ,
    targetLid: target.building >= 0 ? target.building + 1 : 0
  };
}

export function normalizeHighlightKind(kind) {
  const k = String(kind || '').toLowerCase();
  if (k === 'police' || k === 'crime') return 'crime';
  if (k === '311' || k === 'csb') return '311';
  return '';
}

function pinMatchesCategory(pin, category) {
  if (!category) return true;
  const needle = String(category).trim().toLowerCase();
  if (!needle || needle === 'everything else' || needle === 'other') return true;
  const r = pin.row || {};
  const candidates = [
    r.PLAIN_ENGLISH_NAME_FOR_PROBLEMCODE,
    r.PROBLEMCODE,
    r.NIBRSCategory,
    r.Offense,
    r.CrimeAgainst,
    r.type,
    r.cat
  ].filter(Boolean);
  for (const c of candidates) {
    const raw = String(c).toLowerCase();
    if (raw.includes(needle) || needle.includes(raw)) return true;
    const plain = callTypePlain(c).toLowerCase();
    if (plain.includes(needle) || needle.includes(plain)) return true;
  }
  return false;
}

/**
 * Bins pins into 4x4-cell columns for the Activity lens.
 * Returns renderer-ready columns [{ gx, gy, levels, color, capColor, kind, count, highlighted, dimmed }].
 */
export function binActivityPins(scene, { highlight = null } = {}) {
  if (!scene || !Array.isArray(scene.pins) || scene.pins.length === 0) return [];
  const hlKind = highlight?.kind ? normalizeHighlightKind(highlight.kind) : '';
  const hlCat = highlight?.category || '';
  const hasHighlight = Boolean(hlKind);

  const bins = new Map();
  for (const pin of scene.pins) {
    const bx = Math.floor(pin.gx / 4);
    const by = Math.floor(pin.gy / 4);
    const key = `${bx}:${by}:${pin.kind}`;
    let entry = bins.get(key);
    if (!entry) {
      entry = { bx, by, kind: pin.kind, count: 0, matchCount: 0, maxRoutes: 0 };
      bins.set(key, entry);
    }
    entry.count++;
    if (pin.kind === 'via') {
      const nr = Number(pin.row?.route_count ?? pin.row?.nroutes) || 0;
      if (nr > entry.maxRoutes) entry.maxRoutes = nr;
    }
    if (hasHighlight && pin.kind === hlKind && pinMatchesCategory(pin, hlCat)) {
      entry.matchCount++;
    }
  }

  const columns = [];
  for (const entry of bins.values()) {
    const [ox, oy] = KIND_OFFSETS[entry.kind] || [1, 1];
    const gx = Math.min(scene.W - 1, entry.bx * 4 + ox);
    const gy = Math.min(scene.H - 1, entry.by * 4 + oy);
    const palette = ACTIVITY_COLORS[entry.kind] || ACTIVITY_COLORS['311'];
    const activeCount = hasHighlight && entry.matchCount > 0 ? entry.matchCount : entry.count;
    const levels = Math.min(12, Math.max(2, Math.ceil(Math.log2(activeCount + 1)) * 2));
    const highlighted = hasHighlight && entry.matchCount > 0;
    const dimmed = hasHighlight && !highlighted;
    columns.push({
      gx,
      gy,
      levels,
      color: palette.color,
      capColor: palette.capColor,
      kind: entry.kind,
      count: entry.count,
      routeCount: entry.maxRoutes,
      highlighted,
      dimmed
    });
  }
  return columns;
}

// ---------------------------------------------------------------- Legacy Format Encoder

export function toLegacyDioramaJSON(scene, lens = 'neighborhood') {
  const { W, H, bIdx, topZ, buildings, ground, flood, target } = scene;
  const LEGACY_OCC = [0, 1, 4, 12, 9, 5, 2];
  // The legacy diorama schema only knows materials 1-12, so the era ramp is
  // re-expressed in its vocabulary: warehouse brick, red brick, limestone buff,
  // stainless -- same dark-to-light order as MATERIALS 19-22.
  const LEGACY_ERA = [2, 7, 1, 2, 9];
  const g = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    let v = ground[i];
    if (v === G_VACANT || v === G_UNKNOWN) v = G_LOT;
    if (lens === 'flood' && flood[i] >= F_HIGH && v !== G_WATER) v = G_WATER;
    // The legacy schema has no vacant-lot ground class, so keep vacant lots as the
    // turf-ish plaza tone rather than flattening them into ordinary lots.
    if (lens === 'housing' && ground[i] === G_VACANT) v = G_PLAZA;
    g[i] = v;
  }
  let rle = '';
  for (let i = 0; i < g.length;) {
    let j = i;
    while (j < g.length && g[j] === g[i]) j++;
    const run = j - i;
    rle += (run > 1 ? run : '') + String.fromCharCode(97 + g[i]);
    i = j;
  }
  const spans = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W;) {
      const i = y * W + x;
      const bi = bIdx[i];
      if (bi < 0) {
        x++;
        continue;
      }
      const b = buildings[bi];
      let mat = LEGACY_OCC[b.occ] || 2;
      if (lens === 'flood') mat = b.flood >= F_HIGH ? 6 : 9;
      else if (lens === 'housing') mat = b.vacant ? 12 : (LEGACY_ERA[b.era] || 2);
      if (bi === target.building) mat = 5;
      const z = topZ[i];
      let run = 1;
      while (x + run < W && bIdx[i + run] >= 0 && topZ[i + run] === z) {
        const b2 = buildings[bIdx[i + run]];
        let m2 = LEGACY_OCC[b2.occ] || 2;
        if (lens === 'flood') m2 = b2.flood >= F_HIGH ? 6 : 9;
        else if (lens === 'housing') m2 = b2.vacant ? 12 : (LEGACY_ERA[b2.era] || 2);
        if (bIdx[i + run] === target.building) m2 = 5;
        if (m2 !== mat) break;
        run++;
      }
      spans.push([y, x, run, z, mat]);
      x += run;
    }
  }
  return { v: 1, w: W, h: H, zm: M_PER_LEVEL, bbox: [], sources: [], ground: rle, spans, landmarks: [] };
}

// ---------------------------------------------------------------- Coverage, Summaries & Tooltips

export function countPinsByKind(pins, center = null, maxDistCells = Infinity) {
  const counts = { 311: 0, crime: 0 };
  for (const p of pins || []) {
    if (center && Number.isFinite(maxDistCells)) {
      const d = Math.hypot(p.gx - center.gx, p.gy - center.gy);
      if (d > maxDistCells) continue;
    }
    if (p.kind in counts) counts[p.kind]++;
  }
  return counts;
}

const STREET_SUFFIX_RE = new RegExp(
  `\\b(${SUBURBAN_CITIES.map(c => c.replace(/\./g, '\\.')).join('|')})\\s+(?:rd|road|dr|drive|st|street|ln|lane|ave|avenue|blvd|boulevard|pkwy|parkway|way|ct|court|pl|place|trl|trail|cir|circle|loop|hwy|highway)\\b`,
  'gi'
);

export function detectCoverage(scene, label = '', { briefingCoverage = null } = {}) {
  const rawText = String(label || '');
  const strippedText = rawText.replace(STREET_SUFFIX_RE, '');
  const textMatch = strippedText.match(SUBURBAN_RE);
  const city = textMatch ? textMatch[1] : null;

  if (briefingCoverage === 'city') {
    return { coverage: 'city', city: null };
  }
  if (briefingCoverage === 'municipal' || briefingCoverage === 'suburban') {
    return { coverage: 'suburban', city };
  }

  const pinCounts = countPinsByKind(scene?.pins);
  // City-only layers: CSB 311 requests and SLMPD crime incidents stop at the city line.
  const cityTotal = pinCounts['311'] + pinCounts.crime;
  const targetAddr = scene?.target?.building >= 0 ? scene.buildings[scene.target.building]?.addr || '' : '';
  const combined = `${strippedText} ${targetAddr.replace(STREET_SUFFIX_RE, '')}`;
  const combinedMatch = combined.match(SUBURBAN_RE);
  const matchedCity = combinedMatch ? combinedMatch[1] : null;
  const saysCity = /\bSt\.?\s*Louis\s*(?:City)?\b/i.test(rawText) && !matchedCity;

  if (matchedCity && cityTotal <= 8) {
    return { coverage: 'suburban', city: matchedCity };
  }
  if ((scene?.stats?.buildings || 0) >= 20 && cityTotal <= 4 && !saysCity) {
    return { coverage: 'suburban', city: matchedCity };
  }
  return { coverage: 'region', city: null };
}

export function buildReadyPayload(scene, label = '', { briefingCoverage = null } = {}) {
  const cov = detectCoverage(scene, label, { briefingCoverage });
  const pinCounts = countPinsByKind(scene?.pins);
  return {
    halfM: scene.halfM,
    buildings: scene.stats.buildings,
    floodHighBuildings: scene.stats.floodHighBuildings,
    pins: pinCounts,
    coverage: cov.coverage,
    suburbanCity: cov.city
  };
}

export function formatBuildingSelection(b) {
  if (!b) return null;
  return {
    occCls: b.occLabel || 'Unclassified',
    primOcc: b.prim ? humanCase(String(b.prim).replace(/_/g, ' ')) : '',
    heightFt: Math.max(1, Math.round(b.hM * M_TO_FT)),
    heightEstimated: Boolean(b.hEst),
    // Overture building footprints carry no published floor area, so this is 0
    // unless a source that does supply it is wired in.
    sqft: b.sqft || 0,
    distanceM: b.distM || 0,
    floodZone: FLOOD_ZONE_NAMES[b.flood] || 'none',
    era: ERA_NAMES[b.era] || 'Unknown',
    // LRA ownership and the rest of the composite stay out of the legend and live
    // here instead, where one building's detail has room for them.
    vacantBuilding: Boolean(b.vacant),
    address: b.addr || ''
  };
}

export function describeNeighborhoodEntity(scene, id) {
  if (!scene || !id) return null;
  if (id >= 0x10000) {
    const feat = scene.features[id - 0x10000 - 1];
    if (!feat) return null;
    if (feat.kind === 'park') {
      return {
        category: 'Park',
        title: humanCase(feat.name),
        subtitle: feat.type ? humanCase(feat.type) : 'City park & green space',
        chips: [],
        address: ''
      };
    }
    return {
      category: 'Waterway',
      title: humanCase(feat.name),
      subtitle: 'River, creek, lake, or channel',
      chips: [],
      address: ''
    };
  }

  const b = scene.buildings[id - 1];
  if (!b) return null;
  const sel = formatBuildingSelection(b);
  const heightText = sel.heightEstimated ? `~${sel.heightFt} ft est.` : `${sel.heightFt} ft`;
  const parts = [];
  if (sel.primOcc) parts.push(sel.primOcc);
  parts.push(heightText);
  if (sel.sqft > 0) parts.push(`${sel.sqft.toLocaleString('en-US')} sq ft`);
  parts.push(sel.distanceM <= 10 ? 'Your selected pin' : `${sel.distanceM} m from your pin`);

  const chips = [];
  if (sel.floodZone === 'floodway') chips.push('FEMA floodway');
  else if (sel.floodZone === 'high') chips.push('100-yr floodplain');
  else if (sel.floodZone === 'moderate') chips.push('500-yr floodplain');
  if (sel.era && sel.era !== 'Unknown') chips.push(`Built ${sel.era}`);
  if (sel.vacantBuilding) chips.push('Flagged vacant');

  return {
    category: b.name ? 'Landmark' : sel.occCls,
    stat: heightText,
    title: b.name || sel.occCls,
    subtitle: parts.join(' · '),
    chips,
    address: sel.address ? humanCase(sel.address) : '',
    gx: b.gx,
    gy: b.gy,
    gz: b.z
  };
}

export function summarizeScene(scene, lens = 'neighborhood', { radiusM = 400, coverage = 'cosa', suburbanCity = null } = {}) {
  if (!scene) return '';
  const total = scene.stats.buildings;
  // Exact, not "~": this is the scene's own known half-extent, not a GPS
  // estimate, so it does not take the formatter's default approximation tilde.
  const spanLabel = formatDistance(scene.halfM * 2, { approx: false });

  if (total === 0) {
    return `No mapped structures within ${formatDistance(600)}`;
  }

  if (lens === 'flood') {
    const high = scene.stats.floodHighBuildings;
    const tb = scene.target.building >= 0 ? scene.buildings[scene.target.building] : null;
    const yours = tb
      ? tb.flood >= F_HIGH
        ? 'yours touches it'
        : 'yours does not'
      : '';
    const base = `${high.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} buildings here touch the 100-year floodplain`;
    return yours ? `${base} · ${yours}` : base;
  }

  if (lens === 'housing') {
    const eras = scene.stats.eraBuildings || [];
    let domEra = E_UNKNOWN;
    let domN = 0;
    for (let e = 1; e < eras.length; e++) {
      if ((eras[e] || 0) > domN) {
        domN = eras[e];
        domEra = e;
      }
    }
    const vacantB = scene.stats.vacantBuildings || 0;
    const lotShare = scene.stats.buildingCells > 0
      ? Math.round((scene.stats.vacantLotCells / (scene.stats.vacantLotCells + scene.stats.buildingCells)) * 100)
      : 0;
    const parts = [];
    if (domN > 0) {
      parts.push(`Mostly ${ERA_NAMES[domEra]} construction (${domN.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} buildings)`);
    }
    else {
      parts.push(`${total.toLocaleString('en-US')} buildings in this ${spanLabel} view, construction year unrecorded`);
    }
    if (vacantB > 0) {
      parts.push(`${vacantB.toLocaleString('en-US')} flagged vacant`);
    }
    if (lotShare >= 5) {
      parts.push(`${lotShare}% of built-up ground is vacant lots`);
    }
    return parts.join(' · ');
  }

  if (lens === 'activity') {
    const rCells = Math.min(scene.halfM - 20, radiusM) / scene.cell;
    const counts = countPinsByKind(scene.pins, scene.target, rCells);
    if (coverage === 'suburban') {
      const place = suburbanCity || 'this community';
      // CSB 311 and SLMPD crime are city-only datasets; county municipalities run their own.
      return `City service-request and crime records stop at the city line; county, state, and federal layers still apply in ${place}`;
    }
    const near311 = scene.pins.filter(p => {
      if (p.kind !== '311') return false;
      return Math.hypot(p.gx - scene.target.gx, p.gy - scene.target.gy) <= rCells;
    });
    const topMap = new Map();
    for (const p of near311) {
      const t = p.row?.PLAIN_ENGLISH_NAME_FOR_PROBLEMCODE || p.row?.PROBLEMCODE;
      if (t) topMap.set(t, (topMap.get(t) || 0) + 1);
    }
    let topType = '';
    let topCount = 0;
    for (const [k, v] of topMap.entries()) {
      if (v > topCount) {
        topType = k;
        topCount = v;
      }
    }
    const base = `${counts['311'].toLocaleString('en-US')} city service requests in 2 years within ¼ mi`;
    return topType ? `${base} · most common: ${callTypePlain(topType)}` : base;
  }

  // Neighborhood lens takeaway
  const primCounts = new Map();
  let maxFt = 0;
  for (const b of scene.buildings) {
    const key = b.prim || b.occLabel || 'Mixed';
    primCounts.set(key, (primCounts.get(key) || 0) + 1);
    const ft = Math.round(b.hM * M_TO_FT);
    if (ft > maxFt) maxFt = ft;
  }
  let dom = 'mixed buildings';
  let domN = 0;
  for (const [k, v] of primCounts.entries()) {
    if (v > domN) {
      domN = v;
      dom = k;
    }
  }
  const domLabel =
    /^(?:house|detached|semidetached|bungalow|residential)/i.test(dom) ? 'Mostly single-family homes'
    : /^(?:apartments|terrace|dormitory)/i.test(dom) ? 'Mostly flats and apartment buildings'
    : /^(?:retail|supermarket|commercial|office|kiosk)/i.test(dom) ? 'Mostly commercial buildings'
    : /^(?:industrial|warehouse|factory)/i.test(dom) ? 'Mostly industrial buildings'
    : /^(?:garage|garages|shed|carport|outbuilding)/i.test(dom) ? 'Mostly garages and outbuildings'
    : `Mostly ${dom.toLowerCase()}`;

  return `${domLabel} · ${total.toLocaleString('en-US')} buildings in this ${spanLabel} view · tallest ${maxFt.toLocaleString('en-US')} ft`;
}

// ---------------------------------------------------------------- Live Orchestrator

function withTimeout(promise, ms, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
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

function mapRawToVoxelRows(res) {
  const pt = r => ({ ...r, x: r.bbox.xmin, y: r.bbox.ymin });
  return {
    buildings: (res.buildings?.rows || []).map(r => ({
      id: r.id ?? r.building_id,
      occ: r.subtype,
      prim: r.class,
      addr: '',
      h: r.height ?? null,
      floors: r.num_floors ?? null,
      wkb: r.geometry
    })),
    parcels: res.parcels?.rows?.map(r => ({
      lu: parcelLandUseFromZoning(r.Zoning, r.VacantLot),
      era: eraOfYear(r.FirstYearBuilt),
      addr: r.SITEADDR,
      wkb: r.geometry
    })),
    flood: res.flood?.rows,
    vacancy: res.vacancy?.rows,
    water: res.water?.rows?.map(r => ({
      names: r.names,
      subtype: r.subtype,
      wkb: r.geometry
    })),
    parks: res.parks?.rows,
    calls311: res.calls311?.rows?.map(pt),
    crime: res.crime?.rows?.map(pt)
  };
}

export function fetchNeighborhoodLayers(lon, lat, {
  bytesByKey = null,
  signal = null,
  now = new Date()
} = {}) {
  const bytes = resolveBytesByKey(bytesByKey);
  const pqUrl = k => `${NB_BASE}/${NB_PATHS[k]}`;
  const pmUrl = k => pqUrl(k).replace(/\.parquet$/, '.pmtiles');

  const proj = projectPoint(lon, lat);
  const win = nbWindow(lon, lat, proj.x26915, proj.y26915, 600);
  // Activity pins show the last two years so a block reads as "lived in", not archival.
  const sinceActivityMs = now.getTime() - 730 * 864e5;

  const timed = async (k, p) => {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      const r = await p;
      const ms = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
      return [k, { ...r, ms, err: null }];
    } catch (e) {
      const ms = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
      return [k, { rows: [], ms, err: String(e?.message || e).slice(0, 200) }];
    }
  };

  const tier1 = timed(
    'buildings',
    withTimeout(
      queryParquetBBox(pqUrl('buildings'), bytes.buildings, win.g, [
        'id', 'subtype', 'class', 'height', 'num_floors', 'geometry'
      ], { signal }),
      // Generous on purpose. The inherited 4 s budget tripped on real slow-but-
      // succeeding loads: the briefing fires dozens of concurrent range reads
      // at data.source.coop (which Cloudflare serves uncached), so on a slow
      // connection every individual read crawls and 10-20 s buildings loads
      // are real. The component's status chip owns the waiting-room copy
      // (switching to a "still building" note after a few seconds), so this
      // timeout exists only to end the spinner on a truly hung host.
      60000,
      'buildings'
    )
  );

  const sinceFilter = field => res => ({
    ...res,
    rows: (res.rows || []).filter(r => {
      const raw = r[field];
      if (!raw) return true;
      const ts = raw instanceof Date ? raw.getTime() : Date.parse(String(raw));
      return !Number.isFinite(ts) || ts >= sinceActivityMs;
    })
  });

  const sharedOpts = { bytesByKey: bytes, signal };
  const tier2 = [
    timed('parcels', queryParquetBBox(pqUrl('parcels'), bytes.parcels, win.g, ['Zoning', 'VacantLot', 'FirstYearBuilt', 'SITEADDR', 'geometry'], { signal })),
    timed('flood', queryPMTilesBBox(pmUrl('flood'), win.g, { signal })),
    timed('vacancy', queryPMTilesBBox(pmUrl('vacancy'), win.g, { signal })),
    // No local .pmtiles for this layer (see NB_PATHS.water) -- read the GeoParquet instead.
    timed('water', queryParquetBBox(pqUrl('water'), bytes.water, win.g, ['names', 'subtype', 'class', 'geometry'], { signal })),
    timed('parks', queryPMTilesBBox(pmUrl('parks'), win.g, { signal })),
    timed('calls311', querySharedNeighborhoodParquet('calls311', lon, lat, sharedOpts).then(sinceFilter('DATETIMEINIT'))),
    timed('crime', querySharedNeighborhoodParquet('crime', lon, lat, sharedOpts).then(sinceFilter('IncidentDate')))
  ];

  return { tier1, tier2, win };
}

/**
 * Full 2-tier progressive neighborhood load:
 * - Tier 1 (Overture buildings) triggers onFirstPaint() as soon as ready
 * - Tier 2 (city parcels, floodplain, Overture water, city parks, CSB 311 requests,
 *   SLMPD crime incidents) resolves the full scene
 *
 * Any tier-2 layer that fails is reported in `unavailable` rather than thrown, so the
 * caller hides the affected lens instead of losing the whole diorama.
 *
 * Always reads from NB_BASE (the City of St. Louis mirror) -- see AGENTS.md "Data wiring".
 */
export async function loadNeighborhood3d(center, {
  label = '',
  briefingCoverage = null,
  bytesByKey = null,
  landmarks = [],
  signal = null,
  onFirstPaint = null
} = {}) {
  const lon = Number(center?.lon);
  const lat = Number(center?.lat);
  if (!isInStLouisCity(lon, lat)) {
    return { outOfBounds: true, scene: null, ready: null, unavailable: {} };
  }

  const isAborted = () => Boolean(signal?.aborted);
  const projMetric = (lo, la) => {
    const p = projectPoint(lo, la);
    return [p.x26915, p.y26915];
  };
  const voxOpts = { lon, lat, projMetric, landmarks };

  const { tier1, tier2 } = fetchNeighborhoodLayers(lon, lat, { bytesByKey, signal });
  const [, bRes] = await tier1;
  if (isAborted()) return { aborted: true, scene: null, ready: null, unavailable: {} };
  if (bRes.err) {
    throw new Error(bRes.err);
  }

  const firstRows = mapRawToVoxelRows({ buildings: bRes });
  const firstScene = voxelizeNeighborhood(firstRows, voxOpts);
  if (typeof onFirstPaint === 'function') {
    onFirstPaint(firstScene);
  }

  const tier2Entries = await Promise.all(tier2);
  if (isAborted()) return { aborted: true, scene: null, ready: null, unavailable: {} };

  const res = { buildings: bRes, ...Object.fromEntries(tier2Entries) };
  const unavailable = {};
  for (const [k, v] of Object.entries(res)) {
    if (v.err) unavailable[k] = v.err;
  }

  const fullRows = mapRawToVoxelRows(res);
  const fullScene = voxelizeNeighborhood(fullRows, voxOpts);
  const ready = buildReadyPayload(fullScene, label, { briefingCoverage });

  return {
    outOfBounds: false,
    aborted: false,
    scene: fullScene,
    ready,
    unavailable
  };
}
