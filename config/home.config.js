// Home view, starter picks, and provenance links for 314maps (St. Louis, MO).
//
// Categories, datasets, counts and thumbnails come from the catalog index at
// runtime. This file holds only what the catalog does not express.

function resolveRuntimeSiteUrl() {
  if (typeof __SITE_URL__ !== 'undefined') {
    return String(__SITE_URL__).replace(/\/+$/, '');
  }
  const env = typeof process !== 'undefined' && process?.env ? process.env : null;
  if (env && (env.SITE_ORIGIN || env.SITE_BASE_PATH || env.SB_pathPrefix)) {
    const rawBase = env.SB_pathPrefix || env.SITE_BASE_PATH || '/314maps/';
    const trimmed = String(rawBase).trim().replace(/^\/+|\/+$/g, '');
    const base = trimmed ? `/${trimmed}/` : '/';
    const origin = String(env.SITE_ORIGIN || 'https://research.taylorgeospatial.org').replace(/\/+$/, '');
    return (base === '/' ? origin : `${origin}${base}`).replace(/\/+$/, '');
  }
  return 'https://research.taylorgeospatial.org/314maps';
}

const SITE_URL = resolveRuntimeSiteUrl();

const CATALOG_BASE_URL = (
  typeof __CATALOG_BASE_URL__ !== 'undefined'
    ? __CATALOG_BASE_URL__
    : (typeof process !== 'undefined' && process?.env?.CATALOG_BASE_URL) || 'https://data.source.coop/tge-labs/314maps'
).replace(/\/+$/, '');

