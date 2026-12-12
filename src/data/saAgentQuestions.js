// Curated cross-dataset City of St. Louis & St. Louis region questions for AI agents.
//
// All 50 questions pair live GeoParquet / PMTiles layers on 314maps with precomputed
// DuckDB answers and interactive MapLibre visualizations in public/answers/.
//
// Collection ids are the exact 314maps index.json ids (the city mirror nests them as
// <group>/<id>; the parquet lives at
// https://data.source.coop/tge-labs/st-louis-open-data-mirror/<group>/<id>/<id>.parquet).
// St. Louis County collections keep their own short ids, prefixed `stlouis-county-` only
// where they would collide with a city id (stlouis-county-zoning, stlouis-county-streets,
// stlouis-county-zip-codes, stlouis-county-flood-hazard) — exactly as tools/groups.py's
// index_id overrides and catalog/index.json emit them. The other ten county ids are
// bare (municipal-boundaries, county-boundary, council-districts, tax-code-boundaries,
// county-parks, esn-boundaries, fire-districts, patrol-areas, police-departments).
// DATASET_SUBCATALOGS values are the 10 real catalog/index.json subcatalog ids:
// property-and-land, vacancy-and-blight, housing-and-permits, safety-and-emergency,
// services-and-infrastructure, people-and-equity, environment-and-risk,
// economy-and-business, civic-and-boundaries, community-and-culture.
// Ids marked "pending ingestion" in drafts/questions-summary.md are not mirrored yet.
// Ids marked "national query-in-place stub" resolve to a different Portolan catalog
// entirely and are not in catalog/index.json; see drafts/questions-summary.md.

import homeConfig from '../../config/home.config.js';

export const TOTAL_AGENT_QUESTIONS = 50;

export const QUESTION_THEMES = [
  {
    id: 'tornado-recovery',
    shortLabel: 'Tornado Recovery',
    label: 'May 16, 2025 EF-3 Tornado & North City Recovery',
    tone: 'clay',
    count: 7
  },
  {
    id: 'vacancy-and-land-bank',
    shortLabel: 'Vacancy & the LRA',
    label: 'Vacancy, Blight & the LRA Land Bank',
    tone: 'clay',
    count: 7
  },
  {
    id: 'housing-permits-downtown',
    shortLabel: 'Housing & Downtown',
    label: 'Housing, Permits, Zoning & Downtown Revival',
    tone: 'clay',
    count: 7
  },
  {
    id: 'services-and-trust',
    shortLabel: '311 & City Services',
    label: '311, City Services & Trust in Government',
    tone: 'teal',
    count: 6
  },
  {
    id: 'safety-and-emergency',
    shortLabel: 'Safety & Emergency',
    label: 'Crime, Policing & Emergency Response',
    tone: 'clay',
    count: 6
  },
  {
    id: 'redlining-and-equity',
    shortLabel: 'Redlining & Equity',
    label: 'Redlining, Health, Income & Equity',
    tone: 'teal',
    count: 6
  },
  {
    id: 'water-trees-and-risk',
    shortLabel: 'Water, Trees & Risk',
    label: 'Lead Pipes, Trees, Floodplain & Climate Risk',
    tone: 'teal',
    count: 6
  },
  {
    id: 'region-civics-economy',
    shortLabel: 'Region & Civics',
    label: 'The Region, Elections, History & Economy',
    tone: 'teal',
    count: 5
  }
];

export const THEME_BY_ID = Object.freeze(
  Object.fromEntries(QUESTION_THEMES.map(theme => [theme.id, theme]))
);

