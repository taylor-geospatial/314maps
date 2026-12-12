// Curated cross-dataset Cameron County & South Texas questions for AI agents.
//
// All 50 questions pair live GeoParquet / COG layers on 956maps with precomputed
// DuckDB answers and interactive MapLibre visualizations in public/answers/.

import homeConfig from '../../config/home.config.js';

export const TOTAL_AGENT_QUESTIONS = 50;

export const QUESTION_THEMES = [
  {
    id: 'starbase-aerospace',
    shortLabel: 'Starbase & Space',
    label: 'Starbase TX, SpaceX & Aerospace',
    tone: 'clay',
    count: 8
  },
  {
    id: 'lng-energy-grid',
    shortLabel: 'LNG & Energy Grid',
    label: 'LNG Boom, Wind Energy & Data Center Grid',
    tone: 'clay',
    count: 7
  },
  {
    id: 'coastal-surge-flood',
    shortLabel: 'Surge & Flood',
    label: 'Hurricanes, Storm Surge, Levees & Resacas',
    tone: 'teal',
    count: 7
  },
  {
    id: 'elections-border-trade',
    shortLabel: '2024 Vote & Border',
    label: '2024 Election Flip & Border Crossroads',
    tone: 'teal',
    count: 6
  },
  {
    id: 'colonias-housing-ej',
    shortLabel: 'Colonias & Housing',
    label: 'Colonias, Housing, Lead Pipes & Environmental Justice',
    tone: 'clay',
    count: 7
  },
  {
    id: 'policing-safety',
    shortLabel: 'Policing & Safety',
    label: 'Public Safety, Policing & 31-Agency Crime',
    tone: 'clay',
    count: 5
  },
  {
    id: 'health-schools-economy',
    shortLabel: 'Health & Schools',
    label: 'Health, Schools, Broadband & Economy',
    tone: 'teal',
    count: 5
  },
  {
    id: 'ecology-ag-coast',
    shortLabel: 'Ecology & Coast',
    label: 'Laguna Madre Ecology, Agriculture & Coastal Gems',
    tone: 'teal',
    count: 5
  }
];

export const THEME_BY_ID = Object.freeze(
  Object.fromEntries(QUESTION_THEMES.map(theme => [theme.id, theme]))
);

