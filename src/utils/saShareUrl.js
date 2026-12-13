// Shareable address URL parsing, formatting, and bare ?place= resolution.
//
// Canonical hash URL format (subpath /314maps/):
//   https://research.taylorgeospatial.org/314maps/#/?at=38.6247,-90.1847&place=Gateway+Arch
//   https://research.taylorgeospatial.org/314maps/#/?at=38.6031,-90.1994&place=Soulard&lens=flood
//
// Also accepts legacy `label=` and bare `?place=Soulard` (geocoded on load).

import homeConfig from '../../config/home.config.js';
import { DEFAULT_LENS, SHARE_QUERY_KEYS, VALID_LENSES, isInStLouisRegion } from './saConstants';
import { geocodeAddress, loadLocalPlaces, looksLikeAddressQuery, searchLocalPlaces } from './saGeocoder';
import { fold } from './saHome';

export { DEFAULT_LENS, SHARE_QUERY_KEYS, VALID_LENSES };

function firstString(value) {
  if (Array.isArray(value)) {
    return typeof value[0] === 'string' ? value[0].trim() : '';
  }
  return typeof value === 'string' ? value.trim() : '';
}

export function normalizeLens(lens) {
  const cleaned = firstString(lens).toLowerCase();
  return VALID_LENSES.has(cleaned) ? cleaned : DEFAULT_LENS;
}

export function formatCoord(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return '';
  }
  return num.toFixed(5).replace(/(\.\d{4})0$/, '$1');
}

export function parseAtParam(at) {
  const raw = firstString(at);
  if (!raw || !raw.includes(',')) {
    return null;
  }
  const parts = raw.split(',');
  if (parts.length !== 2) {
    return null;
  }
  const lat = Number(parts[0].trim());
  const lon = Number(parts[1].trim());
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !isInStLouisRegion(lon, lat)) {
    return null;
  }
  return { lat, lon };
}

export function parseLocationQuery(query) {
  if (!query) {
    return null;
  }
  const get = query instanceof URLSearchParams
    ? key => query.get(key)
    : key => query[key];

  const lens = normalizeLens(get('lens'));
  const placeText = firstString(get('place')) || firstString(get('label'));
  const rawAt = firstString(get('at'));
  const coords = parseAtParam(rawAt);

  if (coords) {
    const label = placeText || `${coords.lat.toFixed(4)}° N, ${Math.abs(coords.lon).toFixed(4)}° W`;
    return {
      kind: 'coords',
      lat: coords.lat,
      lon: coords.lon,
      label,
      lens
    };
  }

  if (rawAt) {
    return {
      kind: 'out-of-bounds',
      rawAt,
      label: placeText,
      lens
    };
  }

  if (placeText) {
    return {
      kind: 'place',
      query: placeText,
      lens
    };
  }

  return null;
}

export function parseSearchLocationQuery(search) {
  if (typeof search !== 'string' || !search || search === '?') {
    return null;
  }
  try {
    return parseLocationQuery(new URLSearchParams(search));
  }
  catch {
    return null;
  }
}

export function buildLocationRouteQuery(existingQuery = {}, place = null, lens = DEFAULT_LENS) {
  const next = {};
  for (const [key, value] of Object.entries(existingQuery || {})) {
    if (!SHARE_QUERY_KEYS.has(key)) {
      next[key] = value;
    }
  }

  if (place && Number.isFinite(Number(place.lat)) && Number.isFinite(Number(place.lon))) {
    next.at = `${formatCoord(place.lat)},${formatCoord(place.lon)}`;
    const label = firstString(place.label);
    if (label) {
      next.place = label;
    }
    const normLens = normalizeLens(lens);
    if (normLens !== DEFAULT_LENS) {
      next.lens = normLens;
    }
  }

  return next;
}

// Which place a route query points at, ignoring intra-briefing state such as `lens`.
// Returns '' when the query opens no briefing at all.
export function locationIdentity(query = {}) {
  const get = query instanceof URLSearchParams
    ? key => query.get(key)
    : key => (query || {})[key];
  const at = firstString(get('at'));
  if (at) {
    return `at:${at}`;
  }
  const place = firstString(get('place')) || firstString(get('label'));
  return place ? `place:${place.toLowerCase()}` : '';
}

