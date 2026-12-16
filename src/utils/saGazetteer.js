// Cloud-native STAC Gazetteer v1.0.0 client over plain HTTP Range requests (hyparquet).
//
// Zero external geocoding APIs, zero API keys, zero server:
// - Reads STAC collection.json (~2 KB) + Parquet footer (~51 KB) once per session.
// - Binary-searches row-group min/max statistics on `name_norm` (byte-wise UTF-8 ascending).
// - Range-fetches only the 1-2 matching 4,096-row groups (~115 KB) with an in-memory LRU cache.

const MAX_CACHED_ROW_GROUPS = 24;
const DEFAULT_COLUMNS = ['name', 'name_norm', 'level', 'feature_id', 'bbox', 'parent_name', 'class'];

// ---------------------------------------------------------------------------
// Deployment configuration.
//
// Everything region-specific or tunable about matching lives in this one block,
// as plain frozen constants, and every matching rule below is a small pure
// function that takes its inputs explicitly. That is deliberate: the same engine
// is being upstreamed to `@cngeo/geocoder-core`, where these values arrive from
// the gazetteer spec's own config rather than from source. Keep new knobs here
// (not inline in the orchestration) so the port stays a mechanical lift.
// ---------------------------------------------------------------------------

/**
 * Row-group budget for the miss-retry paths (range interpolation, directional
 * retry, suffix relaxation). A retry must stay a bounded extra probe, never a
 * scan of the index: each path binary-searches row-group statistics exactly as
 * the primary path does and may read at most this many *uncached* groups.
 */
export const FALLBACK_ROW_GROUP_BUDGET = 8;

/**
 * Row groups a single range-interpolation probe may claim from that budget, and
 * how many it reads at a time. The probe reads a pair, scans it, and stops as
 * soon as a block matches -- so the common case (the block sits in the group
 * next to the queried number) costs one read, and only a far-below block pays
 * for the rest.
 */
export const RANGE_PROBE_MAX_GROUPS = 6;
export const RANGE_PROBE_CHUNK = 2;

/**
 * How far below the queried number a block's low may start. The published city
 * ranges have a median width of 2 and a 99th percentile of 78, and a few cross
 * their hundred-block ("4191-4213"), so the probe considers lows down to
 * N - RANGE_LOW_SPAN. Widening this costs only row-group statistics comparisons,
 * never extra I/O: the probe still reads at most RANGE_PROBE_MAX_GROUPS groups.
 */
export const RANGE_LOW_SPAN = 150;

/** Rows a bounded in-group window scan may visit (one 4,096-row group). */
export const RANGE_SCAN_CAP = 4096;

/**
 * Postal codes recognised in a hit's label or parent name, for the `postal`
 * field the briefing and share URLs read. St. Louis city and county ZIPs are
 * 63xxx.
 *
 * This arrived from the 956maps/210maps lineage as `/\b(78\d{3})\b/` (Cameron
 * County, TX) and was never re-pointed, so every gazetteer hit in St. Louis
 * shipped with `postal: null` -- a silent display defect rather than a crash,
 * which is why it survived the rebrand. It is a constant here, and only for
 * now: the `@cngeo/geocoder-core` port takes the postal pattern from the
 * gazetteer spec's own config alongside the region bounds, so a deployment
 * stops carrying a regional regex in source at all.
 */
export const POSTAL_CODE_RE = /\b(63\d{3})\b/;

/**
 * Directionals retried, in order, when a street name misses without one. Many
 * St. Louis streets exist only as a directional pair (N/S Skinker Blvd), and
 * every hit found this way is offered as its own suggestion rather than guessed
 * between.
 */
export const DIRECTIONAL_PREFIXES = Object.freeze(['n', 's', 'e', 'w']);

/** Tokens that already stand in for a directional, spelled or abbreviated. */
export const DIRECTIONAL_TOKENS = Object.freeze(new Set([
  'n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw',
  'north', 'south', 'east', 'west',
  'northeast', 'northwest', 'southeast', 'southwest'
]));

/**
 * Leading-word honorifics folded in both directions when they lead a street
 * name. The published index spells these inconsistently ("St Louis Ave" and
 * "Saint Louis Cemetery" both occur), and visitors type both.
 */