export default {
  // 91 collections (city + county mirrors), matching `collection_count` in
  // the live catalog index as of 2026-12-12
  // (https://data.source.coop/tge-labs/314maps/index.json). The UI already
  // reads the live count wherever it can -- src/components/SaHome.vue's
  // `entries.length` drives the "N city and regional datasets" hero copy
  // dynamically from the fetched index/catalog, not from this constant.
  // This value is only a copy/SEO fallback for code paths that cannot fetch
  // index.json. The catalog is growing; bump this number if it drifts
  // noticeably from the live index.
  totalCollections: 91,

  // Datasets linked under the search box as starting points, by exact catalog index id.
  starterIds: [
    'parcels',
    'lra-property',
    'tornado-damage-2025'
  ],

  // Curated St. Louis places users can click to try live address lookup.
  starterPlaces: [
    {
      kind: 'landmark',
      kindLabel: 'Landmark',
      label: 'Gateway Arch',
      subtitle: 'Gateway Arch National Park · Downtown St. Louis',
      lon: -90.1847,
      lat: 38.6247,
      postal: '63102',
      source: 'starter'
    },
    {
      kind: 'neighborhood',
      kindLabel: 'Neighborhood',
      label: 'Soulard',
      subtitle: 'Historic market district · South St. Louis',
      lon: -90.1994,
      lat: 38.6031,
      postal: '63104',
      source: 'starter'
    },
    {
      kind: 'neighborhood',
      kindLabel: 'Neighborhood',
      label: 'Delmar Loop',
      subtitle: 'Walk of Fame · Delmar Blvd, University City border',
      lon: -90.3030,
      lat: 38.6556,
      postal: '63130',
      source: 'starter'
    },
    {
      kind: 'park',
      kindLabel: 'Park',
      label: "O'Fallon Park",
      subtitle: 'North St. Louis neighborhood & park',
      lon: -90.2203,
      lat: 38.6757,
      postal: '63107',
      source: 'starter'
    }
  ],

  // Topic chips beside the place chips. Every starter chip used to be a place,
  // which undersold the box: it also searches datasets by subject, and nothing
  // on the page said so. These fill the search box instead of opening a
  // briefing, so the chip row doubles as a demonstration of the other half.
  starterTopics: [
    { label: 'vacancy', query: 'vacancy' },
    { label: 'lead pipes', query: 'lead' }
  ],

  // Plain-English titles and concise resident-facing blurbs for flagship St. Louis datasets.
  // Underlying agency titles remain searchable via keywords/original titles.
  datasetCopy: {
    parcels: {
      title: 'Property parcels',
      source: "City of St. Louis — Assessor's Office",
      blurb: 'All 134,298 current and historic property parcels across the City of St. Louis, with ownership, assessed value, land use, and building details.'
    },
    'lra-property': {
      title: 'LRA property (city-owned land)',
      source: 'City of St. Louis — St. Louis Development Corporation',
      blurb: '9,467 parcels held by the Land Reutilization Authority — the city land bank of tax-foreclosed and donated property available for redevelopment or sale.'
    },
    'vacancy-composite': {
      title: 'Parcel vacancy composite',
      source: 'City of St. Louis — St. Louis Development Corporation',
      blurb: '20,694 parcel-level vacancy indicators compiled by SLDC: vacant buildings, condemnations, tax delinquency, LRA ownership, and private vacancy.'
    },
    'market-value-analysis': {
      title: 'Market Value Analysis (2024)',
      source: 'City of St. Louis — Community Development Administration',
      blurb: "An in-depth study and mapping of St. Louis's housing market, revealing the mosaic of market conditions block by block across the city."
    },
    crime: {
      title: 'Crime incidents (NIBRS)',
      source: 'City of St. Louis — Metropolitan Police Department',
      blurb: '389,454 downloadable NIBRS crime incidents published by the St. Louis Metropolitan Police Department.'
    },
    'tornado-damage-2025': {
      title: 'May 2025 tornado damage',
      source: 'City of St. Louis — City Emergency Management Agency',
      blurb: 'NWS/NOAA damage assessment data for the May 2025 St. Louis tornado, with property stabilization and sales status.'
    },
    'csb-311-requests': {
      title: 'Citizen service requests (311)',
      source: "City of St. Louis — Citizens' Service Bureau",
      blurb: "1,518,085 service requests filed with the Citizens' Service Bureau, the city's customer service department for reporting neighborhood issues."
    },
    neighborhoods: {
      title: 'Neighborhood boundaries',
      source: 'City of St. Louis — Planning and Urban Design',
      blurb: "All 88 official City of St. Louis neighborhood boundaries, from the Planning and Urban Design division's GIS."
    },
    'zip-codes': {
      title: 'ZIP codes',
      source: 'City of St. Louis — Information Technology Services Agency',
      blurb: "ZIP code (ZCTA) areas across the City of St. Louis, from the city's boundaries map service."
    },
    'acs-tracts': {
      title: 'Census demographics (ACS, tracts)',
      source: 'U.S. Census Bureau',
      blurb: 'American Community Survey 2020–2024 5-year estimates for all 104 City of St. Louis census tracts: income, insurance, disability, nativity, and more, each with its margin of error.'
    },
    'holc-redlining': {
      title: 'HOLC redlining grades (1930s)',
      source: 'Mapping Inequality, Digital Scholarship Lab, University of Richmond',
      blurb: "The 1930s Home Owners' Loan Corporation residential security grades for St. Louis — the historical map behind modern redlining research."
    },
    floodplain: {
      title: 'Floodplain areas',
      source: 'City of St. Louis — Information Technology Services Agency',
      blurb: "Mapped floodplain areas across the City of St. Louis, from the city's floodplain map service."
    },
    'city-trees': {
      title: 'City trees (planting sites)',
      source: 'City of St. Louis — Forestry',
      blurb: '135,241 mapped street and park tree planting sites managed by the Forestry Division, including vacant sites.'
    },
    'business-licenses': {
      title: 'Business licenses',
      source: 'City of St. Louis — St. Louis Development Corporation',
      blurb: "6,239 active City of St. Louis business licenses, as of October 2025."
    },
    parks: {
      title: 'City parks',
      source: 'City of St. Louis — Parks',
      blurb: '117 city parks with amenities and amenity attributes, from the Parks division.'
    }
  },

  // Canonical fallback titles and descriptions for catalog categories.
  // Live catalog subcatalogs override these when present in index.json.
  categories: {
    'property-and-land': {
      title: 'Property & Land',
      description: 'Parcels and their history, zoning, land use, city blocks, property sales and tax records, tax abatements, and the Overture address and building-footprint extracts that sit on top of them.'
    },
    'vacancy-and-blight': {
      title: 'Vacancy & Blight',
      description: "Land Reutilization Authority holdings, the city's parcel-level vacancy composite, and the Market Value Analysis — the layers used together to map abandonment, blight, and reinvestment potential."
    },
    'housing-and-permits': {
      title: 'Housing & Permits',
      description: 'Occupancy, electrical, mechanical, and plumbing permit records from the City of St. Louis Building Division — the permit trail behind construction, renovation, and reoccupation.'
    },
    'safety-and-emergency': {
      title: 'Safety & Emergency',
      description: 'SLMPD NIBRS crime incidents, police districts, outdoor warning siren locations, and 2025 tornado damage, alongside St. Louis County 911 zones, fire districts, and police coverage.'
    },
    'services-and-infrastructure': {
      title: 'Services & Infrastructure',
      description: "Citizens' Service Bureau 311 requests, street centerlines and permits, street sweeping, parking meters, bike infrastructure, lead service line risk, and Overture transportation extracts."
    },
    'people-and-equity': {
      title: 'People & Equity',
      description: 'American Community Survey estimates, LODES jobs and commute flows, CDC PLACES health measures, 1930s HOLC redlining grades, and animal bite reports.'
    },
    'environment-and-risk': {
      title: 'Environment & Risk',
      description: 'Floodplains and flood control structures, the citywide street tree and Forest Park tree inventories, Overture land/water extracts, and FEMA flood hazard areas for St. Louis County.'
    },
    'economy-and-business': {
      title: 'Economy & Business',
      description: 'Business licenses, development-incentive geographies (CIDs, SBDs, TIF districts, opportunity zones), tax sales, the Port Authority district, and Overture places.'
    },
    'civic-and-boundaries': {
      title: 'Civic & Boundaries',
      description: 'City and county boundaries, neighborhoods, wards past and present, ZIP codes, election precincts, polling places and results, and St. Louis County municipalities.'
    },
    'community-and-culture': {
      title: 'Community & Culture',
      description: 'Schools, city and county parks, local and national historic districts and landmarks, and registered neighborhood organizations.'
    }
  },

  // Base URL for index.json, live lookup fetches, and fallback snippets.
  siteUrl: SITE_URL,
  llmsUrl: `${SITE_URL}/llms.txt`,
  catalogBaseUrl: CATALOG_BASE_URL,
  // CDN-cached mirrors of each collection's thumbnail.png, served by the
  // Portolan tile service (tiles.portolan-sdi.org PR #58): the publisher
  // host serves thumbnails uncacheable (cache-control: private, no-cache),
  // so ~50 of them revalidate on every page view there, while these are
  // edge-cached a day. Path: {base}/{catalog}/{subcatalog}/{id}/thumbnail.png;
  // a collection the CDN has not mirrored 404s, and SaDatasetRow falls back
  // to the publisher URL. Discovery: https://tiles.portolan-sdi.org/thumbnails/index
  thumbnailCdnBase: 'https://tiles.portolan-sdi.org/thumbnails',
  thumbnailCdnCatalog: 'x-314maps',
  // Not yet published upstream; saGeocoder.js falls back gracefully when this 404s.
  gazetteerCollectionUrl: 'https://data.source.coop/tge-labs/st-louis-open-data-mirror/government/stlouis-gazetteer/collection.json',
  qgisPluginUrl: 'https://plugins.qgis.org/plugins/portolan_registry_qgis/',

  officialSiteUrl: 'https://www.stlouis-mo.gov/',
  gisHubUrl: 'https://www.stlouis-mo.gov/data/',
  builderName: 'Taylor Geospatial Engine',
  builderUrl: 'https://taylorgeospatial.org',
  // The GitHub org, for the About popover (SaAboutPanel.vue) -- not yet
  // linked anywhere else in the app; README.md links the specific repos.
  githubOrgUrl: 'https://github.com/taylor-geospatial',
  githubRepoUrl: 'https://github.com/taylor-geospatial/314maps',

  // Footer link columns rendered by SaFooter (mounted in widgets.config.js).
  footer: {
    columns: [
      {
        title: 'St. Louis',
        links: [
          { label: 'City of St. Louis', url: 'https://www.stlouis-mo.gov/' },
          { label: 'City Open Data Portal', url: 'https://www.stlouis-mo.gov/data/' },
          { label: 'St. Louis Data Browser', url: 'https://research.taylorgeospatial.org/stlouis-data-browser/' }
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
          { label: 'Taylor Geospatial Engine', url: 'https://taylorgeospatial.org' },
          { label: 'Portolan QGIS plugin', url: 'https://plugins.qgis.org/plugins/portolan_registry_qgis/' }
        ]
      }
    ]
  }
};
