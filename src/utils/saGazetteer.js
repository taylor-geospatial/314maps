// Cloud-native STAC Gazetteer v1.0.0 client over plain HTTP Range requests (hyparquet).
//
// Zero external geocoding APIs, zero API keys, zero server:
// - Reads STAC collection.json (~2 KB) + Parquet footer (~51 KB) once per session.
// - Binary-searches row-group min/max statistics on `name_norm` (byte-wise UTF-8 ascending).
// - Range-fetches only the 1-2 matching 4,096-row groups (~115 KB) with an in-memory LRU cache.

const MAX_CACHED_ROW_GROUPS = 24;
const DEFAULT_COLUMNS = ['name', 'name_norm', 'level', 'feature_id', 'bbox', 'parent_name', 'class'];

const USPS_ABBREV = Object.freeze({
  alley: 'aly',
  avenue: 'ave',
  boulevard: 'blvd',
  circle: 'cir',
  court: 'ct',
  cove: 'cv',
  crossing: 'xing',
  drive: 'dr',
  expressway: 'expy',
  freeway: 'fwy',
  highway: 'hwy',
  lane: 'ln',
  loop: 'loop',
  parkway: 'pkwy',
  pass: 'pass',
  place: 'pl',
  plaza: 'plz',
  point: 'pt',
  road: 'rd',
  route: 'rte',
  square: 'sq',
  street: 'st',
  terrace: 'ter',
  trace: 'trce',
  trail: 'trl',
  way: 'way',
  north: 'n',
  south: 's',
  east: 'e',
  west: 'w',
  northeast: 'ne',
  northwest: 'nw',
  southeast: 'se',
  southwest: 'sw'
});

const textEncoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
const textDecoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;

/**
 * Exact stac-gazetteer `nfd-strip-marks-lower/1` normalization.
 * NFD -> strip combining marks (\p{M}) -> lowercase -> keep [\p{L}\p{N} '-] -> collapse spaces -> trim.
 */
export function normalizeGazetteerQuery(text) {
  if (typeof text !== 'string') {
    return '';
  }
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N} '-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Byte-wise UTF-8 string comparison matching Parquet BYTE_ARRAY / POSIX sort order.
 * Uses a zero-allocation ASCII fast-path for common Latin street names.
 */
export function utf8Compare(a, b) {
  if (a === b) {
    return 0;
  }
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const ca = a.charCodeAt(i);
    const cb = b.charCodeAt(i);
    if (ca >= 0x80 || cb >= 0x80) {
      if (textEncoder) {
        const ba = textEncoder.encode(a);
        const bb = textEncoder.encode(b);
        const blen = Math.min(ba.length, bb.length);
        for (let j = 0; j < blen; j++) {
          if (ba[j] !== bb[j]) {
            return ba[j] - bb[j];
          }
        }
        return ba.length - bb.length;
      }
      return ca - cb;
    }
    if (ca !== cb) {
      return ca - cb;
    }
  }
  return a.length - b.length;
}

/**
 * Build up to 2 normalized prefix variants for USPS street suffix / directional tolerance
 * (e.g. "1040 mexico boulevard" -> ["1040 mexico boulevard", "1040 mexico blvd"],
 *  "1001 east elizabeth street" -> ["1001 east elizabeth street", "1001 e elizabeth st"]).
 */
export function expandAddressVariants(normQuery) {
  if (!normQuery) {
    return [];
  }
  const tokens = normQuery.split(' ');
  const out = [normQuery];

  const abbrevTokens = tokens.map((tok, idx) => {
    if (idx === 0 && /^\d+$/.test(tok)) {
      return tok;
    }
    return USPS_ABBREV[tok] || tok;
  });
  const abbrev = abbrevTokens.join(' ');
  if (abbrev !== normQuery) {
    out.push(abbrev);
  }

  if (out.length < 2 && tokens.includes('plz')) {
    const expanded = tokens.map(t => (t === 'plz' ? 'plaza' : t)).join(' ');
    if (expanded !== normQuery) {
      out.push(expanded);
    }
  }

  return out;
}

