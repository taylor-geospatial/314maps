// Shared single-fetch cache for the 956maps catalog index.json.
// Lets SaHome and Sidebar share one HTTP request so opening the sidebar and
// expanding categories is instantaneous (0 ms, zero network requests).

import { hydrateFromIndex, sortEntries } from './saHome';

const DEFAULT_BASE = 'https://data.source.coop/isaaccorley/956maps';

const cachedByBase = new Map();
const inflightByBase = new Map();

function normalizeBase(baseUrl) {
  return String(baseUrl || DEFAULT_BASE).replace(/\/+$/, '');
}

export function getCachedCatalogGroups(baseUrl = DEFAULT_BASE) {
  return cachedByBase.get(normalizeBase(baseUrl)) || null;
}

export function setCachedCatalogGroups(baseUrl, groups) {
  if (Array.isArray(groups) && groups.length > 0) {
    cachedByBase.set(normalizeBase(baseUrl), groups);
  }
}

export function clearCatalogIndexCache() {
  cachedByBase.clear();
  inflightByBase.clear();
}

export async function loadCatalogIndex(baseUrl = DEFAULT_BASE) {
  const base = normalizeBase(baseUrl);
  const existing = cachedByBase.get(base);
  if (existing) {
    return existing;
  }
  if (inflightByBase.has(base)) {
    return inflightByBase.get(base);
  }
  const req = (async () => {
    try {
      const res = await fetch(`${base}/index.json`);
      if (!res.ok) {
        return null;
      }
      const json = await res.json();
      const hydrated = hydrateFromIndex(json, base);
      if (hydrated.length > 0) {
        cachedByBase.set(base, hydrated);
        return hydrated;
      }
      return null;
    }
    catch {
      return null;
    }
    finally {
      inflightByBase.delete(base);
    }
  })();
  inflightByBase.set(base, req);
  return req;
}

// Returns categories with their datasets pre-sorted by curated Popular score
// for instant sidebar rendering.
export function buildSidebarCategories(groups) {
  if (!Array.isArray(groups)) {
    return [];
  }
  return groups
    .filter(group => Array.isArray(group?.entries) && group.entries.length > 0)
    .map(group => ({
      ...group,
      entries: sortEntries(group.entries, 'popular')
    }));
}
