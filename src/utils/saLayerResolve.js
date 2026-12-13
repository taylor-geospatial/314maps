// Shared layer-URL resolution for the live briefing.
//
// These three helpers used to live in saDuckdb.js. They moved here so the
// county and city-insight query modules can use them without importing
// saDuckdb (which imports *them*, so sharing them from there would be a cycle).
//
// See AGENTS.md "Data wiring: base URLs": only these two bases ever resolve
// parquet/pmtiles bytes. The 314maps root catalog hosts metadata projections
// only and must never be plumbed in here.

export const DEFAULT_BASE = 'https://data.source.coop/tge-labs/st-louis-open-data-mirror';
// St. Louis County mirror: a separate Source Cooperative repository, so county
// layers cannot be resolved against the city base URL.
export const COUNTY_BASE = 'https://data.source.coop/tge-labs/st-louis-county-open-data-mirror';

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

export function resolveOptionalLayer(layerById, base, id, defaultRelPath, defaultCrs = 'EPSG:4326') {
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

export function resolvePmtilesUrl(layerById, base, id, defaultRelPath, optional = false) {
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

/**
 * Sibling "-joined" GeoParquet of a tabular collection.
 *
 * The city publishes `property-sales-joined.parquet` and
 * `<trade>-permits-joined.parquet` next to the tabular originals: the same rows
 * with the parcel polygon already attached, plus a `bbox` covering column. They
 * are data-role assets of the same collection rather than their own index
 * entries, so they are derived from the registered URL the same way
 * `resolvePmtilesUrl` derives a tileset.
 *
 * This is what makes a radius permits row possible at all -- the tabular files
 * have no geometry, and joining through the 31.6 MB parcels layer in the
 * browser cost 1.6-2.4 s before a single permit was read.
 */
export function resolveJoinedLayer(layerById, base, id, defaultRelPath) {
  const entry = layerById.get(id);
  if (!entry && layerById.size > 0) {
    return null;
  }
  const url = entry?.dataUrl
    ? entry.dataUrl.replace(/\.parquet(\?.*)?$/i, '-joined.parquet$1')
    : `${base}/${defaultRelPath}`;
  // The joined file is a different object from the indexed one, so the entry's
  // byte count does not describe it: pass undefined and let hyparquet discover
  // the length rather than range-reading against a wrong total.
  return { entry: entry || null, url, crs: entry?.crs || 'EPSG:4326' };
}
