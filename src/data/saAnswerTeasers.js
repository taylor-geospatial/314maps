// Precomputed one-sentence findings for all 50 Cameron County cross-dataset questions.
// Synced 1:1 from public/answers/<id>.json as `{ [questionId]: { shortAnswer, headline } }`.

export const SA_ANSWER_TEASERS = {
  'starbase-city-limits-parcel-tax-base': {
    shortAnswer: 'Inside Census 2026 Starbase (1,011.8 ac), 824 CCAD parcels total $138.38M ($60.90M residential vs $51.24M commercial/industrial); Census and County boundaries diverge by 253.5 ac.',
    headline: 'City of Starbase Packs $138.38M in 2026 Real-Estate Value Across 1,012 Acres'
  },
  'starbase-cat1-cat5-storm-surge-exposure': {
    shortAnswer: 'NOAA SLOSH floods 57.3% of Starbase in a Cat 1 hurricane (med 3 ft), 83.2% in Cat 3 (med 7 ft), and 87.8% in Cat 5 (up to 19 ft); the 502-ft launch tower sits under 3–15 ft of surge inside FEMA Zone AE.',
    headline: 'Cat 5 Storm Surge Submerges 87.8% of Starbase Under Up to 19 Feet of Water'
  },
  'starbase-wastewater-outfalls-wetlands-habitat': {
    shortAnswer: '3 SpaceX TCEQ permits (including Launch Pad WQ0005462000) and 9 EPA NPDES permits sit at 0 meters—directly inside Final Piping Plover critical habitat—just 10–388 m from Proposed rufa red knot habitat and surrounded by 546.4 acres of NWI wetlands within 500 m.',
    headline: 'SpaceX Launch Pad and Production Permits Sit Directly Inside Piping Plover Critical Habitat'
  },
  'boca-chica-cbrs-no-federal-flood-insurance': {
    shortAnswer: 'Across Cameron County\'s 5 CBRS units (100,244 ac), 1,256 parcels worth $74.72M and 115 FEMA footprints sit where federal flood insurance is barred—led by TX-22P Andy Bowie ($44.42M), T11 South Padre ($15.55M), and T12 Boca Chica ($14.47M, overlapping 128 ac of Starbase).',
    headline: '$74.72M in Coastal Cameron Property Sits Where Federal Flood Insurance Is Prohibited'
  },
  'hwy-4-starbase-commute-chokepoint-crashes': {
    shortAnswer: 'TxDOT daily traffic 1.3 mi from Starbase on two-lane SH 4 exploded 31.3x from 79 (2015) to 2,473 (2022) (+3,030%), while 289 injury/fatal crashes (incl. 11 fatal/serious) clustered along SH 4 & SH 48.',
    headline: 'Traffic on Two-Lane SH 4 Jumped 31.3x Approaching Starbase as Corridor Crashes Climbed'
  },
  'starbase-workforce-housing-ripple-effect': {
    shortAnswer: 'Starbase & Port of Brownsville tracts draw 7,328 LODES8 commuters (66% high-wage, 84% inside Cameron); east/north Brownsville (ZIPs 78521 & 78526) supply the bulk, while 2026 HUD 2-BR rents stretch from $970 in Port Isabel to $1,550 on SPI.',
    headline: 'Brownsville Supplies 84%-Local Workforce to Starbase & Port Jobs While Northside Homes Top $308K'
  },
  'starbase-drone-ceilings-airspace-towers': {
    shortAnswer: 'FAA enforces 68 zero-foot drone tiles (28 at BRO, 40 at HRL) across 642 LAANC grids; Port Isabel (PIL) and Starbase sit in Class G surface airspace, where SpaceX\'s 502-ft launch tower and 344 tall obstacles (>=200 ft) pierce low-altitude corridors.',
    headline: '68 Zero-Foot Drone Zones, Class C/D Shelves, and 502-ft Starbase Towers Crowd Coastal Airspace'
  },
  'starbase-cell-towers-and-emergency-distance': {
    shortAnswer: 'Starbase sits 6.73 mi straight-line from Port Isabel Fire (across the Ship Channel) and 13.59 mi overland from Brownsville Station 8, 19.82 mi from the nearest acute-care hospital (19.87 mi to a Level III trauma helipad), and 6.05 mi from the nearest FCC cell tower.',
    headline: 'Starbase Sits 13.59 Miles Overland from Public Fire/EMS and Nearly 20 Miles from Trauma Care'
  },
  'ship-channel-lng-megaprojects-justice40': {
    shortAnswer: 'Within 5 miles of Brownsville\'s 3 FERC-approved LNG sites stand 13,364 buildings (10,454 homes), ~38,994 residents across 43 EJScreen block groups (52.4% low-income, 91.2% people of color), and 14 of 17 CEJST tracts (82%) designated Justice40 Disadvantaged.',
    headline: '10,454 Homes and 14 Justice40 Disadvantaged Tracts Sit Within 5 Miles of Brownsville\'s LNG Sites'
  },
  'lng-mega-pipelines-valley-crossing-whistler': {
    shortAnswer: 'Within 500 m of Cameron County\'s 24–54" gas transmission lines (145 mi, led by 42–48" Valley Crossing & Whistler) sit 914 buildings (739 homes) and 9 colonias (3,457 est. pop, incl. 3 Red colonias crossed at 0–433 m), while 0 public schools fall inside 500 m (nearest: Rancho Verde Elem at 619 m).',
    headline: '739 Homes and 9 Colonias Sit Within 500 Meters of Cameron\'s 24–54" Natural Gas Arteries'
  },
  'cameron-data-center-power-siting-corridors': {
    shortAnswer: '47 of 58 substations sit on dry ground outside FEMA 100-year floodplains within 500 m of 138–345 kV lines; Rio Hondo 345 kV (401.6 MW wind within 10 km, 7 HV lines) and San Benito\'s 345 kV hub (12 HV lines) lead.',
    headline: 'Rio Hondo 345 kV and San Benito Lead 47 Dry High-Voltage Grid Nodes Near 2,058 MW of Valley Power'
  },
  'wind-turbine-boom-rural-land-and-tax-rolls': {
    shortAnswer: 'Los Fresnos CISD captures 173 of Cameron County\'s 258 wind turbines (67.1%, 507.9 MW), ahead of Rio Hondo ISD (35 turbines, 93.25 MW) and Lyford CISD (30 turbines, 65.0 MW).',
    headline: 'Los Fresnos CISD Hosts Two-Thirds of Cameron County\'s 258 Wind Turbines Across 135 Rural Ranch Parcels'
  },
  'industrial-spills-complaints-port-corridor': {
    shortAnswer: '1,768 of 2,224 EPA FRS industrial sites (79.5%) sit in high-EJScreen block groups; diesel/fuel drives TCEQ\'s 416 spills while air (570) and water (514) lead 1,616 complaints.',
    headline: 'Nearly 80% of Cameron\'s EPA-Regulated Sites Sit in High-Burden EJScreen Block Groups Alongside 2,032 TCEQ Incidents'
  },
  'ship-channel-deepening-dredge-seagrass': {
    shortAnswer: 'Dredge Areas DA 4 (555.5 ac) and DA 2 (82.8 ac) sit just 120 m and 234 m from Laguna Madre seagrass and directly abut estuarine wetlands; 681.1 acres of seagrass and 3,165.4 acres of marsh lie within 1 km of the 8 basins.',
    headline: 'Two Port of Brownsville Dredge Basins Sit Within 235 Meters of Laguna Madre Seagrass Beds and Directly Abut Tidal Marsh'
  },
  'orphan-oil-wells-propane-tanks-near-homes': {
    shortAnswer: 'Only 4 buildings and 0 schools sit within 500 m of Cameron\'s 5 orphan/injection wells, but 66,598 buildings (45.9%) and 89 of 160 schools sit within 500 m of RRC-registered LP-Gas sites (plus 6,832 buildings near legacy wells).',
    headline: 'Urban Propane Sites Surround 89 Cameron Schools & 66,598 Buildings, While 5 Orphan/Injection Wells Sit in Remote Ranches'
  },
  'cat1-cat3-cat5-surge-coastal-cities-billions': {
    shortAnswer: 'Cameron storm-surge exposure escalates from 1,240 buildings ($1.30B) at Cat 1 to 6,586 ($3.97B) at Cat 3 and 22,586 buildings ($7.93B—20.7% of county tax base) at Cat 5, submerging 95–100% of SPI, Port Isabel, Laguna Vista & Starbase.',
    headline: 'Category 1 to Category 5 Hurricane Surge Multiplies Cameron County Exposure Sixfold—From $1.30B to $7.93B'
  },
  'usibwc-levees-546k-people-behind-the-wall': {
    shortAnswer: 'Behind USIBWC\'s 3 accredited levees shielding 546,740 Valley residents, 37,679 Cameron buildings sit within 3 km (12,848 within 1 km)—including 4,281 on low-lying ground under 25 ft NAVD88 and 2,397 inside unprotected FEMA SFHA.',
    headline: '37,679 Cameron Buildings Sit Within 3 km of USIBWC\'s Rio Grande Levees—88.5% Mapped as Zone X Minimal Risk'
  },
  'spi-tirz-real-estate-boom-inside-ve-zones': {
    shortAnswer: 'SPI\'s 277 TIRZ parcels surged +$62.79M (+67.5%) from $93.03M in 2014 to $155.82M in 2024; 91.7% sit in FEMA floodplains (246 AE: +$56.10M / +92.7%; 8 VE: +$1.05M) and 238 (85.9%) flood at +6 ft sea-level rise.',
    headline: 'South Padre Island\'s TIRZ Boom Added $62.79M (+67.5%) Mostly Inside Zone AE & Future +6 ft Sea-Level Rise Zones'
  },
  'brownsville-resacas-dredging-water-quality-flood': {
    shortAnswer: '228 of Brownsville\'s 240 resaca segments (95%) remain undredged (only 12 Town Resaca segments dredged), while 1,123 EBFE flood-risk buildings sit within 300 m and 183/247 BPUB lab samples exceeded Texas\'s 126 MPN E. coli standard.',
    headline: '95% of Brownsville\'s Resaca Segments Remain Undredged While E. Coli Tops 2,419 MPN Near 1,123 Flood-Prone Buildings'
  },
  'hurricane-evacuation-bottlenecks-vulnerable-care': {
    shortAnswer: 'SH 48 is Cameron\'s top evacuation choke point with 10.23 of 22.02 miles (46.5%) inside FEMA 100-year floodplains; 50 of 159 evacuation-route bridges are rated Fair (led by 34 on I-69E), while Harlingen 78550 & Brownsville 78520/78521 hold 87% of elder/dialysis care.',
    headline: '46.5% of Coastal Evacuation Highway SH 48 Crosses FEMA Floodplains, While 50 Aging Bridges & 1,976 Elder-Care/Dialysis Slots Cluster Along I-69E'
  },
  'harlingen-stormwater-cip-vs-flood-zones': {
    shortAnswer: 'Excluding a 190,298-acre watershed study polygon, only 213 of Harlingen\'s 638 FEMA floodplain homes (33.4%) sit inside a localized drainage CIP; 248 (38.9%) lie beyond 250 m of any city drainage CIP or detention pond, and 73 (11.4%) also sit beyond 500 m of CCDD5 ditches.',
    headline: '248 of 638 Harlingen Floodplain Homes Sit Outside Localized City Drainage Projects and Ponds'
  },
  'historic-hurricanes-and-high-hazard-dams': {
    shortAnswer: 'Cameron County\'s 42 USACE NID dams include 3 High-Hazard levees shielding 3,468 buildings within 2 km — led by Poor-condition Raw Water Reservoir No 2 Levee (2,298 buildings, +22.0 ft crest drop) and 1926 La Feria Reservoir Levee (1,025 buildings) — alongside 152 NOAA severe windstorm tracks (33 at >=64 kt).',
    headline: '3 High-Hazard Dams (1 in Poor Condition) Sit Within 2 km of 3,468 Buildings Across Flat Rio Grande Delta Terrain'
  },
  'cameron-2024-red-flip-income-language-map': {
    shortAnswer: 'Trump won Cameron County 52.4% to 46.6% (+5.8 pts across 64 of 101 precincts), while Democrats held U.S. Senate (-4.3) and TX-34 (-0.5); homeownership (r=+0.51) outpaced income (r=+0.41) as the top precinct correlate.',
    headline: 'Homeownership (r=+0.51) and Income Tracked Cameron\'s 2024 Red Flip Amid Heavy Ticket-Splitting'
  },
  '2024-precinct-shift-colonias-and-broadband': {
    shortAnswer: 'Cameron\'s 22 high-colonia precincts (3+ colonias, 146 total) voted +11.8% R-D — over triple the +3.4% margin in zero-colonia urban precincts — despite 12x higher FCC broadband gaps (0.72% vs 0.06%) and 3.5 mi average distance to early voting (up to 12.4 mi).',
    headline: 'High-Colonia Precincts Swung +11.8% Red Despite 12x Larger Broadband Gaps and Longer Drives to Vote Early'
  },
  '2024-vote-near-spacex-lng-energy-corridors': {
    shortAnswer: 'Starbase/Port of Brownsville Precinct 14 packs 5,325 LODES8 jobs (3,879 high-wage, 2,572 industrial) and went +9.0% R-D, while SPI/Laguna Vista surged +22.4% R-D — yet Port Isabel stayed blue (-4.9%) and Harlingen/San Benito (+7.1%) out-swung urban Brownsville (+1.0%).',
    headline: 'Starbase Precinct 14 (+9.0%) and SPI Coast (+22.4%) Backed Trump, While Port Isabel Stayed Blue (-4.9%)'
  },
  '624m-border-crossings-freight-and-crashes': {
    shortAnswer: 'Brownsville (624.6M crossings; 7.83M trucks, 84.1M pedestrians) and Progreso (146.7M) feed RGVMPO freight corridors capturing 1,373 of Cameron\'s 6,884 collisions (19.9%), led by I-69E (401 crashes), Bus 77 (162), and SH 4 (149, 18 pedestrian hits).',
    headline: '771M Border Crossings Funnel Into Freight Corridors Carrying 1,373 Collisions Across I-69E, Bus 77, and SH 4'
  },
  'international-bridges-rail-and-cargo-theft': {
    shortAnswer: 'Port of Brownsville (#41 U.S., 11.26M tons), Port of Harlingen (#123, 1.99M tons), 5 border bridges, and 224.5 rail miles (UP, CPKC, RVSC, BRG) contrast sharply with 180 FBI cargo-theft reports (2016–2025, $723,192 stolen, 2.5% recovered) led by SPI PD (53), Los Fresnos (41), and Sheriff/La Feria/Rio Hondo.',
    headline: 'Port #41 Brownsville (11.3M Tons) & 224 Rail Miles vs. $723,192 in NIBRS Cargo Theft (2.5% Recovered)'
  },
  'brownsville-downtown-tirz-near-gateway-bridge': {
    shortAnswer: 'Brownsville\'s Downtown TIRZ #3 holds 1,257 parcels worth $304.6M (median built 1969) and captured 515 real building permits totaling $65.65M (2023–2026) — 89.7% of the $73.19M Downtown Renaissance pipeline, anchored by the $17.4M El Jardin Apartments and $10.0M E 14th St apartments.',
    headline: 'TIRZ #3 Captures 90% ($65.6M) of Downtown Brownsville\'s Permitted Investment Next to Gateway Bridge'
  },
  'red-yellow-colonias-flood-clay-and-sewer': {
    shortAnswer: 'Among Cameron\'s 40 Red and 41 Yellow colonias (21,785 residents), 56 sit on expansive clay/Group D soils, 28 overlap FEMA floodplains (>5% area), 28 lie outside municipal sewer CCNs (9 outside any CCN), and 6 hit all three hazards simultaneously (Lago, Arroyo City Annex Subdivisio, Green Valley Farms, Glenwood Acres, Del Mar Heights).',
    headline: '56 of 81 Red & Yellow Colonias Sit on Expansive Clay Soils; 10 Communities Hit Flood, Clay & Municipal Sewer Gaps'
  },
  'colonias-transit-broadband-clinic-deserts': {
    shortAnswer: '96 of Cameron\'s 172 colonias (56%) sit >1 mile from transit (up to 17.4 mi), 101 (59%) sit >5 miles from any HRSA FQHC clinic (up to 18.6 mi), 22 overlap FCC broadband-gap hexes, and 16 colonias (2,101 residents, led by Rangerville, Los Nogales Estates, Las Rusias, Santa Elena) suffer all three deficits simultaneously.',
    headline: '16 Cameron Colonias Face Triple Isolation Across Transit, Broadband & Safety-Net Clinic Access'
  },
  'bpub-unknown-lead-pipes-historic-schools': {
    shortAnswer: 'Of Brownsville PUB\'s 58,891 water service lines, 18,007 (30.6%) are unknown, galvanized, or confirmed lead — 80.1% serve pre-1986 buildings, 5,959 sit within 500 m of 65 public schools, and 2,219 fall inside Brownsville\'s historic districts.',
    headline: '18,007 Brownsville Water Lines Lack Verified Pipe Materials — 80% Built Before 1986'
  },
  'rent-burden-vs-lihtc-and-section-8-vouchers': {
    shortAnswer: '66 of Cameron County\'s 121 census tracts (54.5%) have zero LIHTC or HUD-assisted apartments yet hold 6,817 cost-burdened renters; 14 zero-supply tracts exceed 50% renter burden, led by Brownsville Tract 126.16 (84.0%) and Tract 133.09 (75.0%).',
    headline: '66 Cameron Tracts Have Zero Subsidized Apartments Despite 6,817 Cost-Burdened Renters'
  },
  'opportunity-zones-real-permits-brownsville-harlingen': {
    shortAnswer: 'Cameron County\'s 16 Opportunity Zones captured just 5.6% of Brownsville building permits (1,084 of 19,335; $87.6M) and 13.2% of Harlingen plan reviews (77 of 584), while 5 OZ tracts logged zero permits in either city.',
    headline: 'Opportunity Zones Captured Just 5.6% of Brownsville Permits and 13.2% of Harlingen Plan Reviews'
  },
  'safmr-rent-squeeze-vs-2026-home-prices': {
    shortAnswer: 'After a +40.3% 5-year FHFA house-price surge (+88.6% over 10 years), coastal ZIPs 78597 (South Padre Island: $654,521 median home, 35.2x annual 2BR SAFMR) and 78578 (Port Isabel: $268,713 vs. county-low $970/mo SAFMR, 23.1x) stretch furthest out of reach, while Combes (6.3x), Santa Maria (6.6x), and Santa Rosa (9.5x) stay most affordable.',
    headline: 'Cameron Home Prices Jumped +40.3% in 5 Years — Leaving Port Isabel and SPI 23x–35x Above HUD Rents'
  },
  'leaking-tanks-sewer-overflows-ejscreen': {
    shortAnswer: 'Four majority-low-income ZIPs — Harlingen 78550 (108 LPSTs, 5 open), Brownsville 78521 (65, 3 open), San Benito 78586 (39, 3 open), and La Feria 78559 (11, 3 open) — hold 70% of Cameron\'s 20 open leaking fuel tanks, while Brownsville PUB accounts for 15.31M of 16.71M gallons of sewage overflows.',
    headline: 'Harlingen 78550, East Brownsville & San Benito Bear the Brunt of 401 Leaking Tanks and 16.7M Gal of Sewage Spills'
  },
  'cameron-speed-traps-stops-vs-index-crime': {
    shortAnswer: 'Tiny SH 100 and I-69E corridor towns dwarf Cameron\'s big cities: Port Isabel (1.46 stops/resident), Los Fresnos (1.34; 11,636 stops vs. Harlingen\'s 11,241), and South Padre Island (1.34) pull over drivers at 17x–18x Brownsville\'s rate (0.08/resident), while Laguna Vista logs 216.5 stops per Index crime.',
    headline: 'Highway-Corridor Towns Pull Over Drivers at Up to 18x Brownsville\'s Per-Capita Rate'
  },
  'nibrs-clearance-and-staffing-across-31-agencies': {
    shortAnswer: 'Across 12 year-round Cameron police agencies (excluding South Padre Island\'s tourist-inflated 13.48 officers/1k), higher sworn staffing strongly tracks higher arrest ratios (r = 0.83) — from Port Isabel (62.5% at 3.42/1k) down to Brownsville (24.8% at 1.08/1k) and Cameron County Sheriff (23.7% at 1.03/1k).',
    headline: 'Excluding Beach-Town SPI, Higher Police Staffing Strongly Tracks Higher Arrest Ratios (r = 0.83)'
  },
  'officer-shootings-custodial-deaths-ej-tracts': {
    shortAnswer: 'Cameron County logged 25 officer-involved shootings from 2015–2024 (9 fatal civilian, 13 injured civilian, 3 officers shot), led by Brownsville PD (11) in block groups averaging 55.1% low-income, alongside 64 custodial deaths since 2005 led by Cameron County Sheriff (26).',
    headline: '25 Officer Shootings and 64 Custodial Deaths Mapped Across Cameron County Agencies'
  },
  'criminal-court-backlog-vs-dps-statutes': {
    shortAnswer: 'Cameron County\'s court backlog split in two: misdemeanor pending cases plunged -66.6% from 6,147 (2022) to 2,053 (July 2026) via a 194.4% disposition blitz in 2025, while felony District dockets remain +90.0% above 2018 (2,660 pending) as NIBRS arrests climbed +40.1%.',
    headline: 'Misdemeanor Backlog Dropped 66.6%, But Felony Dockets Still Sit +90.0% Above 2018'
  },
  'rural-fire-ems-hospital-blind-spots': {
    shortAnswer: 'Outside Cameron\'s 19 incorporated cities, 4,339 of 39,533 rural structures (11.0%) sit >5 miles from a fire/EMS station and 2,618 (6.6%) sit >15 miles from an open acute-care hospital — while 100% of Port Isabel, South Padre Island, and Starbase also exceed 15 miles from acute hospital care.',
    headline: '4,339 Rural Cameron Structures Sit >5 Miles From Fire/EMS — and All Coastal Cities Sit >15 Miles From an ER'
  },
  'diabetes-uninsured-hotspots-food-and-clinics': {
    shortAnswer: 'Census Tract 139.01 in Brownsville hits Cameron County peaks of 30.3% adult diabetes and 54.6% uninsured; countywide, 75 of 119 tracts (254,144 residents) have zero full-service SNAP grocers, while Census Tract 125.12 (Brownsville) scores highest (76.6/100) on combined disease, uninsured, food, walkability, and clinic isolation.',
    headline: 'Cameron County Health Deserts: 75 of 119 Tracts Lack a Full-Service SNAP Grocer as Diabetes Reaches 30.3%'
  },
  'tea-school-ratings-isd-borders-home-values': {
    shortAnswer: 'Point Isabel ISD commands Cameron County\'s highest 2026 median single-family home value ($329,263, 3.5x Santa Maria ISD\'s $95,349), yet Los Fresnos CISD (87.6 avg, 8 A-rated) and Brownsville ISD (87.3 avg, 30 A-rated) outscore it on 2025 TEA ratings; Opportunity Zone campuses trail non-OZ schools by just 1.6 points.',
    headline: 'Coastal Home Prices Don\'t Buy Higher TEA Grades: Los Fresnos (87.6) and Brownsville (87.3) Lead Cameron\'s 10 School Districts'
  },
  'broadband-divide-and-childcare-deserts': {
    shortAnswer: 'Cameron County averages just 11.1 licensed childcare seats per 100 children (13,537 seats for 122,156 kids), while 8.1% of children (9,838) lack home broadband despite 99.7% FCC nominal coverage — hitting coastal Port Isabel / Laguna Vista (ZIP 78578: 5.7 seats/100 kids, 23.0% youth no-broadband, 42.5% no fiber) hardest.',
    headline: 'Rural Cameron\'s Double Bind: 4 ZIP Codes Have Zero Licensed Childcare While 9,838 Children Lack Home Broadband'
  },
  '956-commute-web-brownsville-harlingen-spi': {
    shortAnswer: 'Cameron County\'s 146,355 workplace jobs are tied to 112,391 intra-county commutes and 40,354 daily cross-county trips with Hidalgo County, yet 18.8% of all jobs (27,521) — and 63 of 303 dense 100+ job blocks — sit more than 400 meters from any BMetro, Valley Metro, or Island Metro bus line.',
    headline: 'The 956 Commute Web: 18.8% of Cameron County\'s 146,355 Jobs Sit Beyond Walkable Bus Access'
  },
  'spi-vs-brownsville-harlingen-nightlife-crashes': {
    shortAnswer: 'No — South Padre Island (ZIP 78597) generates 36.5% of Cameron County\'s 2025 bar sales ($35.57M) but logged only 11 late-night injury crashes (2 fatal/serious), whereas East Brownsville (78521: $6.74M sales) recorded 214 late-night crashes and 30 fatal/serious wrecks.',
    headline: 'South Padre Island Leads Bar Sales ($35.6M), But Brownsville & Harlingen Absorb Cameron\'s Deadliest Late-Night Crashes'
  },
  'ocelot-refuge-corridors-vs-turbines-highways': {
    shortAnswer: '51 of Cameron County\'s 258 wind turbines (104 within 5 km) stand within 2 km of Laguna Atascosa and Lower Rio Grande Valley National Wildlife Refuges — as close as 72 m at San Roman — while 2,237 injury crashes (135 fatal/serious) ring the refuges\' 2 km road buffer.',
    headline: 'Hemmed In: 51 Wind Turbines and 2,237 Injury Crashes Press Within 2 km of Cameron\'s Ocelot Wildlife Refuges'
  },
  'prime-rgv-cropland-vs-subdivision-sprawl': {
    shortAnswer: 'Harlingen\'s Future Land Use Map earmarks 13,288 acres of agricultural and vacant land for urban conversion — 11,447 acres (86.1%) on NRCS Prime Farmland soils and 4,989 acres actively farmed in 2024 (led by 2,711 ac sorghum and 1,725 ac cotton) — while 102 subdivisions platted in 2023–2026 already lock in 3,269 lots across 1,234 acres (93.2% prime soil).',
    headline: 'Delta Farmland to Suburbs: 11,447 Acres of Prime Soil and 4,989 Acres of 2024 Crops Sit in Harlingen\'s Conversion Zones'
  },
  'irrigation-canals-drought-and-brackish-water': {
    shortAnswer: 'Cameron County\'s 13 irrigation districts span 269,367 acres — anchored by CCID2\'s 79,883 acres with 190.1 miles of unlined earthen canals — while 188 TWDB BRACS brackish wells and 1,852 submitted driller reports cluster heaviest across CCID2 (58 BRACS), La Feria ID #3 (596 driller reports), and CCID1 (561 reports, 97 irrigation wells).',
    headline: 'Turning Underground: 471 Brackish Wells and 2,776 Driller Reports Overlap Cameron\'s 269,367-Acre Irrigation Network'
  },
  'caracara-trails-bike-crashes-and-sidewalks': {
    shortAnswer: '208 of Cameron County\'s 229 geocoded bicycle crashes (90.8%) — including 34 of 35 fatal/serious wrecks (97.1%) — happened more than 500 meters away from all 9 federally funded RGVMPO TASA projects ($6.24M), while only 30 of 447 Caracara Trail miles are built.',
    headline: 'Missing the Hotspots: 90.8% of Cameron Bike Crashes — and 34 of 35 Fatal/Serious Wrecks — Fall Outside Funded TASA Projects'
  },
  'spi-public-beach-access-parking-and-sea-level': {
    shortAnswer: 'Pearl beach access (4.56 ft NAVD88) and Pearl/Metro parking (5.92 ft) sit lowest on South Padre Island and flood first under NOAA +6 ft sea-level rise; while foredune elevations keep all 28 walkovers and 27 parking lots dry at +1 ft and +3 ft, 17 of 28 accesses sit within 100 meters of +3 ft water, and +10 ft SLR submerges 17 accesses and 22 of 27 parking lots (261 of 349 spaces).',
    headline: 'Dunes Shield Walkovers Early, But Parking Sits Lower: Pearl Floods First at +6 ft as Rising Seas Close In on South Padre Island'
  }
};

export function getAnswerTeaser(questionId) {
  if (!questionId) {
    return '';
  }
  const entry = SA_ANSWER_TEASERS[questionId];
  if (typeof entry === 'string') {
    return entry.trim();
  }
  if (entry && typeof entry.shortAnswer === 'string') {
    return entry.shortAnswer.trim();
  }
  return '';
}

export function getAnswerHeadline(questionId) {
  if (!questionId) {
    return '';
  }
  const entry = SA_ANSWER_TEASERS[questionId];
  if (entry && typeof entry.headline === 'string') {
    return entry.headline.trim();
  }
  return '';
}
