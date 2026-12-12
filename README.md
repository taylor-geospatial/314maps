# 314maps — St. Louis Open Data Browser

Interactive map browser and cloud-native catalog interface for City of St. Louis and St. Louis County open data, built on Portolan Browser and STAC Browser.

- **Live site:** <https://research.taylorgeospatial.org/314maps/>
- **Built by:** [Taylor Geospatial Engine](https://taylorgeospatial.org)
- **LLM & AI guide:** `/llms.txt` on the live site (full catalog: `/llms-full.txt`)
- **STAC catalog root:** <https://data.source.coop/tge-labs/314maps/catalog.json> (thin root catalog; links out to the city and county mirrors below)
- **Catalog pipeline:** [taylor-geospatial/314maps-catalog](https://github.com/taylor-geospatial/314maps-catalog)
- **Upstream data mirrors:** [City of St. Louis open data mirror](https://github.com/taylor-geospatial/portolan-catalog-stlouis), St. Louis County open data mirror
- **Sibling portal:** [St. Louis Data Browser](https://research.taylorgeospatial.org/stlouis-data-browser/)

Not an official City of St. Louis or St. Louis County website. Official local portals include the [City of St. Louis](https://www.stlouis-mo.gov/) and its [open data portal](https://www.stlouis-mo.gov/data/).

## Lineage

314maps is a St. Louis rebrand of [956maps](https://github.com/isaaccorley/956maps) (Cameron County, TX), itself a customization of [210maps](https://github.com/isaaccorley/210maps) (San Antonio & Bexar County, TX) — both built by [Isaac Corley](https://isaac.earth). All three are customizations of [portolan-browser](https://github.com/portolan-sdi/portolan-browser), itself based on [STAC Browser](https://github.com/radiantearth/stac-browser). See [AGENTS.md](./AGENTS.md) for what changed in this rebrand and where site-local customization lives.

## Quick Start

```bash
bun install --frozen-lockfile
# Serve a local catalog checkout with CORS enabled:
bunx serve ../314maps-catalog/catalog --cors -l 8081 &
# Start Vite against the local catalog at /:
SB_catalogUrl=http://localhost:8081/catalog.json SITE_BASE_PATH=/ bun run start
```

## Build (`SITE_BASE_PATH`)

```bash
# Production org Pages subpath (https://research.taylorgeospatial.org/314maps/)
SITE_ORIGIN=https://research.taylorgeospatial.org SITE_BASE_PATH=/314maps/ bun run build

# Project subpath preview (https://taylor-geospatial.github.io/314maps/)
SITE_ORIGIN=https://taylor-geospatial.github.io SITE_BASE_PATH=/314maps/ bun run build
```

## Checks & Tests

```bash
bun run lint
bun run test:unit
bun run build
```

## License

ISC (inherited from `portolan-browser` / `stac-browser`).