// History model for briefing navigation (see AGENTS.md "Briefing history model").
//   - opening a briefing from a location-less URL  -> push  (Back leaves the briefing)
//   - moving to a different place                  -> push  (each briefing is its own page)
//   - tweaking the open briefing (lens, filters)   -> replace (Back is never N presses)
//   - clearing the briefing                        -> replace (Back still leaves the site's home)
export function locationNavMode(currentQuery = {}, nextQuery = {}) {
  const next = locationIdentity(nextQuery);
  if (!next) {
    return 'replace';
  }
  const current = locationIdentity(currentQuery);
  if (!current) {
    return 'push';
  }
  return current === next ? 'replace' : 'push';
}

export function sameQueryObject(a = {}, b = {}) {
  const aKeys = Object.keys(a || {});
  const bKeys = Object.keys(b || {});
  if (aKeys.length !== bKeys.length) {
    return false;
  }
  for (const key of aKeys) {
    if (String(a[key] ?? '') !== String(b[key] ?? '')) {
      return false;
    }
  }
  return true;
}

function encodePlusQueryValue(value) {
  return encodeURIComponent(value).replace(/%20/g, '+').replace(/%2C/gi, ',');
}

export function buildShareUrl(baseHref, place, lens = DEFAULT_LENS) {
  const fallbackBase = `${String(homeConfig.siteUrl || 'https://research.taylorgeospatial.org/314maps').replace(/\/+$/, '')}/`;
  let base;
  try {
    const url = new URL(baseHref || fallbackBase, fallbackBase);
    const pathname = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`;
    base = `${url.origin}${pathname}`;
  }
  catch {
    base = fallbackBase;
  }

  if (!place || !Number.isFinite(Number(place.lat)) || !Number.isFinite(Number(place.lon))) {
    return `${base}#/`;
  }

  const parts = [`at=${formatCoord(place.lat)},${formatCoord(place.lon)}`];
  const label = firstString(place.label);
  if (label) {
    parts.push(`place=${encodePlusQueryValue(label)}`);
  }
  const normLens = normalizeLens(lens);
  if (normLens !== DEFAULT_LENS) {
    parts.push(`lens=${normLens}`);
  }
  return `${base}#/?${parts.join('&')}`;
}

export async function resolvePlaceFromText(query, {
  starterPlaces = [],
  loadPlaces = loadLocalPlaces,
  searchPlaces = searchLocalPlaces,
  geocode = geocodeAddress,
  signal
} = {}) {
  const text = firstString(query);
  if (!text) {
    return null;
  }

  const folded = fold(text);
  for (const starter of starterPlaces || []) {
    if (
      starter
      && fold(starter.label || '') === folded
      && Number.isFinite(Number(starter.lon))
      && Number.isFinite(Number(starter.lat))
      && isInStLouisRegion(Number(starter.lon), Number(starter.lat))
    ) {
      return { ...starter, source: 'url' };
    }
  }

  const isStreetNumber = /^\d{1,5}\s+[a-z]/i.test(text);
  if (isStreetNumber) {
    try {
      const hits = await geocode(text, null, signal);
      if (Array.isArray(hits) && hits.length > 0) {
        return { ...hits[0], source: 'url' };
      }
    }
    catch (err) {
      if (err?.name === 'AbortError') {
        throw err;
      }
    }
  }

  let localHits = [];
  try {
    const places = await loadPlaces();
    localHits = searchPlaces(places, text, 3) || [];
  }
  catch {
    localHits = [];
  }

  if (localHits.length > 0) {
    const top = localHits[0];
    if (
      Number.isFinite(Number(top.lon))
      && Number.isFinite(Number(top.lat))
      && isInStLouisRegion(Number(top.lon), Number(top.lat))
      && (fold(top.label || '') === folded || !looksLikeAddressQuery(text))
    ) {
      return { ...top, source: 'url' };
    }
  }

  if (!isStreetNumber) {
    try {
      const hits = await geocode(text, null, signal);
      if (Array.isArray(hits) && hits.length > 0) {
        return { ...hits[0], source: 'url' };
      }
    }
    catch (err) {
      if (err?.name === 'AbortError') {
        throw err;
      }
    }
  }

  if (
    localHits.length > 0
    && Number.isFinite(Number(localHits[0].lon))
    && Number.isFinite(Number(localHits[0].lat))
    && isInStLouisRegion(Number(localHits[0].lon), Number(localHits[0].lat))
  ) {
    return { ...localHits[0], source: 'url' };
  }

  return null;
}