export const HONORIFIC_FOLDS = Object.freeze({
  saint: 'st',
  st: 'saint'
});

/**
 * Match classes, weakest last. Hits carry `match` + `confidence` so callers can
 * tell an exact row from an interpolated point or a did-you-mean suggestion.
 * Only `exact` is produced when the primary prefix search finds anything.
 */
export const MATCH_CONFIDENCE = Object.freeze({
  exact: 1,
  range: 0.72,
  rangeOffParity: 0.45,
  directional: 0.6,
  suffix: 0.4
});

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

/**
 * Street-type suffix tokens, spelled and abbreviated, derived from the one
 * USPS table above so the two cannot drift. Directionals are excluded: they are
 * not suffixes and must never be dropped from a query.
 */
export const STREET_SUFFIX_TOKENS = Object.freeze(new Set(
  Object.entries(USPS_ABBREV)
    .filter(([spelled, abbrev]) => !DIRECTIONAL_TOKENS.has(spelled) && !DIRECTIONAL_TOKENS.has(abbrev))
    .flatMap(([spelled, abbrev]) => [spelled, abbrev])
));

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

/** Index of the first token of the street name (past any house number). */
function streetNameStart(tokens) {
  return tokens.length > 0 && /^\d+$/.test(tokens[0]) ? 1 : 0;
}

/** Apply USPS suffix/directional abbreviation, leaving a leading number alone. */
function abbreviateTokens(tokens) {
  return tokens.map((tok, idx) => {
    if (idx === 0 && /^\d+$/.test(tok)) {
      return tok;
    }
    return USPS_ABBREV[tok] || tok;
  });
}

/**
 * Fold a leading-word honorific between its spelled and abbreviated forms:
 * "4608 saint louis ave" <-> "4608 st louis ave". Returns null when the query
 * has no honorific to fold.
 *
 * Position-aware on purpose. "st" is both the honorific *Saint* and the USPS
 * abbreviation for *Street*, and the two occupy opposite ends of an address, so
 * only a token that LEADS the street name and is followed by another word is
 * read as an honorific. "826 Pine St" keeps its trailing suffix, and the fold is
 * applied to the raw normalized query only -- never to the abbreviated variant,
 * where a spelled "Street" has already become "st" and would otherwise fold back
 * out as "Saint" ("street car row" -> "st car row" -/-> "saint car row").
 */
export function foldHonorific(normQuery) {
  const tokens = (normQuery || '').split(' ').filter(Boolean);
  const start = streetNameStart(tokens);
  if (tokens.length <= start + 1) {
    return null;
  }
  const head = tokens[start];
  const folded = HONORIFIC_FOLDS[head];
  if (!folded) {
    return null;
  }
  const out = tokens.slice();
  out[start] = folded;
  return out.join(' ');
}

/**
 * Variants with a directional inserted at the head of the street name:
 * "skinker blvd" -> ["n skinker blvd", "s skinker blvd", ...], and
 * "2903 spring ave" -> ["2903 n spring ave", ...].
 * Returns [] when the street name already carries a directional, so a query
 * that was already specific is never re-qualified.
 */
export function directionalVariants(normQuery, directionals = DIRECTIONAL_PREFIXES) {
  const tokens = (normQuery || '').split(' ').filter(Boolean);
  const start = streetNameStart(tokens);
  if (tokens.length <= start || DIRECTIONAL_TOKENS.has(tokens[start])) {
    return [];
  }
  return directionals.map(dir => [...tokens.slice(0, start), dir, ...tokens.slice(start)].join(' '));
}

/**
 * Prefix for a suffix-relaxed retry: drop the trailing street-type suffix, so
 * "page ave" -> "page" and "4100 delmar blvd" -> "4100 delmar", letting the
 * prefix search find the street whatever suffix it was published with.
 * Returns null when there is no trailing suffix to drop, or when dropping it
 * would leave nothing but a house number.
 */
export function suffixRelaxedPrefix(normQuery) {
  const tokens = (normQuery || '').split(' ').filter(Boolean);
  if (tokens.length < 2 || !STREET_SUFFIX_TOKENS.has(tokens[tokens.length - 1])) {
    return null;
  }
  const kept = tokens.slice(0, -1);
  return kept.length > streetNameStart(tokens) ? kept.join(' ') : null;
}