export const DATASET_SUBCATALOGS = {
  'bpub-lead-service-lines': 'infrastructure-and-utilities',
  'bpub-resaca-systems': 'environment-and-water',
  'bpub-resaca-water-quality': 'environment-and-water',
  'brownsville-lng-terminals': 'starbase-and-energy',
  'bts-cameron-border-crossings': 'transportation-and-borders',
  'bts-ntad-spaceports-starbase': 'starbase-and-energy',
  'bts-ntm-transit-routes': 'transportation-and-borders',
  'bts-rail-network': 'transportation-and-borders',
  'cameron-cad-parcels-2026': 'parcels-and-property',
  'cameron-ccdd5-ditches': 'infrastructure-and-utilities',
  'cameron-ccid2-canals': 'infrastructure-and-utilities',
  'cameron-ccn-sewer': 'infrastructure-and-utilities',
  'cameron-cities-2026': 'civic-and-boundaries',
  'cameron-early-voting-locations': 'civic-and-boundaries',
  'cameron-elections-2024-precincts': 'civic-and-boundaries',
  'cameron-fire-ems-stations': 'safety-and-emergency',
  'cameron-hospitals': 'safety-and-emergency',
  'cameron-irrigation-districts': 'infrastructure-and-utilities',
  'cameron-municipal-crime-rates-2025': 'safety-and-emergency',
  'cdc-places-cameron-2025': 'economy-and-housing',
  'cejst-justice40-cameron': 'environment-and-water',
  'census-acs5-cameron-2024': 'economy-and-housing',
  'census-lodes8-cameron-od-2023': 'economy-and-housing',
  'census-lodes8-cameron-wac-2023': 'economy-and-housing',
  'census-starbase-boundary-2026': 'starbase-and-energy',
  'census-tiger-cameron-tracts': 'civic-and-boundaries',
  'census-tiger-cameron-zctas': 'civic-and-boundaries',
  'cms-cameron-healthcare-providers': 'civic-and-boundaries',
  'cob-bike-facilities': 'transportation-and-borders',
  'cob-building-footprints': 'parcels-and-property',
  'cob-building-permits': 'civic-and-boundaries',
  'cob-downtown-renaissance': 'parcels-and-property',
  'cob-ebfe-flood-risk': 'environment-and-water',
  'cob-historic-district': 'parcels-and-property',
  'cob-tirz-downtown': 'economy-and-housing',
  'eia-power-plants': 'starbase-and-energy',
  'epa-ejscreen-v232': 'environment-and-water',
  'epa-frs-regulated-facilities': 'environment-and-water',
  'epa-npdes-permits': 'starbase-and-energy',
  'epa-walkability-cameron': 'transportation-and-borders',
  'faa-airports-heliports': 'transportation-and-borders',
  'faa-class-airspace': 'starbase-and-energy',
  'faa-digital-obstacles': 'starbase-and-energy',
  'faa-uas-facility-maps': 'starbase-and-energy',
  'fbi-cameron-cargo-theft': 'safety-and-emergency',
  'fbi-cameron-police-staffing': 'safety-and-emergency',
  'fbi-nibrs-cameron-arrests': 'safety-and-emergency',
  'fbi-nibrs-cameron-incidents': 'safety-and-emergency',
  'fcc-bdc-cameron-h3': 'infrastructure-and-utilities',
  'fema-nfhl-flood-zones': 'environment-and-water',
  'fhfa-hpi-brownsville-harlingen': 'economy-and-housing',
  'harlingen-cip': 'infrastructure-and-utilities',
  'harlingen-commercial-plan-review': 'civic-and-boundaries',
  'harlingen-detention-ponds': 'infrastructure-and-utilities',
  'harlingen-flum': 'parcels-and-property',
  'harlingen-residential-plan-review': 'civic-and-boundaries',
  'harlingen-subdivisions': 'parcels-and-property',
  'hhsc-cameron-childcare': 'civic-and-boundaries',
  'hifld-cellular-towers': 'infrastructure-and-utilities',
  'hifld-substations': 'starbase-and-energy',
  'hifld-transmission-lines': 'starbase-and-energy',
  'hrsa-cameron-fqhc': 'civic-and-boundaries',
  'hud-assisted-housing-cameron': 'economy-and-housing',
  'hud-chas-cameron': 'economy-and-housing',
  'hud-hcv-tracts-cameron': 'economy-and-housing',
  'hud-lihtc-cameron': 'economy-and-housing',
  'hud-opportunity-zones-cameron': 'economy-and-housing',
  'hud-safmr-cameron-2026': 'economy-and-housing',
  'naip-starbase-boca-chica-2024': 'imagery-and-elevation',
  'noaa-hurricane-tracks': 'environment-and-water',
  'noaa-laguna-madre-seagrass': 'environment-and-water',
  'noaa-slosh-storm-surge': 'imagery-and-elevation',
  'noaa-slr-inundation': 'environment-and-water',
  'port-brownsville-dredge-areas': 'infrastructure-and-utilities',
  'port-brownsville-ship-channel': 'transportation-and-borders',
  'rgvmpo-cameron-bike-crashes': 'safety-and-emergency',
  'rgvmpo-caracara-trails': 'transportation-and-borders',
  'rgvmpo-collisions-severity': 'safety-and-emergency',
  'rgvmpo-freight-network': 'transportation-and-borders',
  'rgvmpo-tasa-projects': 'transportation-and-borders',
  'rgvmpo-tip-2027-2030': 'transportation-and-borders',
  'rgvmpo-txdot-aadt': 'transportation-and-borders',
  'rrc-lpgas-sites': 'starbase-and-energy',
  'rrc-oil-gas-wells': 'starbase-and-energy',
  'rrc-regulated-pipelines': 'starbase-and-energy',
  'spi-beach-accesses': 'environment-and-water',
  'spi-beach-parking': 'transportation-and-borders',
  'spi-flood-zones': 'environment-and-water',
  'spi-tirz': 'economy-and-housing',
  'spi-zoning': 'parcels-and-property',
  'starbase-city-limits': 'starbase-and-energy',
  'tceq-emergency-spills': 'environment-and-water',
  'tceq-environmental-complaints': 'environment-and-water',
  'tceq-lpst-sites': 'environment-and-water',
  'tceq-sanitary-sewer-overflows': 'environment-and-water',
  'tceq-wastewater-permits': 'starbase-and-energy',
  'tcole-cameron-traffic-stops': 'safety-and-emergency',
  'tea-cameron-school-districts-2026': 'civic-and-boundaries',
  'tea-cameron-schools': 'civic-and-boundaries',
  'tpwd-conservation-areas': 'environment-and-water',
  'twdb-brackish-groundwater': 'environment-and-water',
  'twdb-well-driller-reports': 'environment-and-water',
  'tx-cameron-tabc-alcohol-licenses': 'economy-and-housing',
  'tx-comptroller-cameron-mixed-beverage': 'economy-and-housing',
  'tx-dps-cameron-cch-statutes': 'safety-and-emergency',
  'tx-oag-cameron-custodial-deaths': 'safety-and-emergency',
  'tx-oag-cameron-officer-shootings': 'safety-and-emergency',
  'tx-oag-colonias-2020': 'economy-and-housing',
  'tx-oca-cameron-criminal-caseloads': 'safety-and-emergency',
  'txdot-border-crossings': 'transportation-and-borders',
  'txdot-cameron-bridges-snbi': 'transportation-and-borders',
  'txdot-cameron-evacuation-routes': 'transportation-and-borders',
  'txdot-cameron-roadway-inventory': 'transportation-and-borders',
  'usa-structures-buildings': 'parcels-and-property',
  'usace-nid-dams': 'environment-and-water',
  'usace-nld-levees': 'infrastructure-and-utilities',
  'usace-principal-ports': 'transportation-and-borders',
  'usda-cropland-2024': 'imagery-and-elevation',
  'usda-snap-cameron-retailers': 'economy-and-housing',
  'usda-ssurgo-soils': 'environment-and-water',
  'usfws-cbrs-units': 'environment-and-water',
  'usfws-critical-habitat': 'environment-and-water',
  'usfws-nwi-wetlands': 'environment-and-water',
  'usfws-wildlife-refuges': 'environment-and-water',
  'usgs-cameron-lidar-dem': 'imagery-and-elevation',
  'uswtdb-wind-turbines': 'starbase-and-energy'
};

