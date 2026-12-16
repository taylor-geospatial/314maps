// Helpers for the 314maps home view (SaHome.vue).
//
// Categories (subcatalogs), datasets (collections), counts, sizes, thumbnails
// and Parquet sources are all read from the STAC catalog at runtime.

import { Link } from 'stac-js';
import removeMarkdown from 'remove-markdown';
import homeConfig from '../../config/home.config.js';
import { isCogAsset } from './mapAssets';

const PARQUET_TYPES = ['application/vnd.apache.parquet', 'application/x-parquet'];

// Search weights per field. A title hit must always outrank a description hit:
// catalog descriptions share long attribution sentences, so a description-only
// match says little about what the dataset is.
const FIELD_WEIGHTS = { title: 100, keywords: 40, id: 30, category: 10, description: 4 };

function absoluteUrl(link) {
  if (link && typeof link.getAbsoluteUrl === 'function') {
    return link.getAbsoluteUrl() || null;
  }
  return null;
}

function childLinks(stac) {
  if (!stac || typeof stac.getStacLinksWithRel !== 'function') {
    return [];
  }
  return stac.getStacLinksWithRel('child');
}

function metadata(stac, key) {
  return typeof stac?.getMetadata === 'function' ? stac.getMetadata(key) : stac?.[key];
}

