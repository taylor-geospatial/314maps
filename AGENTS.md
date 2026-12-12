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
| `src/views/SaQuestionAnswer.vue` | Per-question static/agent answer page; must render question + agent prompt gracefully even with no answer JSON on disk |
| `src/data/saAgentQuestions.js`, `saAgentQuestionsAll.js`, `saAnswerTeasers.js` | Featured + full St. Louis cross-dataset question set and home-page answer teaser stubs |
| `public/answers/*.json` | Per-question generated answer payloads (optional; UI degrades gracefully when absent) |
| `src/utils/saHome.js`, `saProjections.js`, `saConstants.js`, `saGeocoder.js`, `saDuckdb.js`, `saFeatureFormat.js`, `saStacClean.js`, `saVoxelRenderer.js`, `saNeighborhood3d.js`, `saShareUrl.js`, `saReportEnrich.js`, `saReportExport.js`, `saReportMeta.js`, `saReportPdf.js`, `saReportPptx.js`, `saQuestionMapStyle.js` | `index.json` hydration, Popular ranking, EPSG:26915/3857 projections, St. Louis city/region bounds checks, tiered geocoding, lazy DuckDB-WASM lookups, map attribute formatting, STAC sanitization, Canvas2D isometric voxel renderer, 3D neighborhood engine, share-URL state, and PDF/PPTX report export |
| `tests/unit/sa*.spec.js` | Unit tests for hydration, search ranking, projections, geocoding helpers, location relevance, and report generation — assertions must match St. Louis strings/bounds, kept in the same commit as the code change they cover |
| `scripts/verify-314maps.mjs` | Playwright smoke check of a running build (branding, search, address briefing, map constraints, console errors) |
| `scripts/generate-seo.mjs` | Build-time generator emitting `llms.txt`, `llms-full.txt`, `robots.txt`, `sitemap.xml`, and static `schema.org/Dataset` + `Place` HTML pages under `dist/` |
| `scripts/stl_neighborhoods_summary.json`, `scripts/index-fallback.json` | Build-time data snapshots consumed by `generate-seo.mjs` when the live catalog or neighborhoods parquet is unreachable |
| `.github/workflows/deploy.yml` | GitHub Pages build & publish (`SB_pathPrefix="/314maps/"`, `SB_historyMode="hash"`, no `cname:` — the custom domain is the org Pages domain, not a repo-level CNAME) |

Small upstream integration edits exist only in `src/StacBrowser.vue` (mounts `SaHeader`, hides
`.page` on root), `src/views/Catalog.vue` (mounts `SaHome` on root; no map for datasets without
geometry), `src/components/MapView.vue` (centers and drops a pin when `.lat`/`.lon` query params are present), and `src/components/maps/MapMixin.js` (spreads `MAP_CONSTRAINTS`).

### Decisions

- **`sa*` prefix stays.** All `Sa*.vue`, `sa*.js`, and `sa-*` CSS/SCSS identifiers keep their
  existing prefix unchanged across the 956maps → 314maps rebrand. Do not rename these files or
  symbols; `sa` predates both the Cameron County and St. Louis deployments and is not an
  abbreviation of either city/county name.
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
