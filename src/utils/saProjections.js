// Coordinate projection helpers for Cameron County & South Texas spatial lookups.
//
// Projects WGS84 (lon, lat) once in JS via proj4 so in-browser queries can run
// native-CRS bbox pruning and point checks with zero PROJ grids.

import proj4 from 'proj4';
import { isInBexar, isInCameron } from './saConstants';

export { isInBexar, isInCameron };

// NAD83 / NAD83(2011) Texas South Zone (ftUS) — Cameron County FIPS 48061
const EPSG_2279 =
  '+proj=lcc +lat_0=25.6666666666667 +lon_0=-98.5 +lat_1=27.8333333333333 ' +
  '+lat_2=26.1666666666667 +x_0=300000.0000000001 +y_0=5000000.000000001 ' +
  '+ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=us-ft +no_defs +type=crs';

proj4.defs('EPSG:2279', EPSG_2279);
proj4.defs('EPSG:6589', EPSG_2279);

export function projectPoint(lon, lat) {
  const [x2279, y2279] = proj4('EPSG:4326', 'EPSG:2279', [lon, lat]);
  const [x3857, y3857] = proj4('EPSG:4326', 'EPSG:3857', [lon, lat]);
  return { lon, lat, x2279, y2279, x3857, y3857 };
}
