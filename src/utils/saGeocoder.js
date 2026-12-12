// Pure zero-API cloud-native geocoding & local Cameron County civic place autocomplete.
//
// Tier 0: Local public/data/cameron_places.json (municipalities, CDPs, colonias, ZIPs, ISDs, landmarks, parks) — <1ms.
// Tier 1: Cloud-native STAC Gazetteer v1.0.0 Parquet on Source Cooperative via hyparquet
//         HTTP Range requests (234k Cameron County 9-1-1 addresses, streets, subdivisions & civic POIs).

import homeConfig from '../../config/home.config';
import { isInStLouisRegion } from './saConstants';
import {
  hasCachedRowGroup,
  normalizeGazetteerQuery,
  queryGazetteer,
  warmGazetteer as warmGazetteerIndex
} from './saGazetteer';
import { fold } from './saHome';

const GAZETTEER_COLLECTION_URL =
  homeConfig.gazetteerCollectionUrl
  || `${String(homeConfig.catalogBaseUrl || 'https://data.source.coop/isaaccorley/956maps').replace(/\/+$/, '')}/civic-and-boundaries/cameron-gazetteer/collection.json`;

const KIND_LABELS = {
  city: 'Municipality',
  municipality: 'Municipality',
  cdp: 'Community (CDP)',
  colonia: 'Colonia',
  commissioner: 'Commissioner Precinct',
  district: 'Commissioner Precinct',
  neighborhood: 'Neighborhood',
  subdivision: 'Subdivision',
  school_district: 'School District',
  school: 'School',
  zip: 'ZIP Code',
  landmark: 'Landmark',
  refuge: 'Wildlife Refuge',
  historic: 'Historic Site',
  park: 'Park & Resaca',
  hospital: 'Hospital',
  airport: 'Airport',
  civic: 'Civic Facility',
  street: 'Street',
  address: 'Address'
};

let placesPromise = null;

export function placeKindLabel(kind) {
  return KIND_LABELS[kind] || 'Place';
}

export function warmGazetteer() {
  return warmGazetteerIndex(GAZETTEER_COLLECTION_URL);
}

export function hasCachedAddressLookup(query) {
  return hasCachedRowGroup(GAZETTEER_COLLECTION_URL, query);
}

export function loadLocalPlaces(baseUrl = import.meta.env.BASE_URL || '/') {
  if (placesPromise) {
    return placesPromise;
  }
  const url = `${baseUrl.replace(/\/+$/, '')}/data/cameron_places.json`;
  placesPromise = fetch(url)
    .then(res => (res.ok ? res.json() : []))
    .then(list => (Array.isArray(list) ? list : []))
    .catch(() => []);
  return placesPromise;
}

export function searchLocalPlaces(places, query, limit = 5) {
  if (!Array.isArray(places) || typeof query !== 'string') {
    return [];
  }
  const cleaned = fold(query).trim();
  if (cleaned.length < 2) {
    return [];
  }
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [];
  }

  const scored = [];
  for (const place of places) {
    const name = fold(place.n || '');
    const sub = fold(place.sub || '');
    const kind = fold(placeKindLabel(place.k));
    const full = `${name} ${sub} ${kind}`;
    if (!words.every(w => full.includes(w))) {
      continue;
    }
    let score = 0;
    if (name === cleaned) {
      score = 100;
    }
    else if (name.startsWith(cleaned)) {
      score = 80;
    }
    else if (words.every(w => name.includes(w))) {
      score = 60;
    }
    else if (sub && words.every(w => sub.includes(w))) {
      score = 45;
    }
    else {
      score = 25;
    }
    if (
      place.k === 'city'
      || place.k === 'landmark'
      || place.k === 'zip'
      || place.k === 'commissioner'
      || place.k === 'neighborhood'
    ) {
      score += 5;
    }
    scored.push({
      score,
      item: {
        kind: place.k,
        kindLabel: placeKindLabel(place.k),
        label: place.n,
        subtitle: place.sub || '',
        id: place.id || null,
        lon: place.c?.[0],
        lat: place.c?.[1],
        bbox: place.b || null,
        source: 'local'
      }
    });
  }

  return scored
    .sort((a, b) => (b.score - a.score) || a.item.label.localeCompare(b.item.label, 'en'))
    .slice(0, limit)
    .map(s => s.item);
}

// Heuristic: should we prioritize street/address results from the cloud-native gazetteer?
export function looksLikeAddressQuery(query) {
  if (typeof query !== 'string') {
    return false;
  }
  const q = query.trim();
  if (q.length < 4) {
    return false;
  }
  if (/^\d{1,5}\s+[a-z]/i.test(q)) {
    return true;
  }
  if (/\b785\d{2}\b/.test(q)) {
    return true;
  }
  if (/[&@]/.test(q)) {
    return true;
  }
  if (/\b(st|street|ave|avenue|blvd|boulevard|dr|drive|rd|road|plz|plaza|pkwy|parkway|hwy|highway|fm|sh|ln|lane|loop|way|ct|court|tr|trail)\b/i.test(q)) {
    return true;
  }
  return q.includes(' ') && q.length >= 6;
}

export async function suggestAddresses(query, signal) {
  return queryGazetteer(query, {
    collectionUrl: GAZETTEER_COLLECTION_URL,
    limit: 5,
    signal,
    boundsCheck: isInStLouisRegion,
    kindLabelFn: placeKindLabel
  });
}

export async function geocodeAddress(query, _unusedKey = null, signal = undefined) {
  const hits = await queryGazetteer(query, {
    collectionUrl: GAZETTEER_COLLECTION_URL,
    limit: 4,
    signal,
    boundsCheck: isInStLouisRegion,
    kindLabelFn: placeKindLabel
  });
  return hits;
}

export { normalizeGazetteerQuery };