const LLMS_URL = homeConfig.llmsUrl;

export const FEATURED_AGENT_QUESTIONS = [
  {
    id: 'starbase-city-limits-parcel-tax-base',
    order: 1,
    featured: true,
    theme: 'starbase-aerospace',
    themeLabel: 'Starbase TX, SpaceX & Aerospace',
    hook: 'Inside America\'s newest company town',
    question: 'How much 2026 appraised property value, industrial vs. residential acreage, and building square footage sits inside the newly incorporated City of Starbase — and where does the official 2026 Census boundary differ from Cameron County\'s incorporation polygon?',
    datasets: ['census-starbase-boundary-2026', 'starbase-city-limits', 'cameron-cad-parcels-2026', 'usa-structures-buildings'],
    datasetLabels: ['Starbase Census Boundary', 'Starbase County Polygon', 'CCAD Parcels (2026)', 'USA Structures Buildings'],
    why: 'Overlaying the newly minted City of Starbase municipal boundaries with 2026 CCAD parcel appraisals and FEMA building footprints puts exact numbers on SpaceX\'s incorporated tax base.',
    agentPrompt: `Read ${LLMS_URL} for census-starbase-boundary-2026, starbase-city-limits, cameron-cad-parcels-2026, and usa-structures-buildings. How much 2026 appraised property value, industrial vs. residential acreage, and building square footage sits inside the newly incorporated City of Starbase — and where does the official 2026 Census boundary differ from Cameron County's incorporation polygon? Compare census-starbase-boundary-2026 (GEOID='4870070', AREALAND, AREAWATER) against starbase-city-limits using ST_SymDifference in EPSG:26914. Spatially join cameron-cad-parcels-2026 (sum market, appraised, acres, group by proptype and statecd) and usa-structures-buildings (count buildings, sum SQFEET, group by OCC_CLS) via ST_Intersects on centroids.`
  },
  {
    id: 'starbase-cat1-cat5-storm-surge-exposure',
    order: 2,
    featured: true,
    theme: 'starbase-aerospace',
    themeLabel: 'Starbase TX, SpaceX & Aerospace',
    hook: 'SpaceX\'s 502-ft launch tower vs. hurricane storm surge',
    question: 'How deep does NOAA SLOSH Category 1, 3, and 5 hurricane storm surge submerge the City of Starbase, SpaceX\'s 502-ft orbital launch tower and 325-ft MegaBay, and surrounding FEMA Zone VE wave-action areas?',
    datasets: ['census-starbase-boundary-2026', 'faa-digital-obstacles', 'fema-nfhl-flood-zones', 'noaa-slosh-storm-surge'],
    datasetLabels: ['Starbase Census Boundary', 'FAA Digital Obstacles', 'FEMA NFHL Flood Zones', 'NOAA SLOSH Storm Surge'],
    why: 'Stacking NOAA SLOSH storm-surge depth rasters under the Starbase city polygon, FAA vertical obstacle inventory, and FEMA coastal velocity zones quantifies hurricane vulnerability at Earth\'s busiest orbital launch site.',
    agentPrompt: `Read ${LLMS_URL} for census-starbase-boundary-2026, faa-digital-obstacles, fema-nfhl-flood-zones, and noaa-slosh-storm-surge. How deep does NOAA SLOSH Category 1, 3, and 5 hurricane storm surge submerge the City of Starbase, SpaceX's 502-ft orbital launch tower and 325-ft MegaBay, and surrounding FEMA Zone VE wave-action areas? Filter faa-digital-obstacles to Starbase (CAST(Long_DD AS DOUBLE) > -97.25 AND CAST(Lat_DD AS DOUBLE) < 26.05, inspect Type_Code, AGL, AMSL). Sample noaa-slosh-storm-surge bands 1–3 (cat1_surge_ft, cat3_surge_ft, cat5_surge_ft) over census-starbase-boundary-2026 and obstacle points, and intersect fema-nfhl-flood-zones (FLD_ZONE, ZONE_SUBTY, STATIC_BFE).`
  },
  {
    id: 'ship-channel-lng-megaprojects-justice40',
    order: 9,
    featured: true,
    theme: 'lng-energy-grid',
    themeLabel: 'LNG Boom, Wind Energy & Data Center Grid',
    hook: 'Who lives within 5 miles of Brownsville\'s LNG export boom?',
    question: 'How many homes, residents, and Justice40 / high-burden EPA EJScreen block groups in Port Isabel, Laguna Heights, and eastern Brownsville sit within 5 miles of the Rio Grande LNG, Texas LNG, and Annova LNG terminal sites?',
    datasets: ['brownsville-lng-terminals', 'cejst-justice40-cameron', 'epa-ejscreen-v232', 'usa-structures-buildings'],
    datasetLabels: ['Brownsville LNG Terminals', 'Justice40 (CEJST) Tracts', 'EPA EJScreen v2.32', 'USA Structures Buildings'],
    why: 'Buffering the three FERC-approved Brownsville Ship Channel LNG export sites against federal Justice40 designations, EJScreen block groups, and individual building footprints quantifies local community exposure.',
    agentPrompt: `Read ${LLMS_URL} for brownsville-lng-terminals, cejst-justice40-cameron, epa-ejscreen-v232, and usa-structures-buildings. How many homes, residents, and Justice40 / high-burden EPA EJScreen block groups in Port Isabel, Laguna Heights, and eastern Brownsville sit within 5 miles of the Rio Grande LNG, Texas LNG, and Annova LNG terminal sites? Create 2-mile and 5-mile buffers around brownsville-lng-terminals (Operator, Cost_Billi, Capacity_B) in EPSG:26914. Intersect with usa-structures-buildings (OCC_CLS, POP_MEDIAN), epa-ejscreen-v232 (ACSTOTPOP, LOWINCPCT, PEOPCOLORPCT, PM25, DSLPM), and cejst-justice40-cameron (SN_C, TC).`
  },
  {
    id: 'cameron-data-center-power-siting-corridors',
    order: 11,
    featured: true,
    theme: 'lng-energy-grid',
    themeLabel: 'LNG Boom, Wind Energy & Data Center Grid',
    hook: 'Where ERCOT power, wind megawatts, and dry ground converge',
    question: 'Where in Cameron County do high-voltage 138–345 kV ERCOT transmission lines, HIFLD substations, and 2,058 MW of utility-scale power plants converge outside FEMA 100-year floodplains for prime data-center or industrial siting?',
    datasets: ['hifld-transmission-lines', 'hifld-substations', 'eia-power-plants', 'fema-nfhl-flood-zones'],
    datasetLabels: ['ERCOT Transmission Lines', 'ERCOT Substations', 'EIA Power Plants', 'FEMA NFHL Flood Zones'],
    why: 'Combining ERCOT grid lines, substation nodes, EIA generation capacity, and FEMA flood zones mirrors how hyperscale data-center developers screen the Rio Grande Valley\'s surplus wind power.',
    agentPrompt: `Read ${LLMS_URL} for hifld-transmission-lines, hifld-substations, eia-power-plants, and fema-nfhl-flood-zones. Where in Cameron County do high-voltage 138–345 kV ERCOT transmission lines, HIFLD substations, and 2,058 MW of utility-scale power plants converge outside FEMA 100-year floodplains for prime data-center or industrial siting? Filter hifld-transmission-lines (VOLTAGE >= 138, VOLT_CLASS, OWNER) and join hifld-substations (NAME, CITY, STATUS) within 500m in EPSG:26914. Sum nearby Total_MW by PrimSource from eia-power-plants within 10 km and flag substations lying outside FEMA SFHA (SFHA_TF = 'T') in fema-nfhl-flood-zones.`
  },
  {
    id: 'cat1-cat3-cat5-surge-coastal-cities-billions',
    order: 16,
    featured: true,
    theme: 'coastal-surge-flood',
    themeLabel: 'Hurricanes, Storm Surge, Levees & Resacas',
    hook: 'How coastal Cameron disappears from Category 1 to Category 5',
    question: 'Across South Padre Island, Port Isabel, Laguna Vista, Bayview, and Starbase, how many buildings and how many billions in 2026 CCAD appraised value get inundated under NOAA SLOSH Category 1, 3, and 5 hurricane storm surge?',
    datasets: ['noaa-slosh-storm-surge', 'cameron-cad-parcels-2026', 'usa-structures-buildings', 'cameron-cities-2026'],
    datasetLabels: ['NOAA SLOSH Storm Surge', 'CCAD Parcels (2026)', 'USA Structures Buildings', '19 Incorporated Cities'],
    why: 'Sampling the 3-band NOAA SLOSH storm-surge COG at every coastal building and 2026 parcel turns abstract hurricane categories into city-by-city dollar and structure exposure.',
    agentPrompt: `Read ${LLMS_URL} for noaa-slosh-storm-surge, cameron-cad-parcels-2026, usa-structures-buildings, and cameron-cities-2026. Across South Padre Island, Port Isabel, Laguna Vista, Bayview, and Starbase, how many buildings and how many billions in 2026 CCAD appraised value get inundated under NOAA SLOSH Category 1, 3, and 5 hurricane storm surge? Sample noaa-slosh-storm-surge bands 1–3 (cat1_surge_ft, cat3_surge_ft, cat5_surge_ft) at centroids of usa-structures-buildings and cameron-cad-parcels-2026 (market, appraised), then spatially assign each feature to cameron-cities-2026 (CITY) to tabulate inundated structures, median surge depth, and total appraised value per storm category.`
  },
  {
    id: 'usibwc-levees-546k-people-behind-the-wall',
    order: 17,
    featured: true,
    theme: 'coastal-surge-flood',
    themeLabel: 'Hurricanes, Storm Surge, Levees & Resacas',
    hook: 'Mapping the low ground protected by USIBWC\'s Rio Grande levees',
    question: 'Behind the three FEMA-accredited USIBWC Lower Rio Grande flood-control levees shielding 546,740 people and 190,000 structures, how many Cameron County buildings sit on low-lying 5m LiDAR ground right behind the levee wall vs. inside unprotected FEMA floodways?',
    datasets: ['usace-nld-levees', 'fema-nfhl-flood-zones', 'usa-structures-buildings', 'usgs-cameron-lidar-dem'],
    datasetLabels: ['USACE Rio Grande Levees', 'FEMA NFHL Flood Zones', 'USA Structures Buildings', 'USGS 5m LiDAR DEM'],
    why: 'Pairing the USACE National Levee Database risk totals with 5-meter bare-earth LiDAR elevation, FEMA flood zones, and building footprints shows exactly what happens if the Rio Grande tops or breaches.',
    agentPrompt: `Read ${LLMS_URL} for usace-nld-levees, fema-nfhl-flood-zones, usa-structures-buildings, and usgs-cameron-lidar-dem. Behind the three FEMA-accredited USIBWC Lower Rio Grande flood-control levees shielding 546,740 people and 190,000 structures, how many Cameron County buildings sit on low-lying 5m LiDAR ground right behind the levee wall vs. inside unprotected FEMA floodways? Inspect usace-nld-levees (system_name, people_at_risk, structures_at_risk, levee_miles, fema_accreditation_rating), buffer levee alignments by 1 km and 3 km in EPSG:26914, count usa-structures-buildings by fema-nfhl-flood-zones (FLD_ZONE, ZONE_SUBTY incl. 'AREA WITH REDUCED FLOOD RISK DUE TO LEVEE'), and sample usgs-cameron-lidar-dem elevations.`
  },
  {
    id: 'cameron-2024-red-flip-income-language-map',
    order: 23,
    featured: true,
    theme: 'elections-border-trade',
    themeLabel: '2024 Election Flip & Border Crossroads',
    hook: 'Inside Cameron County\'s historic 2024 political realignment',
    question: 'Across all 101 Cameron County voting precincts in November 2024 (President, U.S. Senate, and TX-34), how closely did partisan margins track ACS median household income, limited-English share, homeownership, and median age across cities?',
    datasets: ['cameron-elections-2024-precincts', 'census-acs5-cameron-2024', 'cameron-cities-2026'],
    datasetLabels: ['2024 Election Precincts', 'Census ACS 5-Year (2024)', '19 Incorporated Cities'],
    why: 'Area-weighting Census ACS demographic profiles onto Cameron\'s 101 precinct polygons explains the exact socioeconomic geography behind the county\'s 2024 flip (Trump 52.4% vs. Harris 46.7%).',
    agentPrompt: `Read ${LLMS_URL} for cameron-elections-2024-precincts, census-acs5-cameron-2024, and cameron-cities-2026. Across all 101 Cameron County voting precincts in November 2024 (President, U.S. Senate, and TX-34), how closely did partisan margins track ACS median household income, limited-English share, homeownership, and median age across cities? Area-weight census-acs5-cameron-2024 (B19049_001E median income, B16003_calc_pctLE17LEHE limited-English, B25003_calc_pctOwnE homeownership, B01002_001E median age) onto cameron-elections-2024-precincts (precinct_num, pres_rep_pct, pres_dem_pct, pres_margin_r_minus_d_pct, sen_margin_r_minus_d_pct, house_margin_r_minus_d_pct), tagged by cameron-cities-2026 (CITY).`
  },
  {
    id: '624m-border-crossings-freight-and-crashes',
    order: 26,
    featured: true,
    theme: 'elections-border-trade',
    themeLabel: '2024 Election Flip & Border Crossroads',
    hook: '30 years of border volume colliding with freight crash hotspots',
    question: 'With over 624 million cumulative inbound crossings at Brownsville and 146 million at Progreso since 1996, how do commercial truck and pedestrian flows at Cameron\'s four international bridges align with severe crashes along RGVMPO freight corridors?',
    datasets: ['bts-cameron-border-crossings', 'txdot-border-crossings', 'rgvmpo-freight-network', 'rgvmpo-collisions-severity'],
    datasetLabels: ['BTS Border Crossings', 'TxDOT Border Bridges', 'RGVMPO Freight Network', 'RGVMPO Severe Collisions'],
    why: 'Connecting three decades of BTS port-of-entry crossing counts to the physical bridges, designated freight highways, and geocoded crash records pins cross-border trade growth directly onto street safety.',
    agentPrompt: `Read ${LLMS_URL} for bts-cameron-border-crossings, txdot-border-crossings, rgvmpo-freight-network, and rgvmpo-collisions-severity. With over 624 million cumulative inbound crossings at Brownsville and 146 million at Progreso since 1996, how do commercial truck and pedestrian flows at Cameron's four international bridges align with severe crashes along RGVMPO freight corridors? Aggregate bts-cameron-border-crossings (port_name, measure IN ('Trucks', 'Personal Vehicles', 'Pedestrians'), year, SUM(value)) alongside bridge attributes in txdot-border-crossings (XING_NM, VEH_COML, PED). Buffer rgvmpo-freight-network (RTE_NM) by 150m in EPSG:26914 and rank corridors by rgvmpo-collisions-severity (Crash_Seve, Commercial, Pedestrian).`
  },
  {
    id: 'red-yellow-colonias-flood-clay-and-sewer',
    order: 29,
    featured: true,
    theme: 'colonias-housing-ej',
    themeLabel: 'Colonias, Housing, Lead Pipes & Environmental Justice',
    hook: '40 \'Red\' colonias hit by floodplains, expansive clay, and sewer gaps',
    question: 'Which of Cameron County\'s 172 Texas OAG colonias — especially the 40 Red and 41 Yellow infrastructure-deficient communities — sit simultaneously inside FEMA floodplains, high shrink-swell SSURGO clay soils, and outside municipal sewer utility CCNs?',
    datasets: ['tx-oag-colonias-2020', 'fema-nfhl-flood-zones', 'usda-ssurgo-soils', 'cameron-ccn-sewer'],
    datasetLabels: ['Texas OAG Colonias', 'FEMA NFHL Flood Zones', 'USDA SSURGO Soils', 'Sewer Utility CCNs'],
    why: 'Stacking statutory OAG colonia classifications against FEMA flood zones, NRCS expansive-clay soils (which crack septic systems and foundations), and PUC sewer boundaries isolates the highest-priority infrastructure triage list in the RGV.',
    agentPrompt: `Read ${LLMS_URL} for tx-oag-colonias-2020, fema-nfhl-flood-zones, usda-ssurgo-soils, and cameron-ccn-sewer. Which of Cameron County's 172 Texas OAG colonias — especially the 40 Red and 41 Yellow infrastructure-deficient communities — sit simultaneously inside FEMA floodplains, high shrink-swell SSURGO clay soils, and outside municipal sewer utility CCNs? For all 172 polygons in tx-oag-colonias-2020 (COMM_NM, COLOR_CLAS, EST_POP, IN_FLOODPL), compute % area intersecting fema-nfhl-flood-zones (SFHA_TF = 'T'), weighted mean max_lep_r and max_clay_pct from usda-ssurgo-soils (hydgrpdcd = 'D'), and boolean overlap with cameron-ccn-sewer in EPSG:26914.`
  },
  {
    id: 'bpub-unknown-lead-pipes-historic-schools',
    order: 31,
    featured: true,
    theme: 'colonias-housing-ej',
    themeLabel: 'Colonias, Housing, Lead Pipes & Environmental Justice',
    hook: 'Mapping BPUB\'s unknown-material water pipes near schools and old homes',
    question: 'Where do Brownsville PUB\'s 17,531 unknown customer-side and 3,090 unknown utility-side water service lines cluster in pre-1986 neighborhoods, Heritage/Historic Districts, and within 500 meters of public schools?',
    datasets: ['bpub-lead-service-lines', 'cob-historic-district', 'cameron-cad-parcels-2026', 'tea-cameron-schools'],
    datasetLabels: ['BPUB Lead Service Lines', 'Brownsville Historic Dist.', 'CCAD Parcels (2026)', 'TEA Schools (2025 A–F)'],
    why: 'Under EPA\'s Lead and Copper Rule Revisions, unknown service lines built before the 1986 federal lead ban are top replacement priorities — joining BPUB\'s 59,855 pipe records to parcel build years, historic districts, and schools maps where testing matters most.',
    agentPrompt: `Read ${LLMS_URL} for bpub-lead-service-lines, cob-historic-district, cameron-cad-parcels-2026, and tea-cameron-schools. Where do Brownsville PUB's 17,531 unknown customer-side and 3,090 unknown utility-side water service lines cluster in pre-1986 neighborhoods, Heritage/Historic Districts, and within 500 meters of public schools? Filter bpub-lead-service-lines where custmaterial LIKE 'Unknown%' OR utilmaterial LIKE 'Unknown%' OR custmaterial = 'Galvanized'. Spatially join to cameron-cad-parcels-2026 (yrbuilt < 1986), cob-historic-district (Name), and 500m buffers around tea-cameron-schools (name, low_grade, high_grade) in EPSG:26914.`
  },
  {
    id: 'cameron-speed-traps-stops-vs-index-crime',
    order: 36,
    featured: true,
    theme: 'policing-safety',
    themeLabel: 'Public Safety, Policing & 31-Agency Crime',
    hook: 'Why tiny Los Fresnos and Port Isabel rival Brownsville in traffic stops',
    question: 'Why did Los Fresnos (pop. 8,667) log 11,636 TCOLE traffic stops and Port Isabel (pop. 5,259) log 7,658 in 2025 — rivaling Harlingen and Brownsville — and how do stops per resident and stops per Index crime compare across all 19 Cameron cities?',
    datasets: ['tcole-cameron-traffic-stops', 'cameron-municipal-crime-rates-2025', 'fbi-cameron-police-staffing', 'cameron-cities-2026'],
    datasetLabels: ['TCOLE Traffic Stops', '2025 Municipal Crime Rates', 'FBI Police Staffing', '19 Incorporated Cities'],
    why: 'Joining 81,136 annual TCOLE traffic-stop filings with 2025 Texas DPS crime rates and FBI officer headcounts exposes the dramatic divide between highway-corridor enforcement towns and big-city policing.',
    agentPrompt: `Read ${LLMS_URL} for tcole-cameron-traffic-stops, cameron-municipal-crime-rates-2025, fbi-cameron-police-staffing, and cameron-cities-2026. Why did Los Fresnos (pop. 8,667) log 11,636 TCOLE traffic stops and Port Isabel (pop. 5,259) log 7,658 in 2025 — rivaling Harlingen and Brownsville — and how do stops per resident and stops per Index crime compare across all 19 Cameron cities? Filter tcole-cameron-traffic-stops to year = 2025 (ori, agency_name, total_stops, race_hispanic_latino, race_white), join on ori to cameron-municipal-crime-rates-2025 (municipality, population, offenses, rate_per_100k, violent_offenses) and latest officer_ct from fbi-cameron-police-staffing, then map stops-per-resident and stops-per-Index-crime on cameron-cities-2026.`
  },
  {
    id: 'diabetes-uninsured-hotspots-food-and-clinics',
    order: 41,
    featured: true,
    theme: 'health-schools-economy',
    themeLabel: 'Health, Schools, Broadband & Economy',
    hook: 'Up to 30.3% adult diabetes and 54.6% uninsured — mapped against clinics and groceries',
    question: 'Which Cameron County census tracts combine peak 2025 CDC PLACES adult diabetes (up to 30.3%) and uninsured rates (up to 54.6%) with the fewest SNAP full-service grocery stores, lowest EPA walkability, and longest distance to an HRSA FQHC clinic?',
    datasets: ['cdc-places-cameron-2025', 'usda-snap-cameron-retailers', 'hrsa-cameron-fqhc', 'epa-walkability-cameron'],
    datasetLabels: ['CDC PLACES 2025 Health', 'USDA SNAP Retailers', 'HRSA Safety-Net Clinics', 'EPA Walkability Index'],
    why: 'Joining tract-level chronic disease prevalence directly to SNAP supermarket locations, walkability scores, and safety-net clinics turns public-health statistics into a concrete site-selection map for mobile clinics and fresh-food programs.',
    agentPrompt: `Read ${LLMS_URL} for cdc-places-cameron-2025, usda-snap-cameron-retailers, hrsa-cameron-fqhc, and epa-walkability-cameron. Which Cameron County census tracts combine peak 2025 CDC PLACES adult diabetes (up to 30.3%) and uninsured rates (up to 54.6%) with the fewest SNAP full-service grocery stores, lowest EPA walkability, and longest distance to an HRSA FQHC clinic? Rank cdc-places-cameron-2025 (tract_geoid, diabetes_pct, access2_pct, obesity_pct, bphigh_pct), spatially count usda-snap-cameron-retailers splitting supermarkets/grocery (Store_Type) vs. convenience stores per tract, join mean NatWalkInd and AutoOwn0 from epa-walkability-cameron, and compute centroid distance in EPSG:26914 to hrsa-cameron-fqhc.`
  },
  {
    id: 'ocelot-refuge-corridors-vs-turbines-highways',
    order: 46,
    featured: true,
    theme: 'ecology-ag-coast',
    themeLabel: 'Laguna Madre Ecology, Agriculture & Coastal Gems',
    hook: 'America\'s last wild ocelots hemmed in by fast roads and 258 turbines',
    question: 'Where do Laguna Atascosa and Lower Rio Grande Valley National Wildlife Refuges and TPWD\'s highest-scoring Tamaulipan thornscrub corridors collide with severe vehicle crash corridors and 258 utility-scale wind turbines?',
    datasets: ['usfws-wildlife-refuges', 'tpwd-conservation-areas', 'uswtdb-wind-turbines', 'rgvmpo-collisions-severity'],
    datasetLabels: ['USFWS Wildlife Refuges', 'TPWD Conservation Areas', 'USGS Wind Turbines', 'RGVMPO Severe Collisions'],
    why: 'Vehicle strikes are the #1 threat to the fewer than 100 wild Texas ocelots left in the U.S.; overlaying refuge boundaries, high-value TPWD brush corridors, wind farms, and crash data pinpoints where wildlife crossings are urgently needed.',
    agentPrompt: `Read ${LLMS_URL} for usfws-wildlife-refuges, tpwd-conservation-areas, uswtdb-wind-turbines, and rgvmpo-collisions-severity. Where do Laguna Atascosa and Lower Rio Grande Valley National Wildlife Refuges and TPWD's highest-scoring Tamaulipan thornscrub corridors collide with severe vehicle crash corridors and 258 utility-scale wind turbines? Buffer usfws-wildlife-refuges (ORGNAME, SUM_GISACRES) and high-priority tpwd-conservation-areas (Habitat_Name, Ecological_Score, Fragmentation_Level) by 2 km in EPSG:26914, then count uswtdb-wind-turbines (t_county = 'Cameron County', p_name) and highway rgvmpo-collisions-severity (Street_Nam, Crash_Seve) along refuge edges.`
  }
];

