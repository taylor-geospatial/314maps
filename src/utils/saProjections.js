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
    y3857
  };
}
