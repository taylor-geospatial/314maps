// Coordinate projection helpers for St. Louis metric spatial lookups.
//
// Projects WGS84 (lon, lat) once in JS via proj4 so in-browser queries can run
// native-CRS bbox pruning and point checks with zero PROJ grids.

import proj4 from 'proj4';
import { isInStLouisCity, isInStLouisRegion } from './saConstants';

export { isInStLouisCity, isInStLouisRegion };

// NAD83 / UTM zone 15N — covers the St. Louis metro (city + county).
const EPSG_26915 = '+proj=utm +zone=15 +datum=NAD83 +units=m +no_defs';

proj4.defs('EPSG:26915', EPSG_26915);

export function projectPoint(lon, lat) {
  const [x26915, y26915] = proj4('EPSG:4326', 'EPSG:26915', [lon, lat]);
  const [x3857, y3857] = proj4('EPSG:4326', 'EPSG:3857', [lon, lat]);
  return {
    lon,
    lat,
    x26915,
    y26915,
    x3857,
    y3857,
    // TODO(stl-3d-engine): temporary back-compat aliases for
    // src/utils/saNeighborhood3d.js, which still does its internal voxel
    // grid math in the old Cameron County feet-based CRS field names
    // (x2279/y2279). That engine's grid-cell scaling is tuned for feet and
    // needs its own St. Louis data-wiring pass (dedicated design/feature
    // work, out of scope for this rebrand); until then these aliases just
    // point at the metric EPSG:26915 coordinates so it doesn't crash.
    x2279: x26915,
    y2279: y26915
  };
}