function decodeStatString(raw) {
  if (typeof raw === 'string') {
    return raw;
  }
  if (raw instanceof Uint8Array && textDecoder) {
    return textDecoder.decode(raw);
  }
  if (raw && typeof raw === 'object' && ArrayBuffer.isView(raw) && textDecoder) {
    return textDecoder.decode(new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength));
  }
  return raw == null ? '' : String(raw);
}

function prefixUpperBound(prefix) {
  return `${prefix}\u{10FFFF}`;
}

/**
 * Binary-search ascending row-group [min, max] bounds for a prefix.
 * Returns at most `maxGroups` overlapping row-group descriptors.
 */
export function findMatchingRowGroups(rowGroups, prefix, maxGroups = 2) {
  if (!Array.isArray(rowGroups) || rowGroups.length === 0 || !prefix) {
    return [];
  }
  const hiBound = prefixUpperBound(prefix);

  let lo = 0;
  let hi = rowGroups.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (utf8Compare(rowGroups[mid].max, prefix) < 0) {
      lo = mid + 1;
    }
    else {
      hi = mid;
    }
  }

  const matched = [];
  for (let i = lo; i < rowGroups.length && matched.length < maxGroups; i++) {
    const rg = rowGroups[i];
    if (utf8Compare(rg.min, hiBound) > 0) {
      break;
    }
    if (utf8Compare(rg.max, prefix) >= 0) {
      matched.push(rg);
    }
  }
  return matched;
}

const UNIT_RE = /\b(unit|apt|suite|ste|bldg|lot|trlr|spc|rm|#)\b/i;
const ZIP_RE = /\b(78\d{3})\b/;

/**
 * Binary-search a decoded sorted row group for rows matching `prefix` + token filters.
 */
export function searchSortedRows(rows, prefix, allTokens, limit = 6) {
  if (!Array.isArray(rows) || rows.length === 0 || !prefix) {
    return [];
  }

  let lo = 0;
  let hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (utf8Compare(rows[mid].name_norm || '', prefix) < 0) {
      lo = mid + 1;
    }
    else {
      hi = mid;
    }
  }

  const hits = [];
  const scanCap = Math.min(rows.length, lo + 256);
  for (let i = lo; i < scanCap; i++) {
    const row = rows[i];
    const norm = row.name_norm || '';
    if (!norm.startsWith(prefix)) {
      break;
    }
    if (allTokens.length > 1) {
      const haystack = `${norm} ${normalizeGazetteerQuery(row.parent_name || '')}`;
      if (!allTokens.every(t => haystack.includes(t))) {
        continue;
      }
    }
    hits.push(row);
    if (hits.length >= limit * 6) {
      break;
    }
  }
  return hits;
}

function scoreRow(row, fullQueryNorm, startsWithNumber) {
  const norm = row.name_norm || '';
  const lvl = Number(row.level ?? 3);
  let score = 0;

  if (norm === fullQueryNorm) {
    score += 1000;
  }
  else if (norm.startsWith(`${fullQueryNorm} `) || norm.startsWith(`${fullQueryNorm},`)) {
    score += 700;
  }
  else if (norm.startsWith(fullQueryNorm)) {
    score += 500;
  }
  else {
    score += 300;
  }

  if (startsWithNumber) {
    if (lvl === 3) {
      score += 120;
    }
    if (!UNIT_RE.test(row.name || '')) {
      score += 60;
    }
  }
  else {
    if (lvl === 0) {
      score += 160;
    }
    else if (lvl === 1) {
      score += 120;
    }
    else if (lvl === 2) {
      score += 80;
    }
  }

  score -= Math.min(40, (row.name || '').length * 0.25);
  return score;
}

function extractZip(text) {
  const m = ZIP_RE.exec(String(text || ''));
  return m ? m[1] : null;
}