export const DATASET_SUBCATALOGS = {
  // --- property-and-land ---------------------------------------------------
  'parcels': 'property-and-land',
  'parcels-history': 'property-and-land',
  'land-use': 'property-and-land',
  'zoning': 'property-and-land',
  'city-blocks': 'property-and-land',
  'property-sales': 'property-and-land',
  'property-taxes': 'property-and-land',
  'tax-abated-parcels': 'property-and-land',
  'overture-addresses': 'property-and-land',
  'overture-buildings': 'property-and-land',
  'stlouis-county-zoning': 'property-and-land',
  'stlouis-gazetteer': 'property-and-land', // pending ingestion (not cited by any question)

  // --- vacancy-and-blight -------------------------------------------------
  'lra-property': 'vacancy-and-blight',
  'vacancy-composite': 'vacancy-and-blight',
  'market-value-analysis': 'vacancy-and-blight',
  'demolition-permits': 'vacancy-and-blight', // pending ingestion

  // --- housing-and-permits ------------------------------------------------
  'occupancy-permits': 'housing-and-permits',
  'electrical-permits': 'housing-and-permits',
  'mechanical-permits': 'housing-and-permits',
  'plumbing-permits': 'housing-and-permits',
  'building-permits': 'housing-and-permits', // pending ingestion
  'building-inspections': 'housing-and-permits', // pending ingestion
  'housing-conservation-inspections': 'housing-and-permits', // pending ingestion
  'us-census-tract-trends': 'housing-and-permits', // national query-in-place stub

  // --- safety-and-emergency -----------------------------------------------
  'crime': 'safety-and-emergency',
  'police-districts': 'safety-and-emergency',
  'siren-locations': 'safety-and-emergency',
  'tornado-damage-2025': 'safety-and-emergency',
  'esn-boundaries': 'safety-and-emergency',
  'fire-districts': 'safety-and-emergency',
  'patrol-areas': 'safety-and-emergency',
  'police-departments': 'safety-and-emergency',

  // --- services-and-infrastructure ----------------------------------------
  'csb-311-requests': 'services-and-infrastructure',
  'streets': 'services-and-infrastructure',
  'street-permits': 'services-and-infrastructure',
  'street-sweeping': 'services-and-infrastructure',
  'parking-meters': 'services-and-infrastructure',
  'bike-infrastructure': 'services-and-infrastructure',
  'lead-service-lines': 'services-and-infrastructure',
  'overture-infrastructure': 'services-and-infrastructure',
  'overture-transportation': 'services-and-infrastructure',
  'stlouis-county-streets': 'services-and-infrastructure',
  'transit-routes': 'services-and-infrastructure', // pending ingestion
  'transit-stops': 'services-and-infrastructure', // pending ingestion

  // --- people-and-equity --------------------------------------------------
  'acs-block-groups': 'people-and-equity',
  'acs-tracts': 'people-and-equity',
  'cdc-places': 'people-and-equity',
  'holc-redlining': 'people-and-equity',
  'lodes-commutes': 'people-and-equity',
  'lodes-jobs': 'people-and-equity',
  'animal-bites': 'people-and-equity',
  'cdc-places-national': 'people-and-equity', // national stub (tools/groups.py NATIONAL_STUBS)
  'us-census-tracts': 'people-and-equity', // national query-in-place stub
  'qcew-county': 'people-and-equity', // national query-in-place stub

  // --- environment-and-risk -----------------------------------------------
  'floodplain': 'environment-and-risk',
  'flood-controls': 'environment-and-risk',
  'city-trees': 'environment-and-risk',
  'forest-park-trees': 'environment-and-risk',
  'overture-land': 'environment-and-risk',
  'overture-land-cover': 'environment-and-risk',
  'overture-land-use': 'environment-and-risk',
  'overture-water': 'environment-and-risk',
  'stlouis-county-flood-hazard': 'environment-and-risk',
  'msd-cso-areas': 'environment-and-risk', // pending ingestion
  'usa-structures-mo': 'environment-and-risk', // national stub (tools/groups.py NATIONAL_STUBS)
  'fema-nfhl-mo': 'environment-and-risk', // national stub (tools/groups.py NATIONAL_STUBS)
  'fema-disaster-declarations': 'environment-and-risk', // national stub (tools/groups.py NATIONAL_STUBS)

  // --- economy-and-business ------------------------------------------------
  'business-licenses': 'economy-and-business',
  'community-improvement-districts': 'economy-and-business',
  'special-business-districts': 'economy-and-business',
  'tif-districts': 'economy-and-business',
  'opportunity-zones': 'economy-and-business',
  'tax-sales': 'economy-and-business',
  'port-authority-district': 'economy-and-business',
  'overture-places': 'economy-and-business',

  // --- civic-and-boundaries -----------------------------------------------
  'city-boundary': 'civic-and-boundaries',
  'neighborhoods': 'civic-and-boundaries',
  'wards': 'civic-and-boundaries',
  'wards-2010': 'civic-and-boundaries',
  'zip-codes': 'civic-and-boundaries',
  'election-precincts': 'civic-and-boundaries',
  'election-results-nov-2024': 'civic-and-boundaries',
  'polling-places': 'civic-and-boundaries',
  'overture-divisions': 'civic-and-boundaries',
  'county-boundary': 'civic-and-boundaries',
  'municipal-boundaries': 'civic-and-boundaries',
  'council-districts': 'civic-and-boundaries',
  'tax-code-boundaries': 'civic-and-boundaries',
  'stlouis-county-zip-codes': 'civic-and-boundaries',

  // --- community-and-culture -----------------------------------------------
  'schools': 'community-and-culture',
  'parks': 'community-and-culture',
  'historic-districts': 'community-and-culture',
  'historic-landmarks': 'community-and-culture',
  'neighborhood-organizations': 'community-and-culture',
  'county-parks': 'community-and-culture'
};

const LLMS_URL = homeConfig.llmsUrl;

