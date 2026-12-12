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
| `src/components/SaRiskMeter.vue`, `SaCategoryBars.vue`, `SaCivicList.vue`, `SaZoningSummary.vue` | Briefing meters (Lead pipes / Vacancy & blight / Redlining legacy / Market strength, plus a conditional Flood row), activity bar charts (311 requests, crime incidents), civic row list, and the zoning summary card |
| `src/views/SaQuestionAnswer.vue` | Per-question static/agent answer page; must render question + agent prompt gracefully even with no answer JSON on disk |
| `src/data/saAgentQuestions.js`, `saAgentQuestionsAll.js`, `saAnswerTeasers.js` | Featured + full St. Louis cross-dataset question set and home-page answer teaser stubs |
| `public/answers/*.json` | Per-question generated answer payloads (optional; UI degrades gracefully when absent) |
| `src/utils/saHome.js`, `saProjections.js`, `saConstants.js`, `saGeocoder.js`, `saDuckdb.js`, `saPlainLanguage.js`, `saFeatureFormat.js`, `saStacClean.js`, `saVoxelRenderer.js`, `saNeighborhood3d.js`, `saShareUrl.js`, `saReportEnrich.js`, `saReportExport.js`, `saReportMeta.js`, `saReportPdf.js`, `saReportPptx.js`, `saQuestionMapStyle.js` | `index.json` hydration, Popular ranking, EPSG:26915/3857 projections, St. Louis city/region bounds checks, tiered geocoding, the live location-briefing layer registry, plain-language dictionaries (floodplain, vacancy, HOLC, A–L zoning, CSB/NIBRS labels), map attribute formatting, STAC sanitization, Canvas2D isometric voxel renderer, 3D neighborhood engine, share-URL state, and PDF/PPTX report export |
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
- **Layers with no St. Louis equivalent were dropped, not faked.** No fire stations, hospitals,
  soil survey, storm surge, transit stops, colonias or crash data are mirrored.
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
- **Permits have no geometry.** `occupancy-permits`, `electrical-permits`, `plumbing-permits`,
  `mechanical-permits` and `street-permits` all join by parcel handle / city block, so a
  radius permits chart is impossible. The activity band is two cards, not three.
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