function formatGazetteerHit(row, kindLabelFn) {
  const bboxObj = row.bbox;
  const xmin = Number(bboxObj?.xmin);
  const ymin = Number(bboxObj?.ymin);
  const xmax = Number(bboxObj?.xmax);
  const ymax = Number(bboxObj?.ymax);
  if (!Number.isFinite(xmin) || !Number.isFinite(ymin) || !Number.isFinite(xmax) || !Number.isFinite(ymax)) {
    return null;
  }
  const lon = (xmin + xmax) / 2;
  const lat = (ymin + ymax) / 2;
  const kind = String(row.class || (Number(row.level) === 3 ? 'address' : 'place'));
  const label = String(row.name || '').trim();
  const subtitle = String(row.parent_name || '').trim();
  return {
    kind,
    kindLabel: kindLabelFn ? kindLabelFn(kind) : kind,
    label,
    subtitle: label.toLowerCase().includes(subtitle.toLowerCase()) ? '' : subtitle,
    id: row.feature_id || null,
    lon,
    lat,
    bbox: [xmin, ymin, xmax, ymax],
    postal: extractZip(label) || extractZip(subtitle),
    source: 'gazetteer'
  };
}

const states = new Map();

function getState(collectionUrl) {
  let state = states.get(collectionUrl);
  if (!state) {
    state = {
      collectionUrl,
      initPromise: null,
      ready: null,
      rgCache: new Map(),
      rgInFlight: new Map()
    };
    states.set(collectionUrl, state);
  }
  return state;
}

export function __resetGazetteerCache() {
  states.clear();
}

function extractRowGroupsFromMetadata(metadata) {
  const rowGroups = [];
  let rowStart = 0;
  const rawGroups = metadata?.row_groups || [];
  for (let i = 0; i < rawGroups.length; i++) {
    const rg = rawGroups[i];
    const numRows = Number(rg.num_rows || 0);
    const nameNormCol = (rg.columns || []).find(c => {
      const path = c?.meta_data?.path_in_schema;
      return Array.isArray(path) && path.length === 1 && path[0] === 'name_norm';
    });
    const stats = nameNormCol?.meta_data?.statistics;
    const rawMin = stats?.min_value ?? stats?.min;
    const rawMax = stats?.max_value ?? stats?.max;
    rowGroups.push({
      index: i,
      rowStart,
      rowEnd: rowStart + numRows,
      min: decodeStatString(rawMin),
      max: decodeStatString(rawMax)
    });
    rowStart += numRows;
  }
  return rowGroups;
}

export function warmGazetteer(collectionUrl) {
  if (!collectionUrl) {
    return Promise.resolve(null);
  }
  const state = getState(collectionUrl);
  if (state.ready) {
    return Promise.resolve(state.ready);
  }
  if (state.initPromise) {
    return state.initPromise;
  }

  state.initPromise = (async () => {
    const [{ asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects }, { compressors }, colRes] = await Promise.all([
      import('hyparquet'),
      import('hyparquet-compressors'),
      fetch(collectionUrl)
    ]);

    if (!colRes.ok) {
      throw new Error(`Gazetteer collection HTTP ${colRes.status}`);
    }
    const collection = await colRes.json();
    const assets = collection?.assets || {};
    const indexAsset = Object.values(assets).find(
      a => Array.isArray(a?.roles) && a.roles.includes('gazetteer-index')
    ) || assets.data;
    if (!indexAsset?.href) {
      throw new Error('Gazetteer collection missing gazetteer-index asset');
    }

    const parquetUrl = new URL(indexAsset.href, collectionUrl).toString();
    const byteLength = Number(indexAsset['file:size']);
    const footerBytes = Number(indexAsset['gazetteer:footer_metadata_bytes']);

    const file = await asyncBufferFromUrl({
      url: parquetUrl,
      ...(Number.isFinite(byteLength) && byteLength > 0 ? { byteLength } : {})
    });
    const metadata = await parquetMetadataAsync(file, {
      ...(Number.isFinite(footerBytes) && footerBytes > 0 ? { initialFetchSize: footerBytes } : {})
    });
    const rowGroups = extractRowGroupsFromMetadata(metadata);

    const ready = {
      file,
      metadata,
      compressors,
      parquetReadObjects,
      rowGroups,
      parquetUrl
    };
    state.ready = ready;
    return ready;
  })().catch(() => {
    state.initPromise = null;
    return null;
  });

  return state.initPromise;
}