export const FEATURED_AGENT_QUESTIONS = [
  {
    id: 'tornado-2025-lra-footprint-permit-recovery',
    order: 1,
    featured: true,
    theme: 'tornado-recovery',
    themeLabel: 'May 16, 2025 EF-3 Tornado & North City Recovery',
    hook: 'Who owns the ground the tornado cleared?',
    question: 'Inside the May 16, 2025 EF-3 tornado\'s 22.8-mile damage path through North City, how many parcels does the LRA land bank already own, how much assessed value stood in the path, and how much permit activity has actually followed since the storm — broken out by 1930s HOLC grade?',
    datasets: ['tornado-damage-2025', 'parcels', 'lra-property', 'electrical-permits', 'holc-redlining'],
    datasetLabels: ['May 2025 Tornado Damage', 'Parcels', 'LRA Property', 'Electrical Permits', 'HOLC Redlining Grades'],
    why: 'The tornado that killed five people and injured 38 cut straight through the neighborhoods the 1930s HOLC maps graded "D" and the land bank has owned for decades. Putting the NWS damage path on top of the assessor\'s roll, the LRA inventory, and post-storm permits turns "recovery" into a parcel count the mayor\'s office can act on.',
    agentPrompt: `Read ${LLMS_URL} for tornado-damage-2025, parcels, lra-property, electrical-permits, and holc-redlining. Inside the May 16, 2025 EF-3 tornado's 22.8-mile damage path through North City, how many parcels does the LRA land bank already own, how much assessed value stood in the path, and how much permit activity has actually followed since the storm — broken out by 1930s HOLC grade? In DuckDB (INSTALL spatial; LOAD spatial; INSTALL httpfs; LOAD httpfs): take the single damage-path feature from tornado-damage-2025 WHERE source_layer = 'Nws Dat Damage Paths' (efscale 'EF3', length 22.77 mi, width 1750 yd, maxwind 152, fatalities 5, injuries 38) and buffer the path by 50 m using ST_Transform(geom, 'EPSG:4326', 'EPSG:26915', always_xy := true) — all 314maps geometry is WGS84 lon/lat, so every metric step must transform to EPSG:26915 (UTM 15N) first. Spatially select parcels whose ST_Centroid falls in that corridor and report count, SUM(AsdTotal), SUM(AsdLand), SUM(AsdImprove), SUM(NbrOfUnits), count(*) FILTER (VacantLot = -1) (the assessor's Access booleans are 0/-1, not 0/1) and count(*) FILTER (OWNEROCC IS NOT NULL). Join lra-property ON lra.Handle = parcels.HANDLE and split by lra.Status ('Available' 8,762 of 9,467 rows), lra.PropertyType ('Lot' 7,993 / 'Building' 1,075) and lra.Property_Source. Join electrical-permits ON HANDLE = parcels.HANDLE with TRY_CAST(APPDATE AS TIMESTAMP) >= TIMESTAMP '2025-05-16', summing TRY_CAST(ESTPROJECTCOST AS DOUBLE) and counting APPNUM, and compare against the same window citywide per 1,000 parcels. Finally assign each parcel its 1930s grade with ST_Within(ST_Centroid(parcels.geometry), holc.geometry) and group by holc.grade (31 A, 40 B, 39 C, 16 D polygons, one NULL). Caveat the summary: tornado-damage-2025 has 287 rows — one path polygon plus 286 NWS survey points, so never count the points as buildings; electrical permits are applications, not completed work; HOLC polygons were hand-drawn on 1930s street maps and sliver against modern parcels; and demolition-permits and building-permits are not yet mirrored, so post-storm teardowns are undercounted.`
  },
  {
    id: 'lra-land-bank-concentration-and-reform',
    order: 8,
    featured: true,
    theme: 'vacancy-and-land-bank',
    themeLabel: 'Vacancy, Blight & the LRA Land Bank',
    hook: '9,467 parcels the city already owns',
    question: 'Where is the LRA\'s 9,467-parcel inventory most concentrated, what is it worth on the assessor\'s books, and how many LRA lots physically touch an occupied, owner-occupied house — the side-lot and infill pipeline a reformed land bank could move first?',
    datasets: ['lra-property', 'parcels', 'vacancy-composite', 'neighborhoods'],
    datasetLabels: ['LRA Property', 'Parcels', 'Parcel Vacancy Composite', 'Neighborhood Boundaries'],
    why: 'Land-bank reform lives or dies on which parcels can actually be conveyed. The LRA inventory joined to the assessor\'s roll and the SLDC vacancy composite separates the 7,993 empty lots from the 1,075 buildings, and adjacency to an owner-occupied home is the difference between a side-lot sale and a 20-year hold.',
    agentPrompt: `Read ${LLMS_URL} for lra-property, parcels, vacancy-composite, and neighborhoods. Where is the LRA's 9,467-parcel inventory most concentrated, what is it worth on the assessor's books, and how many LRA lots physically touch an occupied, owner-occupied house? In DuckDB with spatial and httpfs: profile lra-property by Status ('Available' 8,762, 'Greenspace Hold' 190, 'CDA Option' 160, 'Development Hold' 155, 'Legal Hold' 78, 'SOLD' 60), PropertyType, Property_Source, SideLotEligible, Demolition and BuildingCount, summing Acres, SQFT, AppraisedVal and AssessorsTotal. Join parcels ON lra.Handle = parcels.HANDLE to pull AsdTotal, AsdLand, LANDAREA, FRONTAGE, FirstYearBuilt, AsrLandUse1 and TaxBalance; the assessor's AsdTotal is the audited value, lra.AppraisedVal is the LRA's own and the two disagree — report both. Aggregate per neighborhood via lra.NEIGHBORHOOD_NUM = neighborhoods.NHD_NUM (or ST_Within on centroids) and normalize to LRA parcels per 100 parcels and per acre, transforming with ST_Transform(geom, 'EPSG:4326', 'EPSG:26915', always_xy := true) before any area or distance math. For the side-lot pipeline, find LRA lots (PropertyType = 'Lot') within 5 m of a parcel with OWNEROCC IS NOT NULL AND NbrOfBldgsRes > 0 AND VacantLot <> -1, using ST_DWithin on the EPSG:26915 geometries, and count distinct eligible LRA lots per neighborhood and per ward (lra.WARD). Cross-check each LRA parcel against vacancy-composite on HANDLE and report the TOLEMI_DEF mix ('LRA-Owned Vacant Lot' 8,358, 'LRA-Owned Building' 867, 'Vacant Building Rehab (Purchased from LRA)' 213) plus BISA_SCORE and TAX_DELINQ. Note the caveats: the upstream service carries every city parcel with an LRA yes/no flag and this collection is the LRA = 'YES' subset; lra.Usage casing varies, so use ILIKE; and the vacancy composite is a January 2025 Tolemi/SLDC snapshot, not a live feed.`
  },
  {
    id: 'downtown-incentives-occupancy-trend-vacancy',
    order: 15,
    featured: true,
    theme: 'housing-permits-downtown',
    themeLabel: 'Housing, Permits, Zoning & Downtown Revival',
    hook: 'Downtown\'s incentive map vs its occupancy map',
    question: 'Downtown and Downtown West are layered with TIF districts, Community Improvement Districts and tax-abated parcels — so how has occupancy-permit activity actually trended there since 2019, how much assessed value is sitting under abatement, and how many downtown parcels are still on the vacancy composite?',
    datasets: ['tif-districts', 'community-improvement-districts', 'tax-abated-parcels', 'occupancy-permits', 'parcels', 'vacancy-composite'],
    datasetLabels: ['TIF Districts', 'Community Improvement Districts', 'Tax-abated Parcels', 'Occupancy Permits', 'Parcels', 'Parcel Vacancy Composite'],
    why: 'Downtown revitalization is measured in press releases and promised in incentives; occupancy permits are the one series that records a space actually being put back into use. Overlaying 199 TIF districts and 98 CIDs with 76,959 occupancy permits and the vacancy composite shows which incentive geographies moved and which did not.',
    agentPrompt: `Read ${LLMS_URL} for tif-districts, community-improvement-districts, tax-abated-parcels, occupancy-permits, parcels, and vacancy-composite. Downtown and Downtown West are layered with TIF districts, CIDs and tax-abated parcels — how has occupancy-permit activity trended there since 2019, how much assessed value sits under abatement, and how many downtown parcels are still on the vacancy composite? In DuckDB with spatial and httpfs: build the study area from neighborhoods NHD_NAME IN ('Downtown', 'Downtown West') (or parcels.NBRHD in the matching NHD_NUMs). occupancy-permits is tabular, so materialize geometry by joining HANDLE to parcels.HANDLE, then bucket by TRY_CAST(substr(ISSUEDATE, 1, 4) AS INT) from 2019 to date and report counts, SUM(TRY_CAST(ESTPROJECTCOST AS DOUBLE)), SUM(TRY_CAST(NBROFUNITS AS INT)) and the OLDUSEGROUP1 to NEWUSEGROUP1 transition matrix (office-to-residential conversions are the headline). Intersect those parcels with tif-districts (Project_Name, TIF_ID, Incentive_Status — 110 of 199 are 'Active') and community-improvement-districts (Name, DistrictTy, Active) using ST_Intersects, and transform to EPSG:26915 with ST_Transform(geom, 'EPSG:4326', 'EPSG:26915', always_xy := true) for every acreage figure. Join tax-abated-parcels ON HANDLE = parcels.HANDLE and sum AsdTotal against PriorAsdTotal, grouping by AbatementStartYear and AbatementEndYear (2001-2025) to show how much abated value rolls off and when. Count downtown rows in vacancy-composite by TOLEMI_DEF and PROPERTY_T, and report the share of downtown parcels that are both inside an active incentive district and still flagged vacant. Compare the downtown rate per 1,000 parcels against the citywide rate so the numbers are not read in isolation. Caveats: occupancy permits cover commercial, industrial and occupancy filings and an application is not a completed project; tif-districts polygons include terminated and never-approved districts, so always filter Incentive_Status; and CID boundaries come from a 2024-vintage service (Active0424).`
  },
  {
    id: 'single-family-zoning-share-and-missing-middle',
    order: 16,
    featured: true,
    theme: 'housing-permits-downtown',
    themeLabel: 'Housing, Permits, Zoning & Downtown Revival',
    hook: 'Half the city\'s parcels are zoned for exactly one house',
    question: 'How much of St. Louis is zoned single-family only — 50,676 of 134,298 parcels carry zoning district "A" — and how many homes could two-to-four-family "missing middle" zoning add on the vacant and LRA-owned land already sitting along the city\'s commercial and high-frequency bus streets?',
    datasets: ['zoning', 'parcels', 'land-use', 'lra-property', 'streets'],
    datasetLabels: ['Zoning', 'Parcels', 'Strategic Land Use Plan', 'LRA Property', 'City Streets'],
    why: 'Zoning reform is the cheapest housing lever a mayor controls, and the argument is settled by acreage, not anecdote. The parcel-level zoning layer, the Strategic Land Use Plan\'s own categories, and the vacant and city-owned inventory together produce a defensible count of how many units a two-to-four-family upzoning would legalize, and exactly where.',
    agentPrompt: `Read ${LLMS_URL} for zoning, parcels, land-use, lra-property, and streets. How much of St. Louis is zoned single-family only, and how many homes could two-to-four-family zoning add on the vacant and LRA-owned land already along commercial and bus streets? In DuckDB with spatial and httpfs: tabulate parcels by Zoning (A 50,676, B 34,480, C 17,885, D 4,875, E 2,752, F 7,835, G 3,250, H 1,900, I 3,299, J 3,339, K 2,422, L 357, 643 NULL of 134,298) and cross-check against the zoning collection's own parcel-level LAYER column (126,911 rows; A = Single-Family Residential Dwelling District, B = Two-Family, C/D/E = Multiple-Family, F = Neighborhood Commercial, G = Local Commercial and Office, H = Area Commercial, I = Central Business, J = Industrial, K = Unrestricted, L = Jefferson Memorial). Convert parcel counts to land area with ST_Area(ST_Transform(geometry, 'EPSG:4326', 'EPSG:26915', always_xy := true)) — never compute area in degrees — and report the single-family share of residentially zoned acreage per neighborhood and ward (parcels.NBRHD, parcels.Ward20). Cross-tabulate Zoning against land-use.SLUP_LATES (NPA, NCA, NDA, IPDA, SMUA, BIPA, BIDA, ROSPDA, OA, RCA) with ST_Intersects to find where the adopted plan already calls for more density than the zoning allows. Then build the capacity estimate: parcels with Zoning = 'A' AND (VacantLot = -1 OR HANDLE IN (SELECT Handle FROM lra-property WHERE Status = 'Available')) AND LANDAREA >= 3000, within 200 m of a street segment with streets.Commercial IS NOT NULL OR streets.FUNC_CLASS indicating an arterial, measured with ST_DWithin in EPSG:26915; multiply by 2, 3 and 4 units for a range and report totals by ward. Metro GTFS transit-stops and transit-routes are not yet mirrored in this catalog, so state plainly that the corridor proxy is the city street network (and bike-infrastructure, if useful), and that the figure should be re-run against real stop frequencies once the GTFS collections land. Caveats: zoning overlay districts (CUP/FBD/SUD) are on a separate upstream service not mirrored here, so form-based and planned-unit overrides are invisible; and 'capacity' here is legal envelope, not market feasibility.`
  },
  {
    id: 'csb-311-closure-time-equity-neighborhoods',
    order: 22,
    featured: true,
    theme: 'services-and-trust',
    themeLabel: '311, City Services & Trust in Government',
    hook: 'Does the city close your 311 case as fast as it closes theirs?',
    question: 'Across 1.52 million CSB 311 requests, how does time-to-close vary by neighborhood and request category once you control for vacancy and block-group income — and which neighborhoods carry the longest tail of cases that never close at all?',
    datasets: ['csb-311-requests', 'neighborhoods', 'vacancy-composite', 'acs-block-groups'],
    datasetLabels: ['CSB Service Requests (311)', 'Neighborhood Boundaries', 'Parcel Vacancy Composite', 'ACS Demographics — Block Groups'],
    why: 'Trust in city government is built one closed service request at a time. The 311 archive is the largest behavioral record the city has of its own responsiveness, and the honest finding is subtle: typical service is near-equal while the unresolved tail concentrates in the poorest, most vacant blocks. That distinction is the actionable one.',
    agentPrompt: `Read ${LLMS_URL} for csb-311-requests, neighborhoods, vacancy-composite, and acs-block-groups. Across 1.52 million CSB 311 requests, how does time-to-close vary by neighborhood and request category once you control for vacancy and block-group income, and where is the unresolved tail worst? In DuckDB with spatial and httpfs: compute days_to_close = date_diff('day', DATETIMEINIT, DATETIMECLOSED) on csb-311-requests for DATETIMEINIT >= TIMESTAMP '2021-01-01', quoting the reserved column as "GROUP" and normalizing status with upper(STATUS) because casing varies by era (CLOSED vs Closed). Report, per neighborhood (NEIGHBORHOOD = neighborhoods.NHD_NUM) and per "GROUP", the request count, median(days_to_close), avg(days_to_close), the 90th percentile, and the share still open — and always hold "GROUP" fixed when comparing places, because the request mix differs sharply by neighborhood ('Trash/Debris/Green Waste' 411,819, 'Right of Way Issues' 157,962, 'Trees' 138,610, 'Vehicles' 131,654, 'Street Lights' 99,012, 'Prpty Insp Exterior' 52,141). Attach income context by ST_Within(req.geometry, bg.geometry) against acs-block-groups and bucket with ntile(5) OVER (ORDER BY median_hh_income); 53 of 314 block groups have NULL median_hh_income and must be excluded, not zeroed, and any *_cv above 0.30 is unreliable at block-group scale. Add vacancy pressure as vacancy-composite rows per 100 parcels per neighborhood, using ST_Transform(geom, 'EPSG:4326', 'EPSG:26915', always_xy := true) for any per-square-kilometre density. Report both the median and the mean: the published validated result is a 3-day median in every income quintile with the mean running 17.2 days in the poorest quintile against 10.6 in the richest, so the story is the tail, not the typical case. Caveats: 18,244 of 1,518,085 rows have NULL geometry, so tabular and mapped counts differ; ~500 out-of-bbox points were nulled upstream; request volume is itself a reporting-rate signal, not pure need.`
  },
  {
    id: 'homelessness-311-code-blue-warming-sites',
    order: 23,
    featured: true,
    theme: 'services-and-trust',
    themeLabel: '311, City Services & Trust in Government',
    hook: 'Where a Code Blue night needs a door that is already open',
    question: 'Where do 311 homelessness calls cluster across winter months, and which schools, libraries, community centers and park buildings sit closest to those clusters as candidate Code Blue warming sites?',
    datasets: ['csb-311-requests', 'schools', 'overture-places', 'parks', 'acs-tracts'],
    datasetLabels: ['CSB Service Requests (311)', 'City Public Schools', 'Overture Places', 'City Parks', 'ACS Demographics — Tracts'],
    why: 'Code Blue activations are decided in hours, and the siting question — which already-staffed building is nearest to where people actually are — has no single dataset. Joining the 311 homelessness calls to schools, parks and Overture\'s library and community-service points builds that shortlist from open data in one query.',
    agentPrompt: `Read ${LLMS_URL} for csb-311-requests, schools, overture-places, parks, and acs-tracts. Where do 311 homelessness calls cluster across winter months, and which schools, libraries, community centers and park buildings sit closest as candidate Code Blue warming sites? In DuckDB with spatial and httpfs: select csb-311-requests WHERE PROBLEMCODE = 'Homeless Call' (679 records, carried under "GROUP" = 'Information Calls') and also pull "GROUP" = 'Human Services' (11 rows) and "GROUP" = 'Community Sanitation' (2,072) as adjacent signals; restrict to DATETIMEINIT with month(DATETIMEINIT) IN (11, 12, 1, 2, 3) and report counts by year, month, neighborhood (NEIGHBORHOOD = neighborhoods.NHD_NUM) and ward. Cluster the points on a 250 m grid built in EPSG:26915 — ST_Transform(geom, 'EPSG:4326', 'EPSG:26915', always_xy := true) first, since all geometry is WGS84 lon/lat — and rank clusters by call volume. For each top cluster, compute the distance in metres to the nearest candidate site: schools (USER_School_Name, USER_School_System, 133 points), parks (PARK_ID, CLASS, ACRES, 117 polygons — use ST_Distance to the polygon, not the centroid), and overture-places filtered to basic_category IN ('library', 'community_center', 'social_or_community_service', 'religious_organization', 'food_bank') — 62 libraries, 59 community centers, 649 social or community service points, 201 religious organizations and 13 food banks in the extract. Produce a table of clusters with the three nearest candidate sites each and flag clusters with no candidate within 800 m. Add context from acs-tracts (geoid, population, group_quarters_pop, pct_below_poverty, pct_with_disability) for the tracts containing each cluster. State the caveats loudly: 679 calls is a thin proxy for homelessness and reflects who calls 311, not who is unsheltered; this catalog has no shelter-bed inventory, no HUD point-in-time count, and no city facilities or library-branch collection, so the warming-site shortlist comes from Overture Maps Foundation data with its own confidence and operating_status fields, not from a city asset register.`
  },
  {
    id: 'crime-per-ambient-population-police-districts',
    order: 28,
    featured: true,
    theme: 'safety-and-emergency',
    themeLabel: 'Crime, Policing & Emergency Response',
    hook: 'Per-capita crime lies in a job center',
    question: 'Recomputed against ambient population — residents plus LODES jobs — how do the six SLMPD police districts and 88 neighborhoods re-rank on violent and property crime, and which places look dangerous only because almost nobody sleeps there?',
    datasets: ['crime', 'police-districts', 'lodes-jobs', 'acs-block-groups', 'neighborhoods'],
    datasetLabels: ['Crime (NIBRS)', 'Police District Boundaries', 'LODES Jobs', 'ACS Demographics — Block Groups', 'Neighborhood Boundaries'],
    why: 'Resident-denominator crime rates make downtown and the Central West End look catastrophic because their daytime populations are five to ten times their census counts. LODES job counts give an ambient denominator, and the published correction on one block group is nine-fold — enough to change which districts a chief surges resources into.',
    agentPrompt: `Read ${LLMS_URL} for crime, police-districts, lodes-jobs, acs-block-groups, and neighborhoods. Recomputed against ambient population (residents plus LODES jobs), how do the six SLMPD police districts and 88 neighborhoods re-rank on violent and property crime? In DuckDB with spatial and httpfs: from crime (389,454 offense rows) take the most recent three full calendar years of IncidentDate and split by CrimeAgainst ('Person', 'Property', 'Society') and NIBRSCategory ('Aggravated Assault' 30,379, 'Motor Vehicle Theft' 32,611, 'Destruction/Damage/Vandalism of Property' 52,027, 'Weapons Law Violations' 39,339, 'Burglary/Breaking and Entering' 14,683). Rows are offenses, not incidents: count DISTINCT IncidentNum for incident-level figures, or filter IncidentTopSRS_UCR for the hierarchy-rule top offense, and keep only geometry IS NOT NULL (6,413 rows have keep = false and NULL geometry). Build the denominator by joining acs-block-groups to lodes-jobs USING (geoid) and defining ambient = population + jobs_total; LODES is zero-filled administrative data with no margins of error, while ACS population carries population_moe, so report both. Aggregate crimes into block groups with ST_Within(crime.geometry, bg.geometry), then roll block groups up to police districts (crime.District = police-districts.DISTNO) and neighborhoods (crime.NbhdNum = neighborhoods.NHD_NUM), and present per-1,000-resident alongside per-1,000-ambient rates with the rank change between them. Flag every block group where jobs_total exceeds population — those are the job centers the per-capita map libels — and compute firearm involvement separately with count(*) FILTER (FirearmUsed IS NOT NULL). Use ST_Transform(geom, 'EPSG:4326', 'EPSG:26915', always_xy := true) for any area-normalized rate per square kilometre. Caveats: SLMPD posts one CSV per month and a month's file can carry late-reported incidents from years earlier, so the newest months are undercounted; LODES jobs are a weekday-daytime proxy and say nothing about nightlife or event crowds; and ambient rates do not tell you where victims live.`
  },
  {
    id: 'holc-grades-vacancy-canopy-health-today',
    order: 34,
    featured: true,
    theme: 'redlining-and-equity',
    themeLabel: 'Redlining, Health, Income & Equity',
    hook: 'Ninety years later, the 1930s map still predicts the city',
    question: 'Against the 1930s HOLC grades — 31 A, 40 B, 39 C and 16 D polygons — how do today\'s vacancy density, street-tree canopy, assessed values and CDC PLACES health outcomes line up, and which D-graded areas have broken the pattern?',
    datasets: ['holc-redlining', 'vacancy-composite', 'city-trees', 'parcels', 'cdc-places'],
    datasetLabels: ['HOLC Redlining Grades (1930s)', 'Parcel Vacancy Composite', 'City Trees (Planting Sites)', 'Parcels', 'CDC PLACES Health Measures'],
    why: 'St. Louis has one of the cleanest natural experiments in American urban policy: the 1930s HOLC grades, drawn before any of today\'s data existed, still sort the city on vacancy, tree canopy, property value and chronic disease. Quantifying that — and naming the exceptions — is the baseline any equity agenda has to start from.',
    agentPrompt: `Read ${LLMS_URL} for holc-redlining, vacancy-composite, city-trees, parcels, and cdc-places. Against the 1930s HOLC grades, how do today's vacancy density, street-tree canopy, assessed values and CDC PLACES health outcomes line up, and which D-graded areas broke the pattern? In DuckDB with spatial and httpfs: for each holc-redlining polygon (grade, label, area_id; 31 A, 40 B, 39 C, 16 D, one NULL grade) compute area in square kilometres via ST_Area(ST_Transform(geometry, 'EPSG:4326', 'EPSG:26915', always_xy := true)) — degrees are not metres — then count, per grade: parcels with ST_Within(ST_Centroid(parcels.geometry), holc.geometry) reporting median and total AsdTotal, median AsdLand per square foot of LANDAREA, share with VacantLot = -1, share with FirstYearBuilt < 1940 (79,174 citywide of 134,298); vacancy-composite rows per 100 parcels split by PROPERTY_T and TOLEMI_DEF; and city-trees with COMMON <> 'Vacant' per kilometre of street frontage plus the share of planting sites that are empty (COMMON = 'Vacant', 30,935 citywide of 135,241 records), mean DBH, and CONDITION distribution — tree size is the canopy signal, raw counts are not. Attach health by assigning each cdc-places tract (geoid, 104 tracts) to its dominant HOLC grade by area overlap and averaging diabetes, bphigh, obesity, casthma, mhlth, phlth, ghlth and lacktrpt population-weighted by total_population. Then invert the question: list the D-graded polygons whose current median AsdTotal or vacancy rate sits in the top quartile of all grades, and check whether they are downtown-adjacent areas pulled up by recent development. The validated published comparison for calibration: A-graded block groups average \$81,467 median household income today against \$54,155 in D-graded ones, with ACS vacancy from 7.7% (A) to 21.7% (C). Caveats: HOLC data is Mapping Inequality (University of Richmond), CC BY-NC-SA 4.0 — the one non-commercial license in the catalog — and must be credited; the polygons were hand-drawn on 1930s street maps and sliver against modern geographies; CDC PLACES values are modeled small-area estimates with _lo/_hi 95% limits, good for ranking tracts and wrong to quote as local measurements.`
  },
  {
    id: 'lead-service-lines-unknowns-pre1940-schools',
    order: 40,
    featured: true,
    theme: 'water-trees-and-risk',
    themeLabel: 'Lead Pipes, Trees, Floodplain & Climate Risk',
    hook: '54,282 addresses where nobody knows what the pipe is made of',
    question: 'Of 112,950 water service addresses in the city\'s EPA-mandated inventory, 54,282 have unknown material on at least one side and 10,413 are confirmed lead — where do those cluster against pre-1940 parcels, 1930s HOLC grades, and schools within 500 metres?',
    datasets: ['lead-service-lines', 'parcels', 'holc-redlining', 'schools'],
    datasetLabels: ['Lead Service Line Inventory', 'Parcels', 'HOLC Redlining Grades (1930s)', 'City Public Schools'],
    why: 'Under EPA\'s Lead and Copper Rule Improvements the city must replace every lead line and resolve every unknown on a deadline. Unknowns are not neutral — they cluster in the oldest housing stock — and sequencing replacement by building age, redlining grade and proximity to schools is the defensible way to spend the money.',
    agentPrompt: `Read ${LLMS_URL} for lead-service-lines, parcels, holc-redlining, and schools. Of 112,950 water service addresses, 54,282 have unknown material on at least one side and 10,413 are confirmed lead — where do those cluster against pre-1940 parcels, HOLC grades, and schools within 500 metres? In DuckDB with spatial and httpfs: lead-service-lines material and status fields are numeric domain codes, not text — utilstatus and custstatus use 0 Unknown, 1 Lead, 2 Non-Lead, 3 Galvanized Requiring Replacement, and utilmaterial/custmaterial use 0 Unknown, 84 Copper, 89 Galvanized, 109 Lead. Verify the headline counts with count(*) FILTER (utilstatus = 0 OR custstatus = 0) = 54,282, count(*) FILTER (utilstatus = 1 OR custstatus = 1) = 10,413 and count(*) FILTER (utilstatus = 3 OR custstatus = 3) = 801, and report the full utilstatus x custstatus cross-tab (41,422 addresses are unknown on both sides). Spatially join each service point to its parcel with ST_Within(lsl.geometry, parcels.geometry) and summarize by parcels.FirstYearBuilt decade, AsrLandUse1, NbrOfUnits and NBRHD, computing the unknown and lead rate for pre-1940 parcels against 1940-and-later. Assign each service point its 1930s grade with ST_Within(lsl.geometry, holc.geometry) and report unknown and lead rates by grade (31 A, 40 B, 39 C, 16 D polygons). For the school screen, transform both layers once — ST_Transform(geom, 'EPSG:4326', 'EPSG:26915', always_xy := true) — and use ST_DWithin(school_pt, lsl_pt, 500) to count unknown-material and lead service lines within 500 m of each of the 133 schools (USER_School_Name, USER_School_System), ranking schools by unknown count and by lead count. Output a replacement-priority table at neighborhood level: unknown lines, lead lines, galvanized-requiring-replacement lines, pre-1940 share, HOLC grade mix, and schools within 500 m. Caveats: this is a living inventory maintained by the Water Division and the unknown count falls as field verification proceeds, so date the figure; the address field joins to parcel situs addresses only fuzzily, so prefer the spatial join; the upstream service publishes in NAD83(2011) Illinois East and was reprojected to WGS84 for this mirror; and an unknown is not a lead line — it is an untested one.`
  },
  {
    id: 'city-county-commute-flows-regional-transit',
    order: 46,
    featured: true,
    theme: 'region-civics-economy',
    themeLabel: 'The Region, Elections, History & Economy',
    hook: 'The jobs are in the county; the workers are in the city',
    question: 'Using 149,566 LODES block-group commute pairs, how many city residents work in St. Louis County and how many county residents work in the city, which county municipalities absorb the most low-wage city-resident workers, and where would a regional transit conversation actually have to start?',
    datasets: ['lodes-commutes', 'lodes-jobs', 'acs-block-groups', 'municipal-boundaries'],
    datasetLabels: ['LODES Commute Flows', 'LODES Jobs', 'ACS Demographics — Block Groups', 'County Municipal Boundaries'],
    why: 'The 1876 "Great Divorce" left the city and the county as separate governments on one labor market. The LODES origin-destination file is the only dataset that measures that market directly, and routing its flows into the county\'s 126 municipal boundaries turns an abstract regionalism argument into a ranked list of destinations.',
    agentPrompt: `Read ${LLMS_URL} for lodes-commutes, lodes-jobs, acs-block-groups, and municipal-boundaries. Using 149,566 LODES block-group commute pairs, how many city residents work in St. Louis County and vice versa, which county municipalities absorb the most low-wage city-resident workers, and where would regional transit have to start? In DuckDB with spatial and httpfs: lodes-commutes is tabular with home_geoid, work_geoid, home_in_city, work_in_city, jobs, jobs_earn_low, jobs_earn_mid and jobs_earn_high. Sum jobs across the four quadrants of home_in_city x work_in_city to get internal, outbound, inbound and pass-through totals, then break outbound and inbound by earnings band. Block-group GEOIDs are 12 digits, the tract is left(geoid, 11), the city is prefix '29510' and St. Louis County is '29189'. The city catalog's acs-block-groups holds only the 314 city block groups, so pull county block-group geometry in place from the national mirror at https://data.source.coop/portolan-mirrors/us-census-catalog/block-groups/bg-income/bg-income.parquet (geoid, median_hh_income, pct_below_poverty, geometry) filtered to geoid LIKE '29189%', and assign each county work_geoid to a municipality with ST_Within(ST_Centroid(bg.geometry), muni.geometry) against municipal-boundaries (MUNICIPALITY, MUNI, MUNICODE, SQ_MILES, 126 rows) — transform to EPSG:26915 with ST_Transform(geom, 'EPSG:4326', 'EPSG:26915', always_xy := true) before any distance or area figure. Rank municipalities by total city-resident jobs and by jobs_earn_low, and compute each one's low-wage share. On the city side, join lodes-jobs (geoid, jobs_total, jobs_earn_low, workers_resident, jobs_healthcare, jobs_education, jobs_retail, jobs_food_accomm) to acs-block-groups to show which city block groups export the most low-wage commuters and how many of their households have no vehicle (pct_hh_no_vehicle, hh_no_vehicle). Close with the corridors implied by the top origin-destination pairs. Metro GTFS transit-routes and transit-stops are not yet mirrored here, so say explicitly that the transit framing is inferred from flows rather than measured against service, and that the analysis should be re-run against GTFS stop and frequency data once those collections land. Caveats: LODES includes out-of-state residents working in Missouri but not city residents working out of state, so Illinois flows are asymmetric; LODES is administrative, zero-filled and has no margins of error, while the ACS context does; and workplace geocoding in LODES is to the employer's reporting unit, which concentrates multi-site employers.`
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
  const base = String(siteUrl || homeConfig.siteUrl || 'https://taylor-geospatial.github.io/314maps').replace(/\/+$/, '');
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
