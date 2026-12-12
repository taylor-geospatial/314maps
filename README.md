# 956maps — Cameron County Open Data Browser

Interactive map browser and cloud-native catalog interface for Cameron County and South Texas open data, built on Portolan Browser and STAC Browser.

- **Live site:** <https://956maps.com/>
- **Built by:** [Isaac Corley](https://isaac.earth)
- **LLM & AI guide:** <https://956maps.com/llms.txt> (full catalog: <https://956maps.com/llms-full.txt>)
- **STAC catalog root:** <https://data.source.coop/isaaccorley/956maps/catalog.json>
- **Catalog pipeline:** <https://github.com/isaaccorley/956maps-catalog>

Not an official Cameron County or municipal website. Official county and city portals include [Cameron County](https://www.cameroncountytx.gov/) and [City of Brownsville GIS](https://www.brownsvilletx.gov/196/GIS-Mapping).

## Quick Start

```bash
bun install --frozen-lockfile
# Serve a local catalog checkout with CORS enabled:
bunx serve ../956maps-catalog/catalog --cors -l 8081 &
# Start Vite against the local catalog at /:
SB_catalogUrl=http://localhost:8081/catalog.json SITE_BASE_PATH=/ bun run start
```

## Build (`SITE_BASE_PATH`)

```bash
# Custom apex domain (https://956maps.com/)
SITE_ORIGIN=https://956maps.com SITE_BASE_PATH=/ bun run build

# Project subpath preview (https://isaaccorley.github.io/956maps/)
SITE_ORIGIN=https://isaaccorley.github.io SITE_BASE_PATH=/956maps/ bun run build
```

## Checks & Tests

```bash
bun run lint
bun run test:unit
bun run build
```

## License

ISC (inherited from `portolan-browser` / `stac-browser`).
