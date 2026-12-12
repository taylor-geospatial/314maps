// Home view, starter picks, and provenance links for 956maps (Cameron County, TX).
//
// Categories, datasets, counts and thumbnails come from the catalog index at
// runtime. This file holds only what the catalog does not express.

function resolveRuntimeSiteUrl() {
  if (typeof __SITE_URL__ !== 'undefined') {
    return String(__SITE_URL__).replace(/\/+$/, '');
  }
  const env = typeof process !== 'undefined' && process?.env ? process.env : null;
  if (env && (env.SITE_ORIGIN || env.SITE_BASE_PATH || env.SB_pathPrefix)) {
    const rawBase = env.SB_pathPrefix || env.SITE_BASE_PATH || '/';
    const trimmed = String(rawBase).trim().replace(/^\/+|\/+$/g, '');
    const base = trimmed ? `/${trimmed}/` : '/';
    const origin = String(env.SITE_ORIGIN || (base === '/' ? 'https://956maps.com' : 'https://isaaccorley.github.io')).replace(/\/+$/, '');
    return (base === '/' ? origin : `${origin}${base}`).replace(/\/+$/, '');
  }
  return 'https://956maps.com';
}

const SITE_URL = resolveRuntimeSiteUrl();

const CATALOG_BASE_URL = (
  typeof __CATALOG_BASE_URL__ !== 'undefined'
    ? __CATALOG_BASE_URL__
    : (typeof process !== 'undefined' && process?.env?.CATALOG_BASE_URL) || 'https://data.source.coop/isaaccorley/956maps'
).replace(/\/+$/, '');