let allQuestionsPromise = null;

export async function loadAllAgentQuestions() {
  if (!allQuestionsPromise) {
    allQuestionsPromise = import('./saAgentQuestionsAll.js')
      .then(mod => {
        const rest = Array.isArray(mod.REMAINING_AGENT_QUESTIONS) ? mod.REMAINING_AGENT_QUESTIONS : [];
        return [...FEATURED_AGENT_QUESTIONS, ...rest].sort((a, b) => a.order - b.order);
      })
      .catch(err => {
        allQuestionsPromise = null;
        throw err;
      });
  }
  return allQuestionsPromise;
}

export function datasetBrowserPath(datasetId, entryMap = null) {
  if (!datasetId) {
    return '/';
  }
  const liveGroup = entryMap && typeof entryMap.get === 'function'
    ? entryMap.get(datasetId)?.groupId
    : null;
  const subcatalog = liveGroup || DATASET_SUBCATALOGS[datasetId];
  if (!subcatalog) {
    return '/';
  }
  return `/${subcatalog}/${datasetId}/collection.json`;
}

export function datasetBrowserHref(datasetId, entryMap = null) {
  return `#${datasetBrowserPath(datasetId, entryMap)}`;
}

export function questionBrowserPath(questionId) {
  if (!questionId) {
    return '/questions';
  }
  return `/questions/${encodeURIComponent(questionId)}`;
}

