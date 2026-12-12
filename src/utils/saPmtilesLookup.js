// Fast z14 PMTiles vector-tile point-in-polygon lookup (~28 KB total across 11 civic
// polygon layers instead of downloading 56 MB of GeoParquet geometry in DuckDB-WASM).

import { VectorTile } from '@mapbox/vector-tile';
import Pbf from 'pbf';
import { PMTiles } from 'pmtiles';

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

function getArchive(url) {
  let cached = archiveCache.get(url);
  if (!cached) {
    const pm = new PMTiles(url);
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