/**
 * Build the normalized prefix variants to search, in preference order: the
 * query as typed, its USPS suffix/directional abbreviation, and -- when the
 * street name leads with Saint/St -- the honorific fold of each
 * (e.g. "1040 mexico boulevard" -> ["1040 mexico boulevard", "1040 mexico blvd"],
 *  "4608 saint louis avenue" -> [..., "4608 st louis avenue", "4608 st louis ave"]).
 */
export function expandAddressVariants(normQuery) {
  if (!normQuery) {
    return [];
  }
  const tokens = normQuery.split(' ');
  const out = [normQuery];
  const push = value => {
    if (value && !out.includes(value)) {
      out.push(value);
    }
  };

  push(abbreviateTokens(tokens).join(' '));

  const honorific = foldHonorific(normQuery);
  if (honorific) {
    push(honorific);
    push(abbreviateTokens(honorific.split(' ')).join(' '));
  }

  if (out.length < 2 && tokens.includes('plz')) {
    push(tokens.map(t => (t === 'plz' ? 'plaza' : t)).join(' '));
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

const RANGE_ROW_RE = /^(\d+)-(\d+)\s+(.+)$/;
const LEADING_NUMBER_RE = /^(\d+)\s+(.+)$/;

/**
 * Split "3835 park ave" into its house number and street part.
 * Returns null for queries that do not lead with a number.
 */
export function splitLeadingNumber(normQuery) {
  const m = LEADING_NUMBER_RE.exec(normQuery || '');
  if (!m) {
    return null;
  }
  const number = Number(m[1]);
  if (!Number.isFinite(number)) {
    return null;
  }
  return { number, digits: m[1], streetPart: m[2] };
}

/**
 * Parse a gazetteer range row's `name_norm` ("3801-3869 park ave st louis mo
 * 63110") into its block bounds plus the street remainder. A handful of rows
 * are published high-first, so the bounds are normalized low <= high.
 */
export function parseRangeRow(nameNorm) {
  const m = RANGE_ROW_RE.exec(nameNorm || '');
  if (!m) {
    return null;
  }
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    return null;
  }
  return { low: Math.min(a, b), high: Math.max(a, b), rest: m[3] };
}

/** Is `number` inside this block's address range? */
export function rangeContains(range, number) {
  return Boolean(range) && Number.isFinite(number) && number >= range.low && number <= range.high;
}

/**
 * City address ranges are same-parity blocks: 16,454 of the 16,476 published
 * city range rows carry a low and high of the same parity (odd side / even side
 * of the street), and every mid-range probe in the geocoder audit shares its
 * block's parity. So parity is real signal — but not a hard gate: a block whose
 * own bounds are mixed parity carries no signal at all, and a parity-crossing
 * number that still falls inside the range is accepted at lower confidence
 * rather than dropped.
 */
export function rangeParityMatch(range, number) {
  if (!range) {
    return false;
  }
  if (range.low % 2 !== range.high % 2) {
    return true;
  }
  return number % 2 === range.low % 2;
}

/**
 * Does a range row's street remainder answer the queried street part?
 * Accepts either side being the longer string (the query may or may not carry
 * the city/ZIP tail the row does) and, failing that, a same-first-token
 * token-subset match.
 */
export function streetPartMatches(rest, streetPart) {
  if (!rest || !streetPart) {
    return false;
  }
  if (rest.startsWith(streetPart) || streetPart.startsWith(rest)) {
    return true;
  }
  const tokens = streetPart.split(' ').filter(Boolean);
  if (tokens.length === 0 || (!rest.startsWith(`${tokens[0]} `) && rest !== tokens[0])) {
    return false;
  }
  return tokens.every(t => rest.includes(t));
}

/**
 * The index positions to probe for the block that contains `digits`.
 *
 * A range row sorts under its own low ("3801-3869 park ave"), not under the
 * number the visitor typed, and "<low>-" sorts immediately after the exact rows
 * for that same low. So the probe walks candidate lows downward from the
 * queried number and asks the row-group statistics where each would sit;
 * nearest-below first, because that is where the block almost always is.
 * Numeric order and byte order diverge across digit lengths ("123-145" sorts
 * among the 1230s), which is exactly why this probes per candidate low instead
 * of taking one lexicographic window.
 */
export function rangeProbePrefixes(digits, span = RANGE_LOW_SPAN) {
  const number = Number(digits);
  if (!Number.isFinite(number) || number < 1) {
    return [];
  }
  const floor = Math.max(1, number - span);
  const out = [];
  for (let low = number; low >= floor; low--) {
    out.push(`${low}-`);
  }
  return out;
}

/**
 * Row groups to read for a range probe: the distinct groups holding the
 * probe positions, nearest-below first, capped at `maxGroups`.
 */
export function findRangeProbeGroups(rowGroups, digits, maxGroups = RANGE_PROBE_MAX_GROUPS, span = RANGE_LOW_SPAN) {
  const seen = new Set();
  const out = [];
  for (const prefix of rangeProbePrefixes(digits, span)) {
    for (const rg of findMatchingRowGroups(rowGroups, prefix, 1)) {
      if (seen.has(rg.index)) {
        continue;
      }
      seen.add(rg.index);
      out.push(rg);
      if (out.length >= maxGroups) {
        return out;
      }
    }
  }
  return out;
}

/**
 * Scan one decoded row group for range rows that contain `number` on a matching
 * street. Returns candidates best-first: parity matches before parity
 * crossings, then the tightest block.
 */
export function scanRangeRows(rows, { number, streetParts, scanCap = RANGE_SCAN_CAP }) {
  const parts = (streetParts || []).filter(Boolean);
  if (!Array.isArray(rows) || rows.length === 0 || parts.length === 0) {
    return [];
  }

  const out = [];
  const cap = Math.min(rows.length, scanCap);
  for (let i = 0; i < cap; i++) {
    const row = rows[i];
    const range = parseRangeRow(row.name_norm || '');
    if (!range || !rangeContains(range, number)) {
      continue;
    }
    if (!parts.some(part => streetPartMatches(range.rest, part))) {
      continue;
    }
    out.push({ row, range, parityMatch: rangeParityMatch(range, number) });
  }

  out.sort((a, b) => (Number(b.parityMatch) - Number(a.parityMatch))
    || ((a.range.high - a.range.low) - (b.range.high - b.range.low)));
  return out;
}

/** "3801-3869 Park Ave, St. Louis, MO 63110" + 3835 -> "3835 Park Ave, St. Louis, MO 63110". */
export function buildRangeLabel(name, digits) {
  return String(name || '').replace(RANGE_ROW_RE, (_all, _low, _high, rest) => `${digits} ${rest}`);
}

/** The honest subtitle for an interpolated point: which block it came from. */
export function buildRangeNote(range) {
  return `within the ${range.low}-${range.high} block`;
}

const UNIT_RE = /\b(unit|apt|suite|ste|bldg|lot|trlr|spc|rm|#)\b/i;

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

/** Pull a postal code out of a label or parent name, per POSTAL_CODE_RE. */
export function extractPostalCode(text) {
  const m = POSTAL_CODE_RE.exec(String(text || ''));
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
    postal: extractPostalCode(label) || extractPostalCode(subtitle),
    match: 'exact',
    confidence: MATCH_CONFIDENCE.exact,
    source: 'gazetteer'
  };
}

/**
 * Turn one scanned range row into a hit for the number that was actually typed:
 * the block's centroid, labelled with the queried number and subtitled with the
 * block it was interpolated from.
 */
export function buildRangeHit(candidate, digits, kindLabelFn) {
  const formatted = formatGazetteerHit(candidate.row, kindLabelFn);
  if (!formatted) {
    return null;
  }
  const kind = 'address';
  return {
    ...formatted,
    kind,
    kindLabel: kindLabelFn ? kindLabelFn(kind) : kind,
    label: buildRangeLabel(candidate.row.name, digits),
    subtitle: buildRangeNote(candidate.range),
    match: 'interpolated',
    confidence: candidate.parityMatch ? MATCH_CONFIDENCE.range : MATCH_CONFIDENCE.rangeOffParity,
    approximate: true,
    rangeLow: candidate.range.low,
    rangeHigh: candidate.range.high,
    parityMatch: candidate.parityMatch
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
      // Skip Chrome's per-URL cache lock: the probe chain fires concurrent
      // range reads at this one URL -- see saRangeFetch.js.
      requestInit: { cache: 'no-store' },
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

function throwIfAborted(signal) {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
}

/**
 * Read row groups under a budget. Groups already in the LRU are free; uncached
 * ones are charged, so a retry path can never turn into an unbounded fetch.
 */
async function readGroupsBudgeted(state, rgs, budget, signal) {
  const take = [];
  for (const rg of rgs) {
    const cached = state.rgCache.has(rg.index);
    if (!cached && budget.groups <= 0) {
      break;
    }
    if (!cached) {
      budget.groups -= 1;
    }
    take.push(rg);
  }
  if (take.length === 0) {
    return [];
  }
  const batches = await Promise.all(take.map(rg => readRowGroupCached(state, rg)));
  throwIfAborted(signal);
  return batches;
}

/** The primary path: prefix search over the sorted index for each variant. */
async function collectPrefixCandidates(state, ready, variants, limit, signal) {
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
      throwIfAborted(signal);
      for (const rows of batches) {
        for (const r of searchSortedRows(rows, prefix, tokens, limit)) {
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
  return candidateRows;
}

/** Score, bounds-filter, sort and de-duplicate formatted hits. */
function rankHits(candidateRows, { variants, startsWithNumber, boundsCheck, kindLabelFn, limit }) {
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
  return dedupeHits(scored.map(s => s.item), limit);
}

function dedupeHits(items, limit) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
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

/**
 * Retry path 1 — range interpolation.
 *
 * A leading-number query that misses often names a real address inside a parcel
 * range row ("3835 Park Ave" inside "3801-3869 Park Ave"). One extra windowed
 * row-group probe finds that block and returns its centroid, labelled with the
 * number that was typed.
 */
async function retryRangeInterpolation(state, ready, ctx) {
  const { leading, variants, limit, signal, boundsCheck, kindLabelFn, budget } = ctx;
  if (!leading) {
    return [];
  }
  const streetParts = [];
  for (const variant of variants) {
    const split = splitLeadingNumber(variant);
    if (split && !streetParts.includes(split.streetPart)) {
      streetParts.push(split.streetPart);
    }
  }
  if (streetParts.length === 0) {
    return [];
  }

  const rgs = findRangeProbeGroups(ready.rowGroups, leading.digits);
  const candidates = [];
  for (let i = 0; i < rgs.length && candidates.length === 0; i += RANGE_PROBE_CHUNK) {
    const batches = await readGroupsBudgeted(state, rgs.slice(i, i + RANGE_PROBE_CHUNK), budget, signal);
    if (batches.length === 0) {
      break;
    }
    for (const rows of batches) {
      for (const candidate of scanRangeRows(rows, { number: leading.number, streetParts })) {
        candidates.push(candidate);
      }
    }
  }
  candidates.sort((a, b) => (Number(b.parityMatch) - Number(a.parityMatch))
    || ((a.range.high - a.range.low) - (b.range.high - b.range.low)));

  const hits = [];
  for (const candidate of candidates) {
    const hit = buildRangeHit(candidate, leading.digits, kindLabelFn);
    if (!hit) {
      continue;
    }
    if (boundsCheck && !boundsCheck(hit.lon, hit.lat)) {
      continue;
    }
    hits.push(hit);
  }
  return dedupeHits(hits, limit);
}

/** One budgeted prefix probe for a retry variant; returns the matching rows. */
async function probeVariantRows(state, ready, variant, ctx) {
  const tokens = variant.split(' ').filter(Boolean);
  const prefixes = tokens.length >= 3 ? [variant, tokens.slice(0, 2).join(' ')] : [variant];
  for (const prefix of prefixes) {
    const rgs = findMatchingRowGroups(ready.rowGroups, prefix, 2);
    if (rgs.length === 0) {
      continue;
    }
    const batches = await readGroupsBudgeted(state, rgs, ctx.budget, ctx.signal);
    const rows = [];
    for (const group of batches) {
      for (const row of searchSortedRows(group, prefix, tokens, ctx.limit)) {
        rows.push(row);
      }
    }
    if (rows.length > 0) {
      return rows;
    }
  }
  return [];
}

/** Rank one retry variant's rows and stamp them with their match class. */
function rankRetryHits(rows, variant, matchClass, confidence, ctx) {
  const ranked = rankHits(rows, {
    variants: [variant],
    startsWithNumber: /^\d+\b/.test(variant),
    boundsCheck: ctx.boundsCheck,
    kindLabelFn: ctx.kindLabelFn,
    limit: ctx.limit
  });
  return ranked.map(hit => ({ ...hit, match: matchClass, confidence }));
}

/** Interleave per-variant result lists so each variant contributes its best first. */
function interleave(lists) {
  const out = [];
  const depth = Math.max(0, ...lists.map(l => l.length));
  for (let i = 0; i < depth; i++) {
    for (const list of lists) {
      if (i < list.length) {
        out.push(list[i]);
      }
    }
  }
  return out;
}

/**
 * Retry path 2 — directional retry.
 *
 * "Skinker Blvd" names no row: the street is published only as N Skinker Blvd
 * and S Skinker Blvd. Retry the directional-qualified forms and return every
 * one that exists as its own suggestion -- the engine must not pick a side of
 * the city on the visitor's behalf.
 */
async function retryDirectionals(state, ready, ctx) {
  const lists = [];
  for (const variant of directionalVariants(ctx.rawNorm)) {
    const rows = await probeVariantRows(state, ready, variant, ctx);
    if (rows.length === 0) {
      continue;
    }
    lists.push(rankRetryHits(rows, variant, 'directional', MATCH_CONFIDENCE.directional, ctx));
  }
  return dedupeHits(interleave(lists), ctx.limit);
}

/**
 * Retry path 3 — suffix relaxation ("did you mean?").
 *
 * "Page Ave" is not a St. Louis street; Page Blvd is. A suffix-qualified miss
 * retries the query without its trailing suffix, which lets the prefix search
 * find the street under whatever suffix it was actually published with. The
 * result is offered as a suggestion, never as an answer: it is a different
 * street name than the one that was typed, so it carries `match: 'suggestion'`
 * and the weakest confidence, and callers render it as "Did you mean ...?"
 * rather than resolving to it.
 */
async function retrySuffixRelaxed(state, ready, ctx) {
  const prefix = suffixRelaxedPrefix(ctx.rawNorm);
  if (!prefix) {
    return [];
  }
  const rows = await probeVariantRows(state, ready, prefix, ctx);
  if (rows.length === 0) {
    return [];
  }
  const hits = rankRetryHits(rows, prefix, 'suggestion', MATCH_CONFIDENCE.suffix, ctx)
    .filter(hit => normalizeGazetteerQuery(hit.label) !== ctx.rawNorm);
  // A street row answers "did you mean" better than a business that happens to
  // start with the same word ("Page Blvd" over "Page Pizza").
  const streetFirst = [
    ...hits.filter(hit => hit.kind === 'street'),
    ...hits.filter(hit => hit.kind !== 'street')
  ];
  return dedupeHits(streetFirst, ctx.limit);
}

/** The miss-retry chain, in the geocoder audit's ranked order. */
async function retryFallbacks(state, ready, ctx) {
  const range = await retryRangeInterpolation(state, ready, ctx);
  if (range.length > 0) {
    return range;
  }
  const directional = await retryDirectionals(state, ready, ctx);
  if (directional.length > 0) {
    return directional;
  }
  return retrySuffixRelaxed(state, ready, ctx);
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
  throwIfAborted(signal);
  const rawNorm = normalizeGazetteerQuery(query);
  if (rawNorm.length < 2 || !collectionUrl) {
    return [];
  }

  const ready = await warmGazetteer(collectionUrl);
  throwIfAborted(signal);
  if (!ready) {
    return [];
  }

  const state = getState(collectionUrl);
  const variants = expandAddressVariants(rawNorm);
  const startsWithNumber = /^\d+\b/.test(rawNorm);

  const candidateRows = await collectPrefixCandidates(state, ready, variants, limit, signal);
  const hits = rankHits(candidateRows, { variants, startsWithNumber, boundsCheck, kindLabelFn, limit });
  if (hits.length > 0) {
    return hits;
  }

  return retryFallbacks(state, ready, {
    rawNorm,
    variants,
    leading: splitLeadingNumber(rawNorm),
    limit,
    signal,
    boundsCheck,
    kindLabelFn,
    budget: { groups: FALLBACK_ROW_GROUP_BUDGET }
  });
}
