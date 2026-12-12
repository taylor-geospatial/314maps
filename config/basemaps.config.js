// Map configuration for 314maps (St. Louis, Missouri).
//
// Vector basemaps from CARTO plus Esri World Imagery for aerial context.

const BASEMAPS = [
  {
    url: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
    title: 'Light (Positron)',
  },
  {
    url: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json',
    title: 'Streets (Voyager)',
  },
  {
    url: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
    title: 'Dark (Dark Matter)',
  },
  {
    title: 'Imagery (Esri)',
    raster: true,
    attribution: 'Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
  },
];

// St. Louis city bbox: [-90.36, 38.49, -90.13, 38.81]; region (city + county +
// near Metro East) bbox: [-90.75, 38.35, -89.95, 38.95].
//
// maxBounds caps how far the map can zoom out while keeping the city and
// St. Louis County visible on ultrawide displays.
export const MAP_CONSTRAINTS = {
  center: [-90.2, 38.63],
  zoom: 11,
  minZoom: 8,
  maxZoom: 19,
  maxBounds: [[-90.9, 38.2], [-89.8, 39.1]],
  cooperativeGestures: true,
};

export default function configureBasemap() {
  return BASEMAPS;
}