export function slugFromUrl(url) {
  if (typeof url !== 'string' || !url.trim()) {
    return '';
  }
  const clean = url.split(/[?#]/)[0].replace(/\/+$/, '');
  const parts = clean.split('/').filter(Boolean);
  if (parts.length === 0) {
    return '';
  }
  const last = parts[parts.length - 1];
  if (/^(catalog|collection)\.json$/i.test(last) && parts.length >= 2) {
    return parts[parts.length - 2];
  }
  return last.replace(/\.json$/i, '');
}

export function childKind(link, getStac) {
  const url = absoluteUrl(link);
  const stac = url && typeof getStac === 'function' ? getStac(url) : null;
  if (stac?.isCollection) {
    return 'collection';
  }
  if (stac?.isCatalog) {
    return 'catalog';
  }
  const href = String(link?.href || url || '');
  return /(^|\/)catalog\.json$/i.test(href.split(/[?#]/)[0]) ? 'catalog' : 'collection';
}

// A clean kebab id, safe to splice into the CDN path with no escaping. The
// CDN sanitizes its own keys too; this guard just keeps us from building a
// URL for an id the CDN would have renamed (and so 404 twice for nothing).
const CDN_SEGMENT_RE = /^[a-z0-9][a-z0-9-]*$/;

/**
 * The CDN-cached mirror of a collection's thumbnail on the Portolan tile
 * service, or null when the CDN URL cannot be derived. The publisher host
 * serves thumbnail.png uncacheable (cache-control: private, no-cache), so
 * every page view used to pay ~50 revalidation round-trips; the CDN serves
 * the same bytes with public, max-age=86400. Callers keep the publisher
 * URL as a fallback -- the CDN mirrors only collections the Portolan sync
 * has crawled, so a 404 here means "fall back", not "no thumbnail".
 */
export function cdnThumbnailUrl(groupId, collectionId) {
  const base = String(homeConfig.thumbnailCdnBase || '').replace(/\/+$/, '');
  const catalog = String(homeConfig.thumbnailCdnCatalog || '').trim();
  const group = String(groupId || '').trim();
  const id = String(collectionId || '').trim();
  if (!base || !catalog || !CDN_SEGMENT_RE.test(group) || !CDN_SEGMENT_RE.test(id)) {
    return null;
  }
  return `${base}/${catalog}/${group}/${id}/thumbnail.png`;
}

// The {thumbnail, thumbnailFallback} pair for an entry: the CDN mirror when
// the publisher declares a thumbnail (publisher URL kept as the on-error
// fallback), the publisher URL alone when the CDN URL cannot be derived,
// and null/null when the publisher declares none.
function thumbnailPair(cdnUrl, publisherUrl) {
  if (!publisherUrl) {
    return { thumbnail: null, thumbnailFallback: null };
  }
  if (!cdnUrl) {
    return { thumbnail: publisherUrl, thumbnailFallback: null };
  }
  return { thumbnail: cdnUrl, thumbnailFallback: publisherUrl };
}

export function thumbnailOf(stac) {
  if (!stac || typeof stac.getThumbnails !== 'function') {
    return null;
  }
  const [thumbnail] = stac.getThumbnails(true, 'thumbnail', true);
  return thumbnail ? absoluteUrl(thumbnail) : null;
}

function keywordsOf(stac) {
  const keywords = metadata(stac, 'keywords');
  return Array.isArray(keywords) ? keywords.filter(k => typeof k === 'string') : [];
}

export function rowCountOf(stac) {
  const rows = stac?.['table:row_count'];
  return Number.isFinite(rows) && rows >= 0 ? rows : null;
}

function isParquet(asset) {
  const type = typeof asset?.type === 'string' ? asset.type.split(';')[0].trim() : '';
  if (PARQUET_TYPES.includes(type)) {
    return true;
  }
  return !type && typeof asset?.href === 'string' && /\.parquet$/i.test(asset.href);
}

function rolesOf(asset) {
  return Array.isArray(asset?.roles) ? asset.roles : [];
}

function assetsOf(stac) {
  return stac && typeof stac.getAssets === 'function' ? stac.getAssets() : [];
}

function isRasterAsset(asset) {
  if (!asset) {
    return false;
  }
  if (isCogAsset(asset)) {
    return true;
  }
  const href = String(asset.href || '');
  return /\.tiff?(?:[?#].*)?$/i.test(href);
}

function dataAsset(stac) {
  const all = assetsOf(stac);
  const parquets = all.filter(isParquet);
  if (parquets.length > 0) {
    return parquets.find(a => rolesOf(a).includes('data')) || parquets[0];
  }
  const rasters = all.filter(isRasterAsset);
  if (rasters.length > 0) {
    return rasters.find(a => rolesOf(a).includes('data'))
      || rasters.find(a => rolesOf(a).includes('visual'))
      || rasters[0];
  }
  return null;
}

export function isRaster(stac) {
  if (!stac) {
    return false;
  }
  if (assetsOf(stac).some(isRasterAsset)) {
    return true;
  }
  const bands = metadata(stac, 'raster:bands');
  return Array.isArray(bands) && bands.length > 0;
}

// True when the dataset can be drawn on a map: it has a geometry column, a
// PMTiles archive, or a cloud-streamed GeoTIFF raster asset. Tables without
// any of these get no map and no thumbnail slot.
export function isSpatial(stac) {
  const columns = metadata(stac, 'table:columns');
  if (Array.isArray(columns) && columns.some(col => /^(geom|geometry|wkb_geometry)$/i.test(col?.name || ''))) {
    return true;
  }
  if (isRaster(stac)) {
    return true;
  }
  return assetsOf(stac).some(a => (
    String(a?.type || '').includes('pmtiles') || String(a?.href || '').endsWith('.pmtiles')
  ));
}

// The primary file a code snippet should read, with its CRS and raster flag.
export function parquetSource(stac) {
  const asset = dataAsset(stac);
  const url = absoluteUrl(asset);
  if (!url) {
    return null;
  }
  const raster = isRasterAsset(asset) || isRaster(stac);
  const spatial = raster || isSpatial(stac);
  const crs = metadata(stac, 'proj:code');
  return { url, spatial, raster, crs: spatial && typeof crs === 'string' && crs ? crs : null };
}

export function cleanBlurb(description, maxLen = 160) {
  if (typeof description !== 'string' || !description.trim()) {
    return '';
  }
  const base = removeMarkdown(description)
    .replace(/\s+/g, ' ')
    .replace(/\b(St\.\s*Louis|City of St\.\s*Louis)\s+\1\b/gi, '$1')
    .trim();
  const stripped = base
    .replace(/^(?:Overview of [^.]*?\s+)?(?:This\s+(?:is\s+a\s+)?(?:graphical\s+)?(?:polygon|point|line|tabular|spatial)?\s*dataset\s+(?:depicting|containing|showing|representing)\s+)/i, '')
    .trim();
  const plain = stripped !== base && stripped
    ? stripped.charAt(0).toUpperCase() + stripped.slice(1)
    : stripped;
  const firstSentence = plain.split(/(?<=[.!?])\s+/)[0] || plain;
  if (firstSentence.length <= maxLen) {
    return firstSentence;
  }
  return `${firstSentence.slice(0, maxLen - 1).trimEnd()}…`;
}

// Curated flagship St. Louis datasets pinned to the top of the default
// "Popular" ranking so decision makers and residents see high-signal civic
// layers first rather than alphabetical 1-row administrative boundaries.
const FEATURED_ORDER = [
  'parcels',
  'crime',
  'tornado-damage-2025',
  'lra-property',
  'vacancy-composite',
  'market-value-analysis',
  'floodplain',
  'neighborhoods',
  'zip-codes',
  'acs-tracts',
  'acs-block-groups',
  'holc-redlining',
  'city-trees',
  'forest-park-trees',
  'business-licenses',
  'csb-311-requests',
  'wards',
  'parks',
  'schools',
  'streets',
  'siren-locations',
  'police-districts',
  'election-results-nov-2024',
  'election-precincts',
  'overture-buildings',
  'overture-addresses',
  'overture-land-cover',
  'land-use',
  'zoning',
  'city-boundary',
  'property-sales',
  'property-taxes',
  'tax-abated-parcels',
  'historic-districts',
  'historic-landmarks',
  'neighborhood-organizations',
  'cdc-places',
  'lodes-jobs',
  'lodes-commutes',
  'animal-bites',
  'opportunity-zones',
  'tif-districts',
  'community-improvement-districts',
  'overture-places',
  'bike-infrastructure',
  'lead-service-lines',
  'parking-meters',
  'stlouis-county-zoning',
  'stlouis-county-streets',
  'stlouis-county-flood-hazard',
  'municipal-boundaries',
  'county-boundary',
  'county-parks'
];
const FEATURED_RANK = new Map(FEATURED_ORDER.map((id, idx) => [id, idx]));

const KEEP_SMALL_IDS = new Set([
  'market-value-analysis',
  'siren-locations',
  'wards',
  'zip-codes',
  'city-boundary',
  'county-boundary',
  'election-results-nov-2024',
  'tax-code-boundaries',
  'stlouis-county-zip-codes'
]);

const DEMOTED_RE = /covid|2012|2017|retired|historical-archive/i;

export function civicInterestScore(entry) {
  if (!entry) {
    return 0;
  }
  const id = String(entry.id || '');
  if (FEATURED_RANK.has(id)) {
    return 1000 - FEATURED_RANK.get(id) * 6;
  }
  const titleAndId = `${id} ${entry.title || ''}`;
  if (DEMOTED_RE.test(titleAndId)) {
    return -200 + Math.min(Math.log10((entry.rowCount || 0) + 1) * 10, 40);
  }
  const rows = Number.isFinite(entry.rowCount) ? entry.rowCount : null;
  if (rows !== null && rows <= 5 && !KEEP_SMALL_IDS.has(id)) {
    return -100 + rows;
  }
  let score = entry.raster ? 140 : (entry.spatial ? 120 : 60);
  if (rows !== null && rows > 0) {
    score += Math.min(Math.log10(rows + 1) * 28, 160);
  }
  if (entry.thumbnail) {
    score += 20;
  }
  return score;
}

function makeEntry(link, url, stac, group, order) {
  const id = (typeof stac?.id === 'string' && stac.id.trim()) ? stac.id.trim() : slugFromUrl(url);
  const description = typeof stac?.description === 'string' ? stac.description : '';
  const size = dataAsset(stac)?.['file:size'];
  return {
    id,
    url,
    link,
    stac,
    order,
    loaded: Boolean(stac),
    isCatalog: childKind(link, () => stac) === 'catalog',
    title: stac?.title || link.title || id,
    description,
    blurb: cleanBlurb(description),
    // CDN first, publisher's URL as the on-error fallback -- but only when
    // the publisher declares a thumbnail at all: the CDN mirrors declared
    // thumbnails only, so without one the row must keep its placeholder
    // icon rather than render a guaranteed-404 image.
    ...thumbnailPair(cdnThumbnailUrl(group.id, id), thumbnailOf(stac)),
    spatial: stac ? isSpatial(stac) : null,
    raster: stac ? isRaster(stac) : false,
    keywords: keywordsOf(stac),
    rowCount: rowCountOf(stac),
    bytes: Number.isFinite(size) && size > 0 ? size : null,
    updated: typeof stac?.updated === 'string' ? stac.updated : null,
    groupId: group.id,
    groupKey: group.key,
    groupTitle: group.title
  };
}

export function homeGroups(children, getStac) {
  if (!Array.isArray(children) || typeof getStac !== 'function') {
    return [];
  }
  const groups = [];
  const loose = { id: 'other', key: null, link: null, title: '', description: '', loaded: true, entries: [] };
  let order = 0;
  for (const child of children) {
    const url = absoluteUrl(child);
    if (!url) {
      continue;
    }
    const stac = getStac(url);
    if (childKind(child, getStac) === 'collection') {
      loose.entries.push(makeEntry(child, url, stac, loose, order++));
      continue;
    }
    const id = (typeof stac?.id === 'string' && stac.id.trim()) ? stac.id.trim() : slugFromUrl(url);
    const group = {
      id,
      key: url,
      link: child,
      title: stac?.title || child.title || id,
      description: typeof stac?.description === 'string' ? stac.description : '',
      loaded: Boolean(stac),
      entries: []
    };
    for (const link of childLinks(stac)) {
      const href = absoluteUrl(link);
      if (href) {
        const absolute = new Link({ href, rel: 'child', title: link.title, type: link.type });
        group.entries.push(makeEntry(absolute, href, getStac(href), group, order++));
      }
    }
    groups.push(group);
  }
  if (loose.entries.length > 0) {
    groups.push(loose);
  }
  return groups;
}

// Builds home groups and entries directly from the catalog's root index.json
// in a single HTTP request (falling back to STAC crawling if unavailable).
export function hydrateFromIndex(indexJson, catalogBaseUrl = 'https://data.source.coop/tge-labs/314maps') {
  if (!indexJson || !Array.isArray(indexJson.collections)) {
    return [];
  }
  const base = catalogBaseUrl.replace(/\/+$/, '');
  const resolveRel = rel => {
    if (typeof rel !== 'string' || !rel.trim()) {
      return null;
    }
    if (/^https?:\/\//i.test(rel)) {
      return rel;
    }
    return `${base}/${rel.replace(/^\.?\//, '')}`;
  };

  const subMeta = new Map(
    (Array.isArray(indexJson.subcatalogs) ? indexJson.subcatalogs : [])
      .filter(s => s?.id)
      .map(s => [String(s.id).trim(), s])
  );
  const categoryFallbacks = homeConfig?.categories || {};
  const groupMap = new Map();
  let order = 0;

  for (const col of indexJson.collections) {
    if (!col || !col.id || !col.href) {
      continue;
    }
    const subId = String(col.subcatalog || 'other').trim();
    const meta = subMeta.get(subId);
    const fallback = categoryFallbacks[subId];
    const subTitle = String(
      col.subcatalog_title || meta?.title || fallback?.title || subId
    ).trim();
    const subDesc = String(meta?.description || fallback?.description || '').trim();
    const groupUrl = `${base}/${subId}/catalog.json`;
    let group = groupMap.get(subId);
    if (!group) {
      group = {
        id: subId,
        key: groupUrl,
        link: new Link({ href: groupUrl, rel: 'child', title: subTitle, type: 'application/json' }),
        title: subTitle,
        description: subDesc,
        loaded: true,
        entries: []
      };
      groupMap.set(subId, group);
    }

    const url = resolveRel(col.href);
    if (!url) {
      continue;
    }
    const description = typeof col.description === 'string' ? col.description : '';
    const lead = typeof col.lead === 'string' && col.lead.trim() ? col.lead.trim() : '';
    const dataUrl = resolveRel(col.data);
    const raster = Boolean(
      col.raster === true
      || String(col.format || '').toLowerCase() === 'cog'
      || /\.tiff?(?:[?#].*)?$/i.test(String(col.data || ''))
      || /geotiff|image\/tiff/i.test(String(col.media_type || ''))
    );
    const spatial = Boolean(col.spatial || raster);
    const crs = spatial && typeof col.crs === 'string' && col.crs ? col.crs : null;
    const rows = Number.isFinite(col.rows) && col.rows >= 0 ? col.rows : null;
    const bytes = Number.isFinite(col.bytes) && col.bytes > 0 ? col.bytes : null;

    group.entries.push({
      id: String(col.id).trim(),
      url,
      link: new Link({ href: url, rel: 'child', title: col.title || col.id, type: 'application/json' }),
      stac: null,
      order: order++,
      loaded: true,
      isCatalog: false,
      title: col.title || col.id,
      description: description || lead,
      blurb: cleanBlurb(lead || description),
      // See makeEntry: CDN first, publisher fallback, placeholder when the
      // publisher declares no thumbnail at all.
      ...thumbnailPair(cdnThumbnailUrl(subId, col.id), resolveRel(col.thumbnail)),
      spatial,
      raster,
      crs,
      dataUrl,
      keywords: Array.isArray(col.keywords) ? col.keywords.filter(k => typeof k === 'string') : [],
      rowCount: rows,
      bytes,
      updated: typeof col.updated === 'string' ? col.updated : null,
      groupId: group.id,
      groupKey: group.key,
      groupTitle: group.title
    });
  }

  return Array.from(groupMap.values());
}

export function allEntries(groups) {
  return Array.isArray(groups) ? groups.flatMap(group => group.entries) : [];
}

// Entries for the given dataset ids, in the order the ids are listed.
export function entriesById(entries, ids = []) {
  if (!Array.isArray(entries) || !Array.isArray(ids)) {
    return [];
  }
  const picked = [];
  for (const rawId of ids) {
    const wanted = String(rawId || '').trim().toLowerCase();
    const match = wanted && entries.find(entry => (
      entry.id.toLowerCase() === wanted || slugFromUrl(entry.url).toLowerCase() === wanted
    ));
    if (match && !picked.includes(match)) {
      picked.push(match);
    }
  }
  return picked;
}

export function humanFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return null;
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i += 1;
  }
  return `${i === 0 ? value : value.toFixed(1)} ${units[i]}`;
}

export function fold(text) {
  return String(text ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

// Lowercase words with a plural "s" dropped, so "parks" finds "Park".
function tokens(text) {
  return fold(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(word => (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word));
}

// 3 = the word is a whole token, 2 = a token starts with it, 1 = it appears
// inside a token, 0 = no match.
function matchLevel(word, fieldTokens, allowInside) {
  if (fieldTokens.includes(word)) {
    return 3;
  }
  if (fieldTokens.some(token => token.startsWith(word))) {
    return 2;
  }
  if (allowInside && word.length >= 3 && fieldTokens.some(token => token.includes(word))) {
    return 1;
  }
  return 0;
}

function searchFields(entry) {
  return {
    title: tokens(entry.title),
    keywords: tokens((entry.keywords || []).join(' ')),
    id: tokens(entry.id),
    category: tokens(entry.groupTitle),
    description: tokens(removeMarkdown(entry.description || ''))
  };
}

function scoreWord(word, fields) {
  let best = 0;
  for (const [name, weight] of Object.entries(FIELD_WEIGHTS)) {
    let level;
    if (name === 'description') {
      // Whole words only for short queries, so "bus" does not match "business".
      level = matchLevel(word, fields.description, false);
      if (level === 2 && word.length < 4) {
        level = 0;
      }
    }
    else {
      level = matchLevel(word, fields[name], name === 'title');
    }
    best = Math.max(best, level * weight);
  }
  return best;
}

// Filters by category, type ('all' | 'map' | 'table'), and query. With a query,
// every word must match some field, and results are ordered best match first.
export function filterEntries(entries, { category = null, type = 'all', query = '' } = {}) {
  if (!Array.isArray(entries)) {
    return [];
  }
  let pool = category ? entries.filter(entry => entry.groupId === category) : entries;
  if (type === 'map') {
    pool = pool.filter(entry => Boolean(entry.spatial));
  }
  else if (type === 'table') {
    pool = pool.filter(entry => entry.loaded && !entry.spatial);
  }
  const words = tokens(query);
  if (words.length === 0) {
    return pool;
  }
  const scored = [];
  for (const entry of pool) {
    const fields = searchFields(entry);
    let total = 0;
    for (const word of words) {
      const score = scoreWord(word, fields);
      if (score === 0) {
        total = 0;
        break;
      }
      total += score;
    }
    if (total > 0) {
      scored.push({ entry, total });
    }
  }
  return scored
    .sort((a, b) => (b.total - a.total) || (a.entry.order - b.entry.order))
    .map(item => item.entry);
}

function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) {
    return max + 1;
  }
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

// Fallback for a query with no results: datasets whose title or keywords hold
// a word within one typo (two for long words) of every query word.
export function closeMatches(entries, { category = null, type = 'all', query = '' } = {}) {
  const words = tokens(query).filter(word => word.length >= 4);
  if (!Array.isArray(entries) || words.length === 0) {
    return [];
  }
  const scored = [];
  for (const entry of entries) {
    if (category && entry.groupId !== category) {
      continue;
    }
    if (type === 'map' && !entry.spatial) {
      continue;
    }
    if (type === 'table' && (!entry.loaded || entry.spatial)) {
      continue;
    }
    const inTitle = tokens(entry.title);
    const inKeywords = tokens((entry.keywords || []).join(' '));
    let total = 0;
    for (const word of words) {
      const max = word.length >= 8 ? 2 : 1;
      const nearest = list => Math.min(...list.map(token => editDistance(word, token, max)), max + 1);
      const title = nearest(inTitle);
      const best = Math.min(title, nearest(inKeywords));
      if (best > max) {
        total = -1;
        break;
      }
      // A near miss on the title ranks above the same miss on a keyword.
      total += best * 2 + (title === best ? 0 : 1);
    }
    if (total >= 0) {
      scored.push({ entry, total });
    }
  }
  return scored
    .sort((a, b) => (a.total - b.total) || (a.entry.order - b.entry.order))
    .map(item => item.entry);
}

export function sortEntries(entries, key) {
  if (!Array.isArray(entries)) {
    return [];
  }
  if (key === 'popular') {
    return [...entries].sort((a, b) => (civicInterestScore(b) - civicInterestScore(a)) || (a.order - b.order));
  }
  if (key === 'updated') {
    const ts = item => {
      const parsed = Date.parse(item?.updated || '');
      return Number.isFinite(parsed) ? parsed : 0;
    };
    return [...entries].sort((a, b) => (ts(b) - ts(a)) || (civicInterestScore(b) - civicInterestScore(a)));
  }
  if (key === 'title') {
    return [...entries].sort((a, b) => a.title.localeCompare(b.title, 'en', { numeric: true }));
  }
  if (key === 'rows') {
    return [...entries].sort((a, b) => (b.rowCount ?? -1) - (a.rowCount ?? -1));
  }
  return entries;
}

export function querySnippets(source, fallbackBaseUrl = 'https://data.source.coop/tge-labs/st-louis-open-data-mirror') {
  const url = source?.url || `${fallbackBaseUrl.replace(/\/+$/, '')}/urban-development-and-planning/parcels/parcels.parquet`;
  const raster = Boolean(source?.raster || /\.tiff?(?:[?#].*)?$/i.test(url));
  const spatial = source ? Boolean(source.spatial || raster) : true;
  const crs = source?.crs || null;

  if (raster) {
    const duckdb = [
      '# Inspect remote GeoTIFF metadata directly over HTTP (GDAL):',
      `gdalinfo /vsicurl/${url}`
    ].join('\n');
    const python = [
      '# pip install rasterio',
      'import rasterio',
      '',
      `url = "${url}"`,
      'with rasterio.open(url) as src:',
      '    print(src.crs, src.shape, src.bounds)'
    ].join('\n');
    return { duckdb, python };
  }

  const duckdb = [
    ...(spatial ? ['INSTALL spatial;', 'LOAD spatial;', ''] : []),
    ...(crs ? [`-- Geometry coordinates are in ${crs}.`] : []),
    'SELECT *',
    `FROM read_parquet('${url}')`,
    'LIMIT 10;'
  ].join('\n');

  const python = spatial
    ? [
      '# pip install geopandas pyarrow fsspec aiohttp',
      'import geopandas as gpd',
      '',
      `url = "${url}"`,
      'gdf = gpd.read_parquet(url)',
      ...(crs && crs !== 'EPSG:4326' ? [`gdf = gdf.to_crs(4326)  # stored in ${crs}; convert to longitude/latitude`] : []),
      'gdf.head()'
    ].join('\n')
    : [
      '# pip install pandas pyarrow',
      'import pandas as pd',
      '',
      `url = "${url}"`,
      'df = pd.read_parquet(url)',
      'df.head()'
    ].join('\n');

  return { duckdb, python };
}
