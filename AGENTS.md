# 314maps agent norms

## 314maps — St. Louis Open Data Browser

This repository is **314maps**, the St. Louis open-data browser, a single-catalog
customization of [portolan-browser](https://github.com/portolan-sdi/portolan-browser)
(ISC license). It serves one thin root catalog:
`https://data.source.coop/tge-labs/314maps/catalog.json` (pipeline repo:
[taylor-geospatial/314maps-catalog](https://github.com/taylor-geospatial/314maps-catalog),
which itself links out to the
[City of St. Louis open data mirror](https://data.source.coop/tge-labs/st-louis-open-data-mirror)
and the St. Louis County open data mirror). Built by
[Taylor Geospatial Engine / TGE Labs](https://taylorgeospatial.org). Site:
<https://research.taylorgeospatial.org/314maps/>. Sibling portal: the
[St. Louis Data Browser](https://research.taylorgeospatial.org/stlouis-data-browser/).

This repo is itself a rebrand of [956maps](https://github.com/isaaccorley/956maps)
(Cameron County, TX), which is in turn a customization of
[210maps](https://github.com/isaaccorley/210maps) (San Antonio & Bexar County) —
both built by [Isaac Corley](https://isaac.earth). See `README.md` for the
full lineage and credits. History in this file and in commit messages that
predate the 314maps rebrand may still mention Cameron County, 956maps, or
Bexar County; that is expected and does not need to be scrubbed.

### Where customization lives

Keep site-local changes isolated to these files so upstream `portolan-browser` changes stay easy to re-merge:

| File | Owns |
| --- | --- |
| `config/config.js` | Catalog URL, title, `enforcedColorMode: "light"`, `/314maps/` pathPrefix, hash routing, `allowedDomains` |
| `config/basemaps.config.js` | Earth basemaps and St. Louis `MAP_CONSTRAINTS` (city-tight + region-wide bounds) |
| `config/home.config.js` | Starter dataset IDs & example St. Louis places, catalog base URL, official source URLs, footer columns, `datasetCopy`, `categories` |
| `config/widgets.config.js` | Mounts `SaFooter` at upstream's `footer-start` hook |
| `src/locales/en/custom.json` | Plain civic noun overrides ("Dataset", "Topic", "Files & Downloads", "Table Preview") and `sa.*` UI strings |
| `src/theme/variables.scss` | `$sa-*` color, type, concentric radius, hairline shadow and motion tokens (single source of truth). The "Gateway Stainless" St. Louis palette: Mississippi river-blue chrome under a fleur-de-lis gold rule, Gateway Arch stainless/graphite neutrals, Old Courthouse dome green, St. Louis brick red. Every pair is annotated with its measured WCAG ratio — keep the annotation when you change a value |
| `brand/` | Source SVGs for the mark, favicon, OG badge and OG card. `public/logo.svg`, `public/favicon.svg` and `public/og-badge.svg` are copies; the PNGs are Playwright renders of them |
| `src/theme/custom.scss` | Page width, translucent header, softened survey grid, ObsidianUI card/control/map overrides, all from `$sa-*` variables |
| `index.html` | Favicon/logo, Google Fonts, meta, title, OG/Twitter tags |
| `public/logo.png`, `public/favicon.png`, `public/og-card.png`, `public/data/stl_places.json`, `public/data/stl_hero_voxel.json` | 314maps emblem, Open Graph card, offline St. Louis places index, and the downtown St. Louis riverfront voxel diorama |
| `scripts/generate-hero-voxel.mjs` | Builds `public/data/stl_hero_voxel.json` from real coordinates plus fixed-seed infill. Edit the scene here and re-run `bun scripts/generate-hero-voxel.mjs`; never hand-edit the JSON |
| `src/components/SaHeader.vue` | Header bar and skip link; also sets the document title and share metadata per page |
| `src/components/SaHome.vue`, `SaVoxelHero.vue`, `SaSearchBox.vue`, `SaLocationBriefing.vue`, `SaCategoryFilter.vue`, `SaDatasetRow.vue`, `SaCodeAccess.vue`, `maps/SaFeatureInspector.vue` | Home page (voxel hero, unified dataset + address search, live DuckDB-WASM briefing, Popular ranking, map/table filters, collapsed dev disclosure) and MapLibre click-to-inspect feature card |
| `src/components/SaFooter.vue`, `SaSnapshotSources.vue` | Quiet attribution, last-updated date, official portal links/link columns, and the live-catalog snapshot source list |
| `src/components/SaAgentQuestions.vue`, `SaNeighborhood3d.vue` | Cross-dataset question cards on the home page, and the 3D neighborhood diorama used from location briefings |
| `src/components/SaRiskMeter.vue`, `SaCategoryBars.vue`, `SaCivicList.vue`, `SaZoningSummary.vue` | Briefing meters (Lead pipes / Vacancy & blight / Redlining legacy / Market strength, plus a conditional Flood row, and a muted city-only state for points outside the city), activity bar charts (311 requests, crime incidents), civic row list (catalog links, external links, muted coverage statements), and the zoning summary card |
| `src/views/SaQuestionAnswer.vue` | Per-question static/agent answer page; must render question + agent prompt gracefully even with no answer JSON on disk. The answer `summary` is reflowed into paragraphs (`saAnswerText.js`) with only the clamped lead one open until "Show more", and the KPI strip sits **below** the map — both so the map is on screen without scrolling; `scripts/generate-seo.mjs` must keep the static page's markup, order and `.summary-toggle` behaviour in step |
| `src/data/saAgentQuestions.js`, `saAgentQuestionsAll.js`, `saAnswerTeasers.js` | Featured + full St. Louis cross-dataset question set and home-page answer teaser stubs |
| `public/answers/*.json` | Per-question generated answer payloads (optional; UI degrades gracefully when absent) |
| `src/utils/saLayerResolve.js`, `saCountyBriefing.js`, `saCityInsights.js` | Shared layer-URL resolution (city/county bases, tilesets, `-joined` siblings), the St. Louis County half of the briefing (council/fire/police/ESN/zoning/parks/tax code, FEMA county flood, national ACS + CDC tracts), and the city "what is around here" rows (recent sales, transit, businesses, permits, parks, fire station) |
| `src/utils/saGazetteer.js` | The cloud-native gazetteer matching engine: normalization, variant expansion, row-group statistics probes, range interpolation, the miss-retry chain, and hit formatting. Deployment-specific values (postal pattern, directionals, honorific folds, probe budgets, match confidences) are frozen constants in one configuration block at the top; every matching rule below it is a small exported pure function. Keep it that way — see "Geocoder engine" below |
| `scripts/geocoder-harness.mjs`, `tests/fixtures/geocoder/gazetteer-cases.json` | `bun run harness:geocoder` — 1,600-case accuracy harness over the live published index, with gated per-category thresholds |
| `src/utils/saHome.js`, `saProjections.js`, `saConstants.js`, `saGeocoder.js`, `saDuckdb.js`, `saPlainLanguage.js`, `saFeatureFormat.js`, `saStacClean.js`, `saVoxelRenderer.js`, `saNeighborhood3d.js`, `saShareUrl.js`, `saReportEnrich.js`, `saReportExport.js`, `saReportMeta.js`, `saReportPdf.js`, `saReportPptx.js`, `saQuestionMapStyle.js`, `saAnswerText.js` | `index.json` hydration, Popular ranking, EPSG:26915/3857 projections, St. Louis city/region bounds checks, tiered geocoding, the live location-briefing layer registry, plain-language dictionaries (floodplain, vacancy, HOLC, A–L zoning, CSB/NIBRS labels), map attribute formatting, STAC sanitization, Canvas2D isometric voxel renderer, 3D neighborhood engine, share-URL state, PDF/PPTX report export, and the sentence-safe paragraph reflow both question-answer renderers apply to a generated `summary`/`caveats` string (reflow only — it never rewords or drops text) |
| `tests/unit/sa*.spec.js` | Unit tests for hydration, search ranking, projections, geocoding helpers, location relevance, and report generation — assertions must match St. Louis strings/bounds, kept in the same commit as the code change they cover |
| `scripts/verify-314maps.mjs` | Playwright smoke check of a running build (branding, search, address briefing, map constraints, console errors) |
| `scripts/generate-seo.mjs` | Build-time generator emitting `llms.txt`, `llms-full.txt`, `robots.txt`, `sitemap.xml`, and static `schema.org/Dataset` + `Place` HTML pages under `dist/` |
| `scripts/stl_neighborhoods_summary.json`, `scripts/index-fallback.json` | Build-time data snapshots consumed by `generate-seo.mjs` when the live catalog or neighborhoods parquet is unreachable |
| `.github/workflows/deploy.yml` | GitHub Pages build & publish (`SB_pathPrefix="/314maps/"`, `SB_historyMode="hash"`, no `cname:` — the custom domain is the org Pages domain, not a repo-level CNAME) |

Small upstream integration edits exist only in `src/StacBrowser.vue` (mounts `SaHeader`, hides
`.page` on root), `src/views/Catalog.vue` (mounts `SaHome` on root; no map for datasets without
geometry), `src/components/MapView.vue` (centers and drops a pin when `.lat`/`.lon` query params are present), and `src/components/maps/MapMixin.js` (spreads `MAP_CONSTRAINTS`).

### Data wiring (St. Louis layers behind the briefing, reports, and 3D view)

The deferred "deep data-wiring" bucket is **cleared**: `saDuckdb.js`, `saPlainLanguage.js`,
`saFeatureFormat.js`, `saNeighborhood3d.js` and the four `saReport*` modules all query real
City of St. Louis (and, for jurisdiction, St. Louis County) collections. Notes worth keeping:

- **Covering column.** Most published city GeoParquets name the GeoParquet covering column
  `bbox`, but `government/csb-311-requests` and `law-safety-and-justice/crime` name it
  `geometry_bbox` — and the collection metadata is not a reliable guide either way.
  `saNeighborhood3d.js` sniffs the real schema per file (`detectBboxColumn`) and aliases it to
  `row.bbox`, so callers never branch on it. Do the same for any new layer.
- **Nearby radius.** The briefing's "right here" counts (311 requests, crime incidents,
  land-bank and vacancy parcels) use a 150 m radius with GeoParquet row-group bbox pruning.
  311 is 1.5M rows in 76 Hilbert-ordered row groups, so a 150 m box reads ~2 groups.
- **Layers with no St. Louis equivalent were dropped, not faked.** No hospitals, soil survey,
  storm surge, colonias or crash data are mirrored. Two entries on this list were wrong and
  have been corrected: `transit-stops` **is** published (Metro GTFS, 5,215 stops, with
  `routes_served`, `n_routes` and `weekday_trips` already summarized per stop, in a single
  400 KB row group), and while there is no dedicated fire-station collection,
  `overture-places` carries named stations at `basic_category = 'fire_station'` (34 inside
  the city once clipped to `city-boundary`; the raw 49 sweeps in Illinois and county
  departments, and contains duplicate name variants at identical addresses -- so the
  briefing names the *nearest* one and never publishes a count from it).
- **The briefing's meters, and why Flood is conditional.** The band is Lead pipes
  (`lead-service-lines`, 400 m), Vacancy & blight (`vacancy-composite` + `lra-property`,
  150 m), Redlining legacy (`holc-redlining`), Market strength (`market-value-analysis`),
  and — only when the point is inside or within 250 m of a polygon — Flood (`floodplain`).
  The city floodplain layer is 329 polygons along the rivers, so an unconditional Flood row
  read "Not mapped" for most of the city; `briefing.floodNearby.within` gates both that row
  and the 3D Flood lens tab, via `queryPmtilesNear` in `saPmtilesLookup.js`. The order and
  the conditional live in `buildRiskMeterRows` (`saReportExport.js`) so the page, the PDF
  and the PPTX render one list — do not hand-write the rows in a renderer again.
- **Lead meter breakpoints are measured, and must stay that way.** 25/50/75% unknown-or-lead
  are the quartiles of the real citywide distribution (all 112,950 service points binned into
  400 m cells, the 781 cells with ≥20 points: p25 32.5, p50 60.0, p75 76.0; citywide 57.2%
  unknown or lead, 9.9% confirmed). Re-measure before changing them — a scale calling 40%
  "high" marks three-quarters of the city the same colour. `LEAD_BREAKS` in
  `saPlainLanguage.js` carries the derivation.
- **`parcels.VacantLot` is `0 / -1`, not `0 / 1`.** The Access-style boolean caught the 3D
  engine out: `parcelLandUseFromZoning` tested for `1` and so matched none of the city's
  23,151 vacant parcels. Any new read of an assessor boolean (`VacantLot`, `OWNEROCC`) must
  test `-1`.
- **MVA cluster values are not all single letters.** `MVACluster` carries `Insufficient Data`
  alongside A–I; match the whole value, because taking its first character scores it as
  cluster I, the weakest band.
- **Permits have no geometry -- but their published `-joined` siblings do.** The tabular
  `occupancy-permits`, `electrical-permits`, `plumbing-permits`, `mechanical-permits` and
  `street-permits` join by parcel handle / city block. However, each of the four trade
  collections also publishes a `<collection>-joined.parquet` data asset carrying the parcel
  polygon plus a `bbox` covering column, which is what makes the briefing's radius permits
  row possible (`saCityInsights.js`). `property-sales-joined.parquet` is the same pattern.
  The trade-off is granularity: the joined files keep only `PERMIT_YEAR` / `SALE_YEAR` and
  drop `ISSUEDATE` / `SaleDate`, so these rows report whole years and the UI says so rather
  than claiming a rolling 24-month window. Dropping `ISSUEDATE` also sidesteps a trap --
  electrical and mechanical carry future-dated typos (2044-03-24, 2029-06-19) that make a
  naive "most recent permit" read as 2044. The activity band is still two cards, not three.
- **Outside the city line, say so -- do not render a zero.** `briefing.coverage` is
  `city` | `municipal` | `region`; `CITY_ONLY_COVERAGES` (`saReportMeta.js`) is the single
  test for "outside the city". Lead service lines, the vacancy composite, HOLC and the MVA
  all stop at that line, and rendering them as "No service points" / "None nearby" told a
  county reader their block was clean when it was never surveyed. `buildRiskMeterRows` marks
  those four `cityOnly` outside the city and the page, the PDF and the PPTX each render one
  muted sentence in place of the meter. The city-only stage-2 queries are not even issued
  for such a point. County equivalents live in `saCountyBriefing.js` (council district, fire
  district, police department, ESN, unincorporated zoning, nearest county park, tax code,
  FEMA county flood delivery, national ACS + CDC tracts).
- **County collections name their covering column `geometry_bbox`,** not `bbox` -- all of
  them, not just the two city exceptions above. `detectBboxColumn` sniffs it, so callers that
  go through `queryParquetBBox` / `readParquetTable` never branch on it, but anything reading
  a county file directly must.
- **`census-acs-national` carries no overall median household income** -- the registered
  collection points at `tract-wellbeing`, which has only race-disaggregated medians. The
  overall figure is a second mirrored collection, **`census-tract-income`** (registered
  2026-12), read with a separate `queryParquetBBox` fetch keyed by the GEOID the
  `tract-wellbeing` containment query already resolved (`lookupNationalIncome` in
  `saCountyBriefing.js`) -- not a column add to the first query, because `tract-wellbeing`
  has no overall-income column to add. Unlike `cdc-places-national` below, `tract-income`
  publishes the real tract polygon (not a representative point), so the window around the
  address point only ever needs to land in one of the file's 5 row groups. ACS top-codes
  `median_hh_income` at exactly `250001.0` ("$250,000 or more") and suppresses it to `NULL`
  for too few sampled households; `medianIncomePlain` (`saPlainLanguage.js`) is the one place
  that renders both cases, rather than a raw number or "$0".
- **`cdc-places-national` is tabular with no geometry at all.** Its sibling
  `places_tract_points.parquet` has geometry and a `bbox`, but those geometries are tract
  representative POINTS with zero-extent boxes, not tract polygons -- so a tight window
  around an address misses them. The briefing resolves the GEOID by containment against
  `tract-wellbeing.pmtiles` first, then selects by exact GEOID from a deliberately wide
  window.
- **Nearest-polygon rows measure rings, not bounding boxes.** A park's bbox is much larger
  than the park, and the bbox-rectangle distance the point layers use is an under-estimate
  big enough to reorder candidates: at Soulard it named Ray Leisure Park at 400 m when the
  real nearest is Pontiac Square Park at 414 m. Park rows go through `queryPmtilesNear`,
  which walks the actual rings, and widen their search in two steps so the common close case
  does not pay for the rare far one.
- **`parks` names its park column `TEXT_`** (there is no `NAME`/`PARK_NAME`), and county
  `county-parks.PARK_NAME` contains a stray double space ("Grant's Trail  Park").
- **`property-sales` is tabular and joins on `AsrParcelId` = `parcels.ParcelId`,** both
  zero-padded 11-char VARCHARs -- no cast, and the `.0` trap in `NOTES-data-findings.md` is
  specific to `vacancy-composite.HANDLE`. Casting these through a numeric type *breaks* the
  join by stripping the padding. `SaleTypeDescr` must be filtered: `Multi Loc.`/`Multi-Valid`
  are bulk conveyances with medians in the millions and `Zero Value` is a literal $1, so an
  unfiltered median runs ~11% high. The file effectively ends 2025-12-31, so a literal "last
  24 months" window would name a period half of which holds no data.
- **`overture-places` renamed its category column to `basic_category`** (plus a `taxonomy`
  struct) in the 2026-11-18 release; the old nested `categories` struct is gone. Names are
  nested at `names.primary`, there is no flat `name`, and `operating_status` must be filtered
  or closed businesses are counted as open. It has no mirror-local `.pmtiles` (404) -- its
  tiles asset points at Overture's global S3 file, so the `<base>/<cat>/<coll>/<coll>.pmtiles`
  convention does not hold for this one collection.
- **Nearest elementary/middle/high is answered from `area-schools`, not `schools`.**
  `schools` (the city's own facility extract, still used for the gazetteer's inline answer
  and the real-estate template's "Nearby Schools" list) has no grade/level column at all
  (confirmed against the upstream ArcGIS service; the collection description's claim of
  "grades, and ages" is a catalog metadata defect). `area-schools` (registered 2026-12) is
  a separate, NCES-derived collection -- public 2024-25 Common Core of Data + private
  2023-24 PSS, 533 points covering both St. Louis city and St. Louis County -- that carries
  a real `grade_low`/`grade_high` span, which is what makes the civic row's three
  nearest-elementary/middle/high entries possible, for a county address as much as a city
  one. Band membership is grade-span overlap (elementary K-5, middle 6-8, high 9-12), not a
  match on the collection's own `level` column: 69% of its private rows are `level =
  'combined'` (parochial K-8s), so a query that only matched `level = 'elementary'` would
  miss most of them. `nearestSchoolsByBand`/`schoolBandsForRow` (`saDuckdb.js`) compute this
  from a single full-table fetch (533 rows, one row group); `buildSchoolRows`
  (`saReportMeta.js`) is the shared formatter the page's civic list and both export
  renderers all call, so the three rows cannot drift apart the way the single hand-written
  "Nearest school" row used to risk. No mirrored dataset names an alderperson --
  `wards.MEMBERS` is a redistricting "members per district" count, `1.0` on every row -- so
  the ward row links to `stlouis-mo.gov/government/wards/<NN>/index.cfm` instead, and the
  ward number **must** be zero-padded or wards 1-9 404. And there is no
  precinct-to-polling-place join anywhere in the mirror, so "your polling place" is not
  offered.
- **City-only vs county.** CSB 311 and SLMPD crime stop at the city line; `coverage` is
  `city` | `municipal` | `region`, and the briefing hides the activity band outside the city.
- **Known data traps** (see also `NOTES-data-findings.md` in the workspace root): Strategic
  Land Use categories live in `land-use.SLUP_LATES`, not `NAME`; `lead-service-lines` stores
  material/status as numeric ArcGIS domain codes, so read the decoded `*_desc` columns;
  `parcels.Zoning` concatenates letters for split-zoned parcels and carries an undocumented
  `EH` value on 45 records, labelled honestly as "Unknown (EH)"; `wards.pmtiles` upper-cases
  its property names (`pickField` is case-insensitive, so this is handled);
  `election-results-nov-2024` is tabular and joins to `election-precincts` via
  `precinctResultsKey()` ("W 14 P 2" → "Ward 14 Precinct 02").
- **Report templates** are `overview`, `real-estate`, `land-survey`, `environment` (renamed
  from the inherited `agriculture`) and `crime-safety`; `TEMPLATE_SOURCE_IDS` in
  `saReportEnrich.js` must only name ids that exist in the published index — the
  `saPerfFidelityFixes` spec asserts that against `scripts/index-fallback.json`.
- **Data wiring: base URLs.** There are two different base URLs in this app, and they are
  not interchangeable:
  - `config/home.config.js` `catalogBaseUrl` (the 314maps root,
    `https://data.source.coop/tge-labs/314maps`) is the **catalog/STAC base**. It is the only
    base ever passed as a prop/option, and it is only for browsing the catalog itself: the
    live `index.json`/`catalog.json` fetch (`SaHome.vue`, `Sidebar.vue`,
    `saCatalogIndex.js`), the data-access/code snippets (`SaCodeAccess.vue`), and footer/share
    links. The 314maps root hosts metadata projections only — no parquet or pmtiles bytes
    live there.
  - `saDuckdb.js` (`DEFAULT_BASE`), `saReportEnrich.js` (`DEFAULT_CATALOG_BASE`) and
    `saNeighborhood3d.js` (`NB_BASE`) each hardcode the City of St. Louis mirror base
    (`https://data.source.coop/tge-labs/st-louis-open-data-mirror`); `saDuckdb.js` additionally
    hardcodes `COUNTY_BASE` for the handful of county-only layers (e.g.
    `municipal-boundaries`). These are the only bases these three modules ever resolve
    parquet/pmtiles URLs against — `lookupLocation`, `enrichReportData`,
    `loadNeighborhood3d`/`fetchNeighborhoodLayers`/`prefetchNeighborhoodFooters`/
    `querySharedNeighborhoodParquet` take no `catalogBaseUrl` option and must not be given
    one. A live index.json entry's own `dataUrl`/`pmtilesUrl` (already an absolute mirror URL)
    is always preferred when the entry is present; the hardcoded mirror base is only the
    fallback for layers missing from `entries`.
  - Passing the catalog-root base into any of the three data-reading modules reintroduces a
    fixed bug: deep links 404ing on `.../314maps/.../crime.parquet` instead of
    `.../st-louis-open-data-mirror/.../crime.parquet`, which silently fell back to the "St.
    Louis preview" instead of the live 3D view. If a new call site needs one of these utils,
    it should pass `entries` (and, for the 3D view, `bytesByKey`) and nothing base-related.

### Geocoder engine (`saGazetteer.js`) — keep it portable

The matching engine is being upstreamed to **`@cngeo/geocoder-core`**, where the
deployment-specific values come from the gazetteer spec's own config instead of
from source. Two rules keep that port a mechanical lift, and both are load-bearing
for this repo too:

- **Config at the top, rules below.** Everything region-specific or tunable
  (`POSTAL_CODE_RE`, `DIRECTIONAL_PREFIXES`, `DIRECTIONAL_TOKENS`,
  `HONORIFIC_FOLDS`, `STREET_SUFFIX_TOKENS`, `MATCH_CONFIDENCE`, and the probe
  budgets `FALLBACK_ROW_GROUP_BUDGET` / `RANGE_PROBE_MAX_GROUPS` /
  `RANGE_PROBE_CHUNK` / `RANGE_LOW_SPAN` / `RANGE_SCAN_CAP`) is a frozen constant
  in the one configuration block at the top of the file. A new knob goes there,
  not inline in the orchestration. `STREET_SUFFIX_TOKENS` is *derived* from
  `USPS_ABBREV` rather than restated, so the two cannot drift.
- **Every matching rule is a small exported pure function** over explicit inputs
  (`parseRangeRow`, `rangeContains`, `rangeParityMatch`, `streetPartMatches`,
  `rangeProbePrefixes`, `findRangeProbeGroups`, `scanRangeRows`, `buildRangeHit`,
  `foldHonorific`, `directionalVariants`, `suffixRelaxedPrefix`,
  `extractPostalCode`). The async parts only sequence probes and I/O. Unit tests
  address the pure functions directly; the harness covers the sequencing.

Notes worth keeping:

- **Hits carry a `match` class and a `confidence`:** `exact`, `interpolated`,
  `directional`, `suggestion`. `isSuggestionHit` (`saGeocoder.js`) is the single
  place that decides which classes may open a briefing on the visitor's behalf —
  `exact` and `interpolated` resolve, `directional` and `suggestion` are offered
  as "Did you mean …?" in `SaSearchBox`. UI code asks that question; it must not
  restate the taxonomy.
- **Most city parcels are published as one range row per block**
  ("3801-3869 Park Ave"), not one row per house number, so a real address inside
  a block has no row of its own. The retry path interpolates it to the block
  centroid and labels it with the number that was typed, subtitled "within the
  3801-3869 block". It is `approximate: true` — never render it as a surveyed
  point.
- **City ranges are same-parity blocks, measured:** 16,454 of 16,476 published
  city range rows have a low and high of the same parity (odd side / even side).
  Parity is therefore signal but not a gate — a mixed-parity block carries no
  signal, and a parity-crossing number inside a range is returned at lower
  confidence rather than dropped. A few rows are published high-first, so bounds
  are normalized low ≤ high.
- **A retry is a bounded probe, never a scan.** The range path walks candidate
  lows downward from the queried number against row-group *statistics* (no I/O),
  then reads the nearest groups two at a time and stops at the first match.
  Numeric and byte order diverge across digit lengths ("123-145" sorts among the
  1230s), which is why it probes per candidate low instead of taking one
  lexicographic window. The whole chain may read at most
  `FALLBACK_ROW_GROUP_BUDGET` uncached row groups, and retries only ever run when
  the primary prefix search returned nothing.
- **"St" is both Saint and Street.** The honorific fold is position-aware (street
  name's leading word, with another word after it) and is applied only to the raw
  normalized query, never to the abbreviated variant where a spelled "Street" has
  already become "st".
- **Run `bun run harness:geocoder` for any change to the engine.** It replays
  1,600 queries against the live published index and gates
  a_exact_city = 100%, b_perturbed ≥ 99%, c_midrange_gap ≥ 85% and the blended
  rate ≥ 90%, exiting non-zero otherwise. Current: 100.0 / 99.8 / 99.3 / 100.0,
  e_colloquial 76.0 (ungated), blended 98.3%. It needs network and takes a few
  minutes; `--category c --verbose` is the fast loop. The remaining known misses
  are two short-number blocks ("2-44 N Spring Ave"), spelled ordinals ("826 S
  Tenth St"), and intersection queries ("Grand and Chippewa"), which the engine
  does not claim to answer.

### Decisions

- **`sa*` prefix stays.** All `Sa*.vue`, `sa*.js`, and `sa-*` CSS/SCSS identifiers keep their
  existing prefix unchanged across the 956maps → 314maps rebrand. Do not rename these files or
  symbols; `sa` predates both the Cameron County and St. Louis deployments and is not an
  abbreviation of either city/county name.
- The 3D neighborhood engine does its grid math in metric EPSG:26915 (`makeMetricToGrid`,
  `projMetric`). The old feet-based `x2279`/`y2279` aliases are gone from `saProjections.js`.
- **The St. Louis visual design pass is done.** The palette, the brand art and the hero
  diorama are St. Louis-specific, not placeholders. Two rules carry forward: a changed color
  pair in `variables.scss` must keep its inline WCAG ratio annotation and that ratio must be
  re-measured, and the diorama palettes in `saVoxelRenderer.js` (`MATERIALS`, `GROUND_COLORS`)
  are the single source for the `SaNeighborhood3d` legend, which imports them rather than
  restating hex values.
- **Briefing history model: opening pushes, tweaking replaces.** Every briefing URL write used
  to go through `router.replace`, so a visitor who searched an address had exactly one history
  entry — the page they arrived from — and Back left the site entirely (worse on mobile, where
  Back is the edge-swipe gesture). `locationNavMode` (`saShareUrl.js`) is now the single
  decision and `SaHome.syncRouteLocation` is its only caller: **push** when a location-less URL
  gains a place (a briefing opens) or when the place itself changes, **replace** when the same
  place is only being re-stated with different intra-briefing state (lens switch, list filters),
  and **replace** when the briefing is cleared. The consequence to preserve: Back from a
  briefing is always ONE press back to wherever the visitor came from, no matter how many
  lenses they switched. `locationIdentity` deliberately ignores `lens` for exactly that reason.
  `tests/unit/saBriefingHistory.spec.js` asserts each transition against the real
  `syncRouteLocation` method, so a future refactor that reaches for `replace` again fails there.
- **The "flat grey rectangle" on answer-map screenshots is a headless artifact — do not
  chase it.** Playwright screenshots of `/questions/<id>` show a flat unpainted rectangle over
  the MapLibre canvas on exactly the answers that have a legend. It is not a paint bug: the
  rectangle is always the same size as `.sa-q-legend` and always at the legend's position
  *mirrored across the stage's horizontal axis* (anchor the legend with `top` instead of
  `bottom` and the ghost moves to the bottom; remove the legend from the DOM and it vanishes).
  That Y-flip is the signature of headless Chromium's software compositor copying the overlay
  region out of the WebGL texture, not of anything in the page. The 2026-12 UX review counted
  it on "2 of 4" maps — the two whose answers publish a legend. A GPU-backed browser does not
  show it. `map.resize()` and the `ResizeObserver` added in the same pass are worth keeping for
  their own reason (a canvas sized against a stale stage box), but they do not and cannot fix
  this, because there is nothing to fix.

### Rules

- Never hardcode hex colors inside `.vue` components; reference `$sa-*` variables in `variables.scss`.
- Never fix catalog defects (missing styles, broken thumbnails, bad metadata) in the browser UI; fix them in `314maps-catalog` or the upstream city/county mirror catalogs.
- Never hardcode dataset counts or sizes in UI copy; read them dynamically from the catalog.
- Develop locally against a local catalog with:
  ```bash
  bunx serve /path/to/314maps-catalog/catalog --cors -l 8081
  SB_catalogUrl=http://localhost:8081/catalog.json SB_pathPrefix=/ bun run start
  ```
- Verify with `bun run lint`, `bun run test:unit`, and `bun run build`.