export default {
  totalCollections: 262,

  // Datasets linked under the search box as starting points, by exact catalog collection id.
  starterIds: [
    'cameron-cad-parcels-2026',
    'fema-nfhl-flood-zones',
    'cob-zoning-districts'
  ],

  // Curated Cameron County places users can click to try live address lookup.
  starterPlaces: [
    {
      kind: 'landmark',
      kindLabel: 'Landmark',
      label: 'Starbase — 1 Rocket Rd',
      subtitle: 'Boca Chica · SpaceX Starbase',
      lon: -97.1544,
      lat: 25.9972,
      postal: '78521',
      source: 'starter'
    },
    {
      kind: 'landmark',
      kindLabel: 'Landmark',
      label: 'Point Isabel Lighthouse',
      subtitle: 'Historic Port Isabel · Laguna Madre',
      lon: -97.2072,
      lat: 26.0779,
      postal: '78578',
      source: 'starter'
    },
    {
      kind: 'neighborhood',
      kindLabel: 'Neighborhood',
      label: 'Downtown Brownsville',
      subtitle: 'Historic Market Square · Brownsville',
      lon: -97.4975,
      lat: 25.9017,
      postal: '78520',
      source: 'starter'
    }
  ],

  // Plain-English titles and concise resident-facing blurbs for flagship Cameron County datasets.
  // Underlying agency titles remain searchable via keywords/original titles.
  datasetCopy: {
    'cameron-cad-parcels-2026': {
      title: 'Property parcels (CCAD 2026)',
      source: 'Cameron Appraisal District · Brownsville GIS',
      blurb: 'All 188,017 countywide property parcels across 19 cities and unincorporated Cameron County with valuations, year built, and legal descriptions.'
    },
    'usa-structures-buildings': {
      title: 'Building footprints',
      source: 'FEMA / ORNL USA Structures',
      blurb: '145,243 Cameron County building footprints with occupancy class, primary use, and square footage.'
    },
    'fema-nfhl-flood-zones': {
      title: 'FEMA flood hazard & VE zones',
      source: 'FEMA National Flood Hazard Layer',
      blurb: 'Mapped 100-year and 500-year floodplains, floodways, and coastal Zone VE wave-action zones across Cameron County.'
    },
    'noaa-slosh-storm-surge': {
      title: 'Hurricane storm surge (SLOSH Cat 1–5)',
      source: 'NOAA National Hurricane Center',
      blurb: 'Category 1, 3, and 5 hurricane storm-surge inundation raster envelopes across Laguna Madre, South Padre Island, and coastal Cameron County.'
    },
    'noaa-slr-inundation': {
      title: 'Sea level rise inundation (1–10 ft)',
      source: 'NOAA / USGS 3DEP Coastal LiDAR',
      blurb: 'Hydrologically connected coastal low-lying inundation polygons at +1, +3, +6, and +10 feet above Mean Higher High Water.'
    },
    'txdot-cameron-evacuation-routes': {
      title: 'Hurricane evacuation routes',
      source: 'TxDOT · Texas Division of Emergency Management',
      blurb: 'Designated coastal hurricane evacuation corridors including US 77 / I-69E, I-2, SH 100, and SH 48.'
    },
    'census-starbase-boundary-2026': {
      title: 'City of Starbase official boundary',
      source: 'U.S. Census TIGERweb BAS 2026',
      blurb: 'Official incorporated municipal boundary of Starbase, TX at Boca Chica following its May 2025 incorporation.'
    },
    'naip-starbase-boca-chica-2024': {
      title: 'Starbase & SPI 60cm aerial imagery',
      source: 'USDA NAIP 2024',
      blurb: 'High-resolution 60cm true-color aerial mosaic of Starbase, Boca Chica, and South Padre Island captured October 2024.'
    },
    'naip-cameron-2024': {
      title: '2024 countywide aerial imagery',
      source: 'USDA NAIP · Microsoft Planetary Computer',
      blurb: 'Countywide 2024 true-color aerial photography mosaic from La Feria and Harlingen to Brownsville and South Padre Island.'
    },
    'usgs-cameron-lidar-dem': {
      title: '5m coastal LiDAR elevation (DEM)',
      source: 'USGS 3DEP Coastal LiDAR',
      blurb: '5-meter bare-earth coastal terrain capturing subtle resaca banks, levees, ship channels, and barrier dunes.'
    },
    'cob-zoning-districts': {
      title: 'Brownsville zoning districts',
      source: 'City of Brownsville GIS',
      blurb: 'Municipal zoning districts across Brownsville specifying permitted residential, mixed-use, commercial, and industrial uses.'
    },
    'harlingen-zoning': {
      title: 'Harlingen zoning districts',
      source: 'City of Harlingen GIS',
      blurb: '25,450 parcel-level zoning classifications across Harlingen and the mid-Valley commercial corridor.'
    },
    'spi-zoning': {
      title: 'South Padre Island zoning',
      source: 'City of South Padre Island',
      blurb: 'Coastal resort, bayfront, and residential zoning districts on South Padre Island.'
    },
    'la-feria-zoning': {
      title: 'La Feria zoning districts',
      source: 'City of La Feria GIS',
      blurb: 'Official municipal zoning districts across La Feria along the western Cameron I-2 corridor.'
    },
    'cameron-elections-2024-precincts': {
      title: '2024 general election precinct results',
      source: 'Cameron County Elections Department',
      blurb: 'All 101 voting precincts mapped with 2024 presidential, U.S. Senate, and congressional vote counts and margins.'
    },
    'cameron-municipal-crime-rates-2025': {
      title: 'Municipal & county crime rates (2025)',
      source: 'Texas DPS · FBI NIBRS',
      blurb: '2025 offense counts, per-100k rates, clearances, and TCOLE stops across 20 Cameron County municipal and sheriff jurisdictions.'
    },
    'fbi-nibrs-cameron-incidents': {
      title: 'FBI NIBRS crime incidents (31 agencies)',
      source: 'FBI Crime Data Explorer · Texas DPS',
      blurb: '160,890 reported NIBRS crime offenses across all 31 Cameron County municipal, ISD, port, and county law-enforcement agencies.'
    },
    'tx-oag-colonias-2020': {
      title: 'Colonias boundaries & infrastructure',
      source: 'Texas Attorney General · TWDB',
      blurb: '172 mapped Cameron County colonias with water, wastewater, platting, and infrastructure status classifications.'
    },
    'cameron-cities-2026': {
      title: 'Incorporated municipalities (19 cities)',
      source: 'Cameron County GIS · U.S. Census',
      blurb: 'All 19 incorporated Cameron County cities including Brownsville, Harlingen, San Benito, South Padre Island, Port Isabel, and Starbase.'
    },
    'cameron-commissioner-precincts': {
      title: 'Commissioner precincts',
      source: 'Cameron County GIS',
      blurb: 'The four Cameron County Commissioners Court precincts covering all municipalities and rural areas.'
    },
    'tea-cameron-schools': {
      title: 'Public & charter schools (2025 A–F)',
      source: 'Texas Education Agency',
      blurb: '160 public and charter campuses across BISD, HCISD, SBCISD, LFCISD, PIISD, and all Cameron ISDs with 2025 A–F ratings.'
    },
    'tea-cameron-school-districts-2026': {
      title: 'Independent school districts (2026)',
      source: 'Texas Education Agency',
      blurb: 'Official boundaries of all 10 Cameron County Independent School Districts.'
    },
    'usda-ssurgo-soils': {
      title: 'Soil survey & coastal clay (SSURGO)',
      source: 'USDA NRCS SSURGO',
      blurb: 'Soil types, drainage, shrink-swell clay behavior, hydrologic groups, and prime farmland classes across Cameron County.'
    },
    'usda-cropland-2024': {
      title: '2024 cropland & land cover (30m)',
      source: 'USDA NASS Cropland Data Layer',
      blurb: '30-meter cotton, grain sorghum, citrus, coastal marsh, water, and developed land cover.'
    },
    'nhdplus-waterbodies': {
      title: 'Resacas, lakes & waterbodies',
      source: 'USGS NHDPlus High-Resolution',
      blurb: '3,414 mapped oxbow resacas, coastal ponds, Laguna Madre inlets, and irrigation reservoirs.'
    },
    'cob-resacas': {
      title: 'Brownsville resacas',
      source: 'City of Brownsville GIS',
      blurb: 'Historic Rio Grande oxbow resaca channels winding through Brownsville neighborhoods.'
    },
    'usfws-nwi-wetlands': {
      title: 'Coastal & resaca wetlands (NWI)',
      source: 'U.S. Fish & Wildlife Service',
      blurb: '11,453 estuarine marshes, tidal flats, resaca wetlands, and Laguna Madre coastal habitats.'
    },
    'usace-nld-levees': {
      title: 'Rio Grande flood-control levees',
      source: 'USACE National Levee Database · IBWC',
      blurb: 'Accredited Lower Rio Grande levee system protecting 288,000+ residents and 90,000+ structures.'
    },
    'fcc-bdc-cameron-h3': {
      title: 'Broadband & fiber availability (FCC H3)',
      source: 'FCC Broadband Data Collection',
      blurb: '1,622 H3-8 hexagons measuring broadband-serviceable locations, fiber reach, and provider competition.'
    },
    'cdc-places-cameron-2025': {
      title: 'Chronic disease & health outcomes (CDC)',
      source: 'CDC PLACES 2025',
      blurb: 'Census-tract prevalence of diabetes, uninsurance, obesity, hypertension, and preventive care across 119 tracts.'
    },
    'census-acs5-cameron-2024': {
      title: 'Census ACS demographics & income',
      source: 'U.S. Census Bureau ACS 5-Year (2024)',
      blurb: 'Tract-level population, median household income, home values, child poverty, and housing tenure across 121 tracts.'
    },
    'rgvmpo-collisions-severity': {
      title: 'Traffic collisions by severity',
      source: 'RGVMPO · TxDOT CRIS',
      blurb: '6,884 geocoded injury and fatal traffic collisions across Cameron County highways and city streets.'
    },
    'bts-cameron-border-crossings': {
      title: 'International border crossings',
      source: 'U.S. Bureau of Transportation Statistics',
      blurb: 'Monthly personal vehicle, commercial truck, bus, and pedestrian traffic at Brownsville and Los Indios ports of entry.'
    }
  },

  // Canonical fallback titles and descriptions for catalog categories.
  // Live catalog subcatalogs override these when present in index.json.
  categories: {
    'parcels-and-property': {
      title: 'Parcels & Property',
      description: 'Appraisal parcels, zoning districts, subdivisions, plats, building footprints, and land use layers across Cameron County.'
    },
    'environment-and-water': {
      title: 'Environment & Water',
      description: 'FEMA coastal & inland floodplains, NOAA sea level rise, resacas and watersheds, USDA soils, wetlands, wildlife refuges, and TCEQ environmental monitoring.'
    },
    'starbase-and-energy': {
      title: 'Starbase & Energy',
      description: 'SpaceX Starbase municipal boundaries, FAA airspace and obstacles, Port of Brownsville LNG terminals, wind turbines, pipelines, and ERCOT grid infrastructure.'
    },
    'transportation-and-borders': {
      title: 'Transportation & Borders',
      description: 'International border bridges, hurricane evacuation routes, 9-1-1 streets, transit routes, trails, rail, and Port of Brownsville ship channel.'
    },
    'safety-and-emergency': {
      title: 'Safety & Emergency',
      description: '2025 municipal crime rates, 31-agency FBI NIBRS offenses, TCOLE traffic stops, collisions, fire stations, hospitals, and law enforcement.'
    },
    'economy-and-housing': {
      title: 'Economy & Housing',
      description: 'Census ACS demographics, CDC PLACES health outcomes, colonias boundaries, HUD Fair Market Rents, SNAP retailers, and Texas Comptroller business records.'
    },
    'civic-and-boundaries': {
      title: 'Civic & Boundaries',
      description: 'All 19 incorporated cities including Starbase, 35 CDPs, 17 ZCTAs, 2024 election precincts, TEA schools, commissioner precincts, and building permits.'
    },
    'infrastructure-and-utilities': {
      title: 'Infrastructure & Utilities',
      description: 'FCC broadband availability, USACE Rio Grande levees, drainage and irrigation districts, water/sewer CCNs, and Brownsville PUB utilities.'
    },
    'imagery-and-elevation': {
      title: 'Imagery & Elevation',
      description: 'Cloud-Optimized GeoTIFFs: 2024 USDA NAIP countywide & 60cm Starbase aerial mosaics, 5m USGS 3DEP coastal LiDAR DEM, NOAA SLOSH storm surge, and USDA cropland.'
    }
  },

  // Base URL for index.json, live lookup fetches, and fallback snippets.
  siteUrl: SITE_URL,
  llmsUrl: `${SITE_URL}/llms.txt`,
  catalogBaseUrl: CATALOG_BASE_URL,
  gazetteerCollectionUrl: `${CATALOG_BASE_URL}/civic-and-boundaries/cameron-gazetteer/collection.json`,
  qgisPluginUrl: 'https://plugins.qgis.org/plugins/portolan_registry_qgis/',

  officialSiteUrl: 'https://www.cameroncountytx.gov/',
  gisHubUrl: 'https://www.brownsvilletx.gov/196/GIS-Mapping',
  builderName: 'Isaac Corley',
  builderUrl: 'https://isaac.earth',

  // Footer link columns rendered by SaFooter (mounted in widgets.config.js).
  footer: {
    columns: [
      {
        title: 'Local data',
        links: [
          { label: 'Cameron County', url: 'https://www.cameroncountytx.gov/' },
          { label: 'City of Brownsville GIS', url: 'https://www.brownsvilletx.gov/196/GIS-Mapping' },
          { label: 'City of Harlingen', url: 'https://www.harlingentx.gov/' }
        ]
      },
      {
        title: 'Open catalog',
        links: [
          { label: 'Static dataset directory', url: `${SITE_URL}/datasets/` },
          { label: 'For AI & LLMs (llms.txt)', url: `${SITE_URL}/llms.txt` },
          { label: 'Full LLM catalog (llms-full.txt)', url: `${SITE_URL}/llms-full.txt` }
        ]
      },
      {
        title: 'Data access',
        links: [
          { label: 'STAC catalog root', url: `${CATALOG_BASE_URL}/catalog.json` },
          { label: 'Catalog index (JSON)', url: `${CATALOG_BASE_URL}/index.json` },
          { label: 'Portolan QGIS plugin', url: 'https://plugins.qgis.org/plugins/portolan_registry_qgis/' }
        ]
      }
    ]
  }
};