export function questionBrowserHref(questionId) {
  return `#${questionBrowserPath(questionId)}`;
}

export function questionPageHref(questionId, baseUrl) {
  const rawBase = typeof baseUrl === 'string'
    ? baseUrl
    : (typeof import.meta !== 'undefined' && import.meta.env && typeof import.meta.env.BASE_URL === 'string'
        ? import.meta.env.BASE_URL
        : '/');
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  if (!questionId) {
    return `${normalizedBase}questions/`;
  }
  return `${normalizedBase}questions/${encodeURIComponent(questionId)}/`;
}

export function questionShareUrl(questionId, siteUrl = homeConfig.siteUrl) {
  const base = String(siteUrl || homeConfig.siteUrl || 'https://956maps.com').replace(/\/+$/, '');
  if (!questionId) {
    return `${base}/questions/`;
  }
  return `${base}/questions/${encodeURIComponent(questionId)}/`;
}

export async function findAgentQuestionById(questionId) {
  if (!questionId) {
    return null;
  }
  const featured = FEATURED_AGENT_QUESTIONS.find(q => q.id === questionId);
  if (featured) {
    return featured;
  }
  const all = await loadAllAgentQuestions();
  return all.find(q => q.id === questionId) || null;
}

export function filterAgentQuestions(questions, { theme = 'all', query = '' } = {}) {
  const list = Array.isArray(questions) ? questions : [];
  const normalizedTheme = theme || 'all';
  const tokens = String(query || '')
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  return list.filter(item => {
    if (normalizedTheme === 'featured') {
      if (!item.featured) {
        return false;
      }
    }
    else if (normalizedTheme !== 'all' && item.theme !== normalizedTheme) {
      return false;
    }

    if (tokens.length === 0) {
      return true;
    }

    const haystack = [
      item.hook,
      item.question,
      item.why,
      item.themeLabel,
      ...(Array.isArray(item.datasets) ? item.datasets : []),
      ...(Array.isArray(item.datasetLabels) ? item.datasetLabels : [])
    ]
      .join(' ')
      .toLowerCase();

    return tokens.every(tok => haystack.includes(tok));
  });
}
