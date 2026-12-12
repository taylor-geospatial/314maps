// Map configuration for 956maps (Cameron County, South Texas).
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

// Cameron County spans roughly [-97.92, 25.82] to [-97.10, 26.44].
//
// maxBounds caps how far the map can zoom out while keeping the full county
// and adjacent Gulf / Laguna Madre coast visible on ultrawide displays.
export const MAP_CONSTRAINTS = {
  center: [-97.4975, 26.0500],
  zoom: 10,
  minZoom: 8,
  maxZoom: 19,
  maxBounds: [[-99.6, 24.8], [-95.5, 27.5]],
  cooperativeGestures: true,
};

export default function configureBasemap() {
  return BASEMAPS;
}