export function hasCachedRowGroup(collectionUrl, query) {
  const state = states.get(collectionUrl);
  if (!state?.ready) {
    return false;
  }
  const norm = normalizeGazetteerQuery(query);
  if (norm.length < 2) {
    return false;
  }
  const prefix = norm.split(' ').slice(0, 2).join(' ');
  const rgs = findMatchingRowGroups(state.ready.rowGroups, prefix, 1);
  return rgs.length > 0 && state.rgCache.has(rgs[0].index);
}

async function readRowGroupCached(state, rg) {
  if (state.rgCache.has(rg.index)) {
    const cached = state.rgCache.get(rg.index);
    state.rgCache.delete(rg.index);
    state.rgCache.set(rg.index, cached);
    return cached;
  }
  if (state.rgInFlight.has(rg.index)) {
    return state.rgInFlight.get(rg.index);
  }

  const { file, metadata, compressors, parquetReadObjects } = state.ready;
  const promise = parquetReadObjects({
    file,
    metadata,
    compressors,
    columns: DEFAULT_COLUMNS,
    rowStart: rg.rowStart,
    rowEnd: rg.rowEnd
  })
    .then(rows => {
      state.rgInFlight.delete(rg.index);
      if (state.rgCache.size >= MAX_CACHED_ROW_GROUPS) {
        const oldestKey = state.rgCache.keys().next().value;
        state.rgCache.delete(oldestKey);
      }
      state.rgCache.set(rg.index, rows);
      return rows;
    })
    .catch(err => {
      state.rgInFlight.delete(rg.index);
      throw err;
    });

  state.rgInFlight.set(rg.index, promise);
  return promise;
}

export async function queryGazetteer(
  query,
  {
    collectionUrl,
    limit = 5,
    signal = undefined,
    boundsCheck = null,
    kindLabelFn = null
  } = {}
) {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  const rawNorm = normalizeGazetteerQuery(query);
  if (rawNorm.length < 2 || !collectionUrl) {
    return [];
  }

  const ready = await warmGazetteer(collectionUrl);
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  if (!ready) {
    return [];
  }

  const state = getState(collectionUrl);
  const variants = expandAddressVariants(rawNorm);
  const startsWithNumber = /^\d+\b/.test(rawNorm);
  const candidateRows = [];

  for (const variant of variants) {
    const tokens = variant.split(' ').filter(Boolean);
    const prefixAttempts = [variant];
    if (tokens.length >= 3) {
      prefixAttempts.push(tokens.slice(0, 2).join(' '));
    }

    for (const prefix of prefixAttempts) {
      const rgs = findMatchingRowGroups(ready.rowGroups, prefix, 2);
      if (rgs.length === 0) {
        continue;
      }
      const batches = await Promise.all(rgs.map(rg => readRowGroupCached(state, rg)));
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      for (const rows of batches) {
        const matched = searchSortedRows(rows, prefix, tokens, limit);
        for (const r of matched) {
          candidateRows.push(r);
        }
      }
      if (candidateRows.length >= limit) {
        break;
      }
    }
    if (candidateRows.length >= limit) {
      break;
    }
  }

  if (candidateRows.length === 0) {
    return [];
  }

  const scored = [];
  for (const row of candidateRows) {
    const formatted = formatGazetteerHit(row, kindLabelFn);
    if (!formatted) {
      continue;
    }
    if (boundsCheck && !boundsCheck(formatted.lon, formatted.lat)) {
      continue;
    }
    scored.push({
      score: scoreRow(row, variants[0], startsWithNumber),
      item: formatted
    });
  }

  scored.sort((a, b) => (b.score - a.score) || a.item.label.localeCompare(b.item.label, 'en'));

  const seen = new Set();
  const out = [];
  for (const { item } of scored) {
    const dedupeKey = `${item.label.toLowerCase()}|${item.lon.toFixed(4)}|${item.lat.toFixed(4)}`;
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);
    out.push(item);
    if (out.length >= limit) {
      break;
    }
  }
  return out;
}
