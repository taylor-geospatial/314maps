// Fast z14 PMTiles vector-tile point-in-polygon lookup (~28 KB total across 11 civic
// polygon layers instead of downloading 56 MB of GeoParquet geometry in DuckDB-WASM).

import { VectorTile } from '@mapbox/vector-tile';
import Pbf from 'pbf';
import { PMTiles } from 'pmtiles';
import { openPmtilesSource } from './saRangeFetch';

const archiveCache = new Map();

export function clearPmtilesCache() {
  archiveCache.clear();
}

export function lonLatToTileFrac(lon, lat, z) {
  const n = 2 ** z;
  const fx = ((lon + 180) / 360) * n;
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const rad = (clampedLat * Math.PI) / 180;
  const fy = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
  return {
    fx,
    fy,
    tx: Math.floor(fx),
    ty: Math.floor(fy)
  };
}

// Even-odd ray-casting across all rings of an MVT Polygon / MultiPolygon feature.
// Exact for simple polygons, polygons with holes, islands in holes, and disjoint
// multipolygons regardless of ring winding direction.
export function pointInRings(px, py, rings) {
  if (!Array.isArray(rings) || rings.length === 0) {
    return false;
  }
  let inside = false;
  for (const ring of rings) {
    if (!Array.isArray(ring) || ring.length < 3) {
      continue;
    }
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i].x;
      const yi = ring[i].y;
      const xj = ring[j].x;
      const yj = ring[j].y;
      if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
  }
  return inside;
}

// Shortest distance from a point to a ring, in tile pixels. Walks every segment;
// a ring with fewer than two vertices contributes nothing.
export function pointRingDistance(px, py, ring) {
  if (!Array.isArray(ring) || ring.length < 2) {
    return Infinity;
  }
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const ax = ring[j].x;
    const ay = ring[j].y;
    const bx = ring[i].x;
    const by = ring[i].y;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = 0;
    if (len2 > 0) {
      t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
    }
    const qx = ax + t * dx;
    const qy = ay + t * dy;
    const d = Math.hypot(px - qx, py - qy);
    if (d < best) {
      best = d;
    }
  }
  return best;
}

// Web Mercator is conformal, so at a given latitude one tile pixel is the same
// number of metres in x and y -- which is what makes a plain pixel-space distance
// usable as a metric distance here.
export function metresPerTilePixel(lat, z, extent = 4096) {
  const clamped = Math.max(-85.0511, Math.min(85.0511, lat));
  return (40075016.686 * Math.cos((clamped * Math.PI) / 180)) / (2 ** z * extent);
}

/**
 * Point-in-polygon with a proximity fallback: returns the polygon containing the
 * point, or else the nearest polygon whose edge is within `radiusM` metres.
 *
 * A z14 tile spans roughly 1.9 km at this latitude, so a 250 m search can cross a
 * tile boundary; the tiles the search box touches are all read (at most four, and
 * usually one) rather than only the tile the point falls in.
 *
 * Returns `{ hit, distM, inside }` -- `hit` is the feature's properties, `distM`
 * is 0 when the point is inside, and `hit` is null when nothing is within range.
 */
export async function queryPmtilesNear(url, lon, lat, { radiusM = 250, maxZoom = 14, signal = null } = {}) {
  const miss = { hit: null, distM: null, inside: false };
  if (!url || !Number.isFinite(lon) || !Number.isFinite(lat) || signal?.aborted) {
    return miss;
  }
  const { pm, headerPromise } = getArchive(url);
  const header = await headerPromise;
  if (signal?.aborted) {
    return miss;
  }
  const z = Math.min(maxZoom, header?.maxZoom ?? maxZoom);
  const { fx, fy, tx, ty } = lonLatToTileFrac(lon, lat, z);
  const extent = 4096;
  const mPerPx = metresPerTilePixel(lat, z, extent);
  const radiusPx = mPerPx > 0 ? radiusM / mPerPx : 0;
  const radiusTiles = radiusPx / extent;

  const txMin = Math.floor(fx - radiusTiles);
  const txMax = Math.floor(fx + radiusTiles);
  const tyMin = Math.floor(fy - radiusTiles);
  const tyMax = Math.floor(fy + radiusTiles);

  let best = null;
  let bestPx = Infinity;

  for (let xi = txMin; xi <= txMax; xi++) {
    for (let yi = tyMin; yi <= tyMax; yi++) {
      if (signal?.aborted) {
        return miss;
      }
      let tile = null;
      try {
        tile = await pm.getZxy(z, xi, yi, signal || undefined);
      }
      catch {
        continue;
      }
      if (!tile?.data) {
        continue;
      }
      const vt = new VectorTile(new Pbf(new Uint8Array(tile.data)));
      // Pixel coordinates of the query point expressed in THIS tile's frame, which
      // is how a polygon in a neighbouring tile is measured against it.
      const px = (fx - xi) * extent;
      const py = (fy - yi) * extent;
      for (const layer of Object.values(vt.layers)) {
        for (let i = 0; i < layer.length; i++) {
          const feature = layer.feature(i);
          if (feature.type !== 3) {
            continue;
          }
          const rings = feature.loadGeometry();
          if (pointInRings(px, py, rings)) {
            return { hit: feature.properties || {}, distM: 0, inside: true };
          }
          for (const ring of rings) {
            const d = pointRingDistance(px, py, ring);
            if (d < bestPx) {
              bestPx = d;
              best = feature.properties || {};
            }
          }
        }
      }
    }
  }

  if (!best || bestPx > radiusPx) {
    return miss;
  }
  return { hit: best, distM: Math.round(bestPx * mPerPx), inside: false };
}

function getArchive(url) {
  let cached = archiveCache.get(url);
  if (!cached) {
    const pm = new PMTiles(openPmtilesSource(url));
    cached = {
      pm,
      headerPromise: pm.getHeader().catch(err => {
        archiveCache.delete(url);
        throw err;
      })
    };
    archiveCache.set(url, cached);
  }
  return cached;
}

export async function queryPmtilesPoint(url, lon, lat, { limit = 1, maxZoom = 14, signal = null } = {}) {
  if (!url || !Number.isFinite(lon) || !Number.isFinite(lat) || signal?.aborted) {
    return [];
  }
  const { pm, headerPromise } = getArchive(url);
  const header = await headerPromise;
  if (signal?.aborted) {
    return [];
  }
  const z = Math.min(maxZoom, header?.maxZoom ?? maxZoom);
  const { fx, fy, tx, ty } = lonLatToTileFrac(lon, lat, z);
  const tile = await pm.getZxy(z, tx, ty, signal || undefined);
  if (signal?.aborted || !tile?.data) {
    return [];
  }
  const vt = new VectorTile(new Pbf(new Uint8Array(tile.data)));
  const hits = [];
  for (const layer of Object.values(vt.layers)) {
    for (let i = 0; i < layer.length; i++) {
      const feature = layer.feature(i);
      if (feature.type !== 3) {
        continue;
      }
      const extent = feature.extent || 4096;
      const px = (fx - tx) * extent;
      const py = (fy - ty) * extent;
      if (pointInRings(px, py, feature.loadGeometry())) {
        hits.push(feature.properties || {});
        if (hits.length >= limit) {
          return hits;
        }
      }
    }
  }
  return hits;
}
