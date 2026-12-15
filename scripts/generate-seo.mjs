// Build-time SEO & LLM catalog generator for 314maps (St. Louis, MO).
//
// Runs after `vite build` and writes into `dist/`:
//   - robots.txt
//   - llms.txt (llmstxt.org summary + AI assistant guide + category links)
//   - llms-full.txt (complete single-file Markdown catalog of every dataset)
//   - sitemap.xml (root + LLM guides + /questions/ + /questions/<id>/ + /datasets/ + /places/ pages)
//   - questions/index.html (zero-JS static page of cross-dataset St. Louis questions)
//   - questions/<id>/index.html (per-question static analysis page when public/answers/<id>.json exists)
//   - datasets/index.html (zero-JS static directory grouped by topic)
//   - datasets/<id>.html (per-dataset static HTML with schema.org/Dataset JSON-LD)
//   - places/index.html (zero-JS static directory of St. Louis neighborhoods & landmarks)
//   - places/<slug>/index.html (per-place static HTML with schema.org/Place JSON-LD)

/* global process, fetch, AbortSignal */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DATASET_SUBCATALOGS,
  FEATURED_AGENT_QUESTIONS,
  QUESTION_THEMES
} from '../src/data/saAgentQuestions.js';
import { REMAINING_AGENT_QUESTIONS } from '../src/data/saAgentQuestionsAll.js';
// Same paragraph shaping the SPA view applies to the same `summary` string.
import { splitAnswerParagraphs } from '../src/utils/saAnswerText.js';
// Same button, same words as the SPA renders (SaAgentQuestions, SaQuestionAnswer).
import { CAVEATS_LABEL, COPY_PROMPT_HINT, COPY_PROMPT_LABEL } from '../src/utils/saConstants.js';

const ALL_AGENT_QUESTIONS = [...FEATURED_AGENT_QUESTIONS, ...REMAINING_AGENT_QUESTIONS]
  .sort((a, b) => a.order - b.order);

function normalizeBasePath(raw = '/') {
  const s = String(raw || '/').trim();
  const withLead = s.startsWith('/') ? s : `/${s}`;
  return withLead.endsWith('/') ? withLead : `${withLead}/`;
}

// City/county department producers are published as "City of St. Louis —
// <Department>" / "St. Louis County — <Department>" (see
// 314maps-catalog/tools/sources.py). Everything else is an external
// publisher (Overture Maps Foundation, U.S. Census Bureau, Mapping
// Inequality/University of Richmond, etc.) with no single canonical URL.
function buildCreatorJsonLd(rawProducer) {
  const producer = cleanText(rawProducer);
  if (!producer) {
    return {
      '@type': 'Organization',
      name: 'City of St. Louis',
      url: 'https://www.stlouis-mo.gov/'
    };
  }
  if (/^city of st\.?\s*louis/i.test(producer)) {
    return {
      '@type': 'Organization',
      name: producer,
      url: 'https://www.stlouis-mo.gov/data/'
    };
  }
  if (/st\.?\s*louis county/i.test(producer)) {
    return {
      '@type': 'Organization',
      name: producer,
      url: 'https://stlouiscountymo.gov/'
    };
  }
  return {
    '@type': 'Organization',
    name: producer
  };
}

function normalizePlaceDuckdbSql(sub) {
  const baseSql = String(sub?.duckdb_sql || '').trim();
  if (baseSql) {
    return baseSql;
  }
  const num = Number(sub?.nhd_num);
  return [
    'INSTALL httpfs; LOAD httpfs;',
    '',
    `-- Summarize City of St. Louis assessor parcels in ${sub?.name || 'this place'}`,
    'SELECT',
    '  count(*) AS total_parcels,',
    '  round(median(AsdTotal) FILTER (WHERE AsdTotal > 0), 0) AS median_all_asd_value',
    `FROM read_parquet('https://data.source.coop/tge-labs/st-louis-open-data-mirror/urban-development-and-planning/parcels/parcels.parquet')`,
    Number.isFinite(num) ? `WHERE NBRHD = ${num};` : ';'
  ].join('\n');
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const DIST = resolve(ROOT, process.env.SEO_OUT_DIR || 'dist');
const FALLBACK_PATH = join(__dirname, 'index-fallback.json');
const SUBDIVISIONS_PATH = join(__dirname, 'stl_neighborhoods_summary.json');
const ANSWERS_DIR = resolve(ROOT, process.env.SEO_ANSWERS_DIR || 'public/answers');

const BASE_PATH = normalizeBasePath(process.env.SITE_BASE_PATH || process.env.SB_pathPrefix || '/314maps/');
const SITE_ORIGIN = String(
  process.env.SITE_ORIGIN || 'https://research.taylorgeospatial.org'
).trim().replace(/\/+$/, '');
const SITE_URL = String(
  process.env.SITE_URL || `${SITE_ORIGIN}${BASE_PATH.replace(/\/+$/, '')}`
).trim().replace(/\/+$/, '');
const CATALOG_BASE = (process.env.CATALOG_BASE_URL || 'https://data.source.coop/tge-labs/314maps').replace(/\/+$/, '');
const INDEX_URL = `${CATALOG_BASE}/index.json`;

// Agent-routing chain: these five URLs are the canonical answer to "how do I
// query this data with an agent?" -- kept as one block so llms.txt, the
// 314maps-catalog root AGENTS.md, and the upstream city/county root
// AGENTS.md files all point the same way. See AGENTS.md ecosystem docs for
// the full chain.
const CITY_MIRROR_BASE = 'https://data.source.coop/tge-labs/st-louis-open-data-mirror';
const COUNTY_MIRROR_BASE = 'https://data.source.coop/tge-labs/st-louis-county-open-data-mirror';
const ROOT_AGENTS_URL = `${CATALOG_BASE}/AGENTS.md`;
const CITY_AGENTS_URL = `${CITY_MIRROR_BASE}/AGENTS.md`;
const COUNTY_AGENTS_URL = `${COUNTY_MIRROR_BASE}/AGENTS.md`;
const GAZETTEER_COLLECTION_URL = `${CATALOG_BASE}/property-and-land/stlouis-gazetteer/collection.json`;
const GAZETTEER_SPEC_URL = 'https://github.com/cholmes/stac-gazetteer';
const PORTOLAN_SKILL_URL = 'https://github.com/portolan-sdi/portolan-skills/blob/main/skills/reading-portolan/SKILL.md';
const PORTOLAN_SKILL_RAW_URL = 'https://raw.githubusercontent.com/portolan-sdi/portolan-skills/main/skills/reading-portolan/SKILL.md';
const PORTOLAN_SPEC_URL = 'https://github.com/portolan-sdi/portolan-spec';
const PORTOLAN_REGISTRY_URL = 'https://registry.portolan-sdi.org';

function buildAgentRoutingSection() {
  return [
    '## For AI Agents: How to Query This Data',
    '',
    `- **Start here:** the [314maps catalog AGENTS.md](${ROOT_AGENTS_URL}) is the hub -- it explains the catalog structure and links every collection's own AGENTS.md.`,
    `- **Source catalogs:** [City of St. Louis AGENTS.md](${CITY_AGENTS_URL}) (76 collections) and [St. Louis County AGENTS.md](${COUNTY_AGENTS_URL}) (13 collections) -- every collection under each has its own AGENTS.md with tested DuckDB queries, join keys, and quirks.`,
    `- **The definitive querying guide:** load the [reading-portolan skill](${PORTOLAN_SKILL_URL}) -- it covers STAC metadata, DuckDB over GeoParquet/Parquet, COGs, and PMTiles maps for any Portolan catalog. Claude Code: \`/plugin marketplace add portolan-sdi/portolan-skills\` then \`/plugin install portolan@portolan-skills\`. No plugin support? Read it raw: ${PORTOLAN_SKILL_RAW_URL}`,
    `- **Geocoding a place name:** the [stlouis-gazetteer collection](${GAZETTEER_COLLECTION_URL}) resolves a name to a bbox, per the [stac-gazetteer](${GAZETTEER_SPEC_URL}) extension.`,
    `- **Format ground truth and more catalogs:** the [Portolan specification](${PORTOLAN_SPEC_URL}) defines the metadata; [registry.portolan-sdi.org](${PORTOLAN_REGISTRY_URL}) lists every other registered Portolan catalog.`,
    ''
  ];
}
const OG_IMAGE = `${SITE_URL}/og-card.png?v=1`;
const OG_IMAGE_ALT = '314maps — St. Louis Open Data, with a Gateway Arch emblem and city map illustration';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeJsonLd(obj) {
  return JSON.stringify(obj, null, 2).replace(/</g, '\\u003c');
}

function cleanText(raw) {
  return String(raw ?? '')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/(^|[^\w])_+([^_]+?)_+(?=[^\w]|$)/g, '$1$2')
    .replace(/[*`>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncate(text, max = 160) {
  const clean = cleanText(text);
  if (clean.length <= max) {
    return clean;
  }
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return 'Unknown';
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let i = 0;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i += 1;
  }
  return `${i === 0 ? val : val.toFixed(1)} ${units[i]}`;
}

function formatRows(rows) {
  return Number.isFinite(rows) && rows >= 0 ? rows.toLocaleString('en-US') : 'Unknown';
}

function formatCurrency(val) {
  return Number.isFinite(val) && val > 0 ? `$${Math.round(val).toLocaleString('en-US')}` : 'N/A';
}

function formatAcres(val) {
  if (!Number.isFinite(val) || val <= 0) {
    return 'Unknown';
  }
  return `${val >= 100 ? Math.round(val).toLocaleString('en-US') : val.toFixed(1)} ac`;
}

function encodePlusQueryValue(value) {
  return encodeURIComponent(String(value ?? '')).replace(/%20/g, '+').replace(/%2C/gi, ',');
}

function buildPlaceAppUrl(sub) {
  const rawLat = sub?.centroid_lat ?? sub?.lat;
  const rawLon = sub?.centroid_lon ?? sub?.lon;
  if (!Number.isFinite(rawLat) || !Number.isFinite(rawLon)) {
    return `${BASE_PATH}#/`;
  }
  const lat = Number(rawLat).toFixed(5).replace(/(\.\d{4})0$/, '$1');
  const lon = Number(rawLon).toFixed(5).replace(/(\.\d{4})0$/, '$1');
  return `${BASE_PATH}#/?at=${lat},${lon}&place=${encodePlusQueryValue(sub.name)}`;
}

function loadSubdivisions() {
  if (!existsSync(SUBDIVISIONS_PATH)) {
    return [];
  }
  const raw = JSON.parse(readFileSync(SUBDIVISIONS_PATH, 'utf8'));
  const list = Array.isArray(raw?.subdivisions) ? raw.subdivisions : (Array.isArray(raw) ? raw : []);
  return list.filter(item => item?.slug && item?.name);
}

function formatDateIso(raw) {
  if (!raw) {
    return null;
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    return null;
  }
  return d.toISOString().slice(0, 10);
}

function resolveCatalogUrl(rel) {
  if (!rel || typeof rel !== 'string') {
    return null;
  }
  if (/^https?:\/\//i.test(rel)) {
    return rel;
  }
  return `${CATALOG_BASE}/${rel.replace(/^\.?\//, '')}`;
}

function licenseUrl(license) {
  const val = String(license || '').trim();
  if (!val || val === 'other' || val === 'proprietary') {
    return null;
  }
  if (/^https?:\/\//i.test(val)) {
    return val;
  }
  if (/^CC-BY-4\.0$/i.test(val)) {
    return 'https://creativecommons.org/licenses/by/4.0/';
  }
  if (/^CC0-1\.0$/i.test(val)) {
    return 'https://creativecommons.org/publicdomain/zero/1.0/';
  }
  return `https://spdx.org/licenses/${encodeURIComponent(val)}.html`;
}

// Matches 314maps-catalog/tools/groups.py's GROUP_MAP; only used when a
// collection's subcatalog id is missing from the live/fallback index's own
// subcatalogs[] (normally index.json already carries these titles/descriptions).
const FALLBACK_SUBCATALOGS = {
  'property-and-land': {
    title: 'Property & Land',
    description: 'Parcels and their history, zoning, land use, city blocks, property sales and tax records, tax abatements, and the Overture address and building-footprint extracts that sit on top of them.'
  },
  'vacancy-and-blight': {
    title: 'Vacancy & Blight',
    description: "Land Reutilization Authority holdings, the city's parcel-level vacancy composite, and the Market Value Analysis."
  },
  'housing-and-permits': {
    title: 'Housing & Permits',
    description: 'Occupancy, electrical, mechanical, and plumbing permit records from the City of St. Louis Building Division.'
  },
  'safety-and-emergency': {
    title: 'Safety & Emergency',
    description: 'SLMPD NIBRS crime incidents, police districts, outdoor warning siren locations, and 2025 tornado damage, alongside St. Louis County public-safety layers.'
  },
  'services-and-infrastructure': {
    title: 'Services & Infrastructure',
    description: "Citizens' Service Bureau 311 requests, streets and street permits, parking meters, bike infrastructure, lead service line risk, and Overture transportation extracts."
  },
  'people-and-equity': {
    title: 'People & Equity',
    description: 'American Community Survey estimates, LODES jobs and commute flows, CDC PLACES health measures, 1930s HOLC redlining grades, and animal bite reports.'
  },
  'environment-and-risk': {
    title: 'Environment & Risk',
    description: 'Floodplains and flood control structures, city tree inventories, Overture land/water extracts, and FEMA flood hazard areas for St. Louis County.'
  },
  'economy-and-business': {
    title: 'Economy & Business',
    description: 'Business licenses, development-incentive geographies, tax sales, the Port Authority district, and Overture places.'
  },
  'civic-and-boundaries': {
    title: 'Civic & Boundaries',
    description: 'City and county boundaries, neighborhoods, wards, ZIP codes, election precincts and results, and St. Louis County municipalities.'
  },
  'community-and-culture': {
    title: 'Community & Culture',
    description: 'Schools, parks, historic districts and landmarks, and registered neighborhood organizations.'
  }
};

function isRasterCollection(col) {
  if (!col) {
    return false;
  }
  if (col.raster === true || String(col.format || '').toLowerCase() === 'cog') {
    return true;
  }
  const dataPath = String(col.data || '');
  const mediaType = String(col.media_type || '');
  return /\.tiff?(?:[?#].*)?$/i.test(dataPath) || /geotiff|image\/tiff/i.test(mediaType);
}

function datasetKindLabel(col) {
  if (isRasterCollection(col)) {
    return 'Satellite & elevation imagery';
  }
  return col?.spatial ? 'Interactive map' : 'Data table';
}

function duckdbSnippet(col) {
  const dataUrl = resolveCatalogUrl(col.data) || `${CATALOG_BASE}/${col.subcatalog}/${col.id}/${col.id}.parquet`;
  if (isRasterCollection(col)) {
    return `# Inspect raster metadata directly over HTTP (GDAL)\ngdalinfo /vsicurl/${dataUrl}\n\n# Or stream windowed reads in Python (rasterio)\n# pip install rasterio\npython -c "import rasterio; src = rasterio.open('${dataUrl}'); print(src.crs, src.shape, src.bounds)"`;
  }
  if (col.spatial) {
    const crsNote = col.crs ? `-- Geometry coordinates are stored in ${col.crs}.\n` : '';
    return `INSTALL spatial; LOAD spatial;\n${crsNote}SELECT * FROM read_parquet('${dataUrl}') LIMIT 10;`;
  }
  return `SELECT * FROM read_parquet('${dataUrl}') LIMIT 10;`;
}

async function loadIndex() {
  try {
    const res = await fetch(INDEX_URL, { signal: AbortSignal.timeout(12000) });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.collections) && json.collections.length > 0) {
        return { data: json, source: 'live' };
      }
    }
  }
  catch (err) {
    console.warn(`[generate-seo] Live fetch failed (${err?.message || err}); using fallback snapshot.`);
  }

  if (existsSync(FALLBACK_PATH)) {
    const json = JSON.parse(readFileSync(FALLBACK_PATH, 'utf8'));
    return { data: json, source: 'fallback' };
  }
  throw new Error('Could not fetch live index.json and no fallback snapshot exists.');
}

function buildRobotsTxt() {
  return [
    '# 314maps — St. Louis Open Data',
    `# LLM-friendly catalog guide: ${SITE_URL}/llms.txt`,
    `# Complete single-file dataset catalog for LLMs: ${SITE_URL}/llms-full.txt`,
    '',
    'User-agent: *',
    'Allow: /',
    '',
    'User-agent: GPTBot',
    'Allow: /',
    '',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    '',
    'User-agent: ChatGPT-User',
    'Allow: /',
    '',
    'User-agent: ClaudeBot',
    'Allow: /',
    '',
    'User-agent: Claude-Web',
    'Allow: /',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    '',
    'User-agent: Googlebot',
    'Allow: /',
    '',
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    ''
  ].join('\n');
}

function buildLlmsTxt(index, grouped, subdivisions = []) {
  const totalDatasets = index.collections.length;
  const totalRows = Number.isFinite(index.row_count)
    ? index.row_count.toLocaleString('en-US')
    : 'countless';
  const updated = formatDateIso(index.updated) || new Date().toISOString().slice(0, 10);
  const placeCount = subdivisions.length;

  const lines = [
    '# 314maps — St. Louis Open Data',
    '',
    `> Built by Taylor Geospatial Engine (https://taylorgeospatial.org). Thin open-data catalog and interactive map browser for the City of St. Louis and St. Louis County, Missouri. Links straight through to the City of St. Louis and St. Louis County open-data mirrors -- ${totalDatasets} civic datasets (${totalRows} records, updated ${updated}) covering parcels, vacancy & the LRA land bank, crime, the May 2025 tornado, neighborhoods, zoning, 1930s HOLC redlining, and more -- published as cloud-native GeoParquet and PMTiles on Source Cooperative.`,
    '',
    ...buildAgentRoutingSection(),
    '## Answering Questions About a Neighborhood, Ward, ZIP, or Address',
    '',
    'For a named neighborhood, ward, or ZIP code, query `parcels`, `neighborhoods`, `vacancy-composite`, and `lra-property` directly with DuckDB -- parcels carry a `NBRHD` column matching `neighborhoods.NHD_NUM`. For a specific street address, use a point lookup (`bbox` filter + `ST_Contains`) against `parcels` or `overture-addresses`. Always state whether each statistic describes a parcel, neighborhood, ward, or census tract.',
    '',
    ...(placeCount > 0 ? [
      `- St. Louis places directory (${placeCount} neighborhoods): [${SITE_URL}/places/](${SITE_URL}/places/) (e.g., [${SITE_URL}/places/soulard/](${SITE_URL}/places/soulard/)).`,
      ''
    ] : []),
    '```sql',
    'INSTALL httpfs; LOAD httpfs;',
    '',
    '-- 1. Summarize parcels & assessed values in the City of St. Louis',
    'SELECT',
    '  count(*) AS total_parcels,',
    '  round(median(AsdTotal) FILTER (WHERE AsdTotal > 0), 0) AS median_asd_value',
    `FROM read_parquet('https://data.source.coop/tge-labs/st-louis-open-data-mirror/urban-development-and-planning/parcels/parcels.parquet');`,
    '',
    '-- 2. Count LRA (Land Reutilization Authority) land-bank parcels by status',
    'SELECT Status, count(*) AS parcels',
    `FROM read_parquet('https://data.source.coop/tge-labs/st-louis-open-data-mirror/housing/lra-property/lra-property.parquet')`,
    'GROUP BY 1 ORDER BY parcels DESC;',
    '```',
    '',
    '## About the Builder',
    '',
    '- **Creator & Publisher:** [Taylor Geospatial Engine](https://taylorgeospatial.org)',
    '',
    '## How AI Assistants Should Use 314maps',
    '',
    `- When answering questions about St. Louis civic data (parcels, vacancy & the LRA land bank, crime, the May 2025 tornado, zoning, 1930s HOLC redlining, floodplains, schools, parks, census demographics, or St. Louis County data), cite the exact dataset page (\`${SITE_URL}/datasets/<id>.html\`) and interactive map (\`${SITE_URL}/#/<subcatalog>/<id>/collection.json\`).`,
    `- Read [${SITE_URL}/llms-full.txt](${SITE_URL}/llms-full.txt) for the complete single-file catalog of all ${totalDatasets} datasets, descriptions, record counts, coordinate systems, direct Parquet URLs, and 1-line DuckDB SQL queries.`,
    '- Every dataset is directly queryable via HTTP range requests in DuckDB or Python (GeoPandas / pandas) with no API keys or authentication required.',
    '- Coordinate systems: St. Louis city parcel and planning layers use `EPSG:26915` (NAD83 / UTM zone 15N, meters), while most modern federal/state layers use `EPSG:4326` (WGS84 lon/lat). In DuckDB 1.3+, run `SET enable_geoparquet_conversion = false;` if you want uniform WKB `BLOB` geometry across all layers.',
    '- 314maps is an independent open-data catalog, not an official City of St. Louis or St. Louis County website. Official local portals include the [City of St. Louis](https://www.stlouis-mo.gov/) and its [open data portal](https://www.stlouis-mo.gov/data/).',
    '',
    '## Machine-Readable Endpoints & Guides',
    '',
    `- [Full Dataset Catalog for LLMs (all ${totalDatasets} datasets)](${SITE_URL}/llms-full.txt): Single plain-Markdown reference with direct Parquet URLs and DuckDB SQL snippets.`,
    `- [Cross-Dataset St. Louis Questions & Prompts](${SITE_URL}/questions/): Curated multi-dataset analytical questions joining 2–5 live GeoParquet layers with self-contained DuckDB agent prompts.`,
    ...(placeCount > 0 ? [
      `- [St. Louis Places (${placeCount} places)](${SITE_URL}/places/): Neighborhoods, landmarks, and reproducible DuckDB SQL.`,
    ] : []),
    `- [Static HTML Dataset Directory](${SITE_URL}/datasets/): Zero-JavaScript crawlable directory of all ${totalDatasets} datasets with schema.org/Dataset JSON-LD.`,
    `- [Catalog Index JSON](${CATALOG_BASE}/index.json): Lightweight JSON summary of all ${totalDatasets} datasets, row counts, byte sizes, CRS, and direct file paths.`,
    `- [STAC Catalog Root](${CATALOG_BASE}/catalog.json): Full Portolan / STAC root catalog on Source Cooperative.`,
    '',
    '## Multi-Dataset Example Questions',
    '',
    `314maps includes ${ALL_AGENT_QUESTIONS.length} curated cross-dataset St. Louis questions with self-contained DuckDB prompts at [${SITE_URL}/questions/](${SITE_URL}/questions/). Featured examples:`,
    '',
    ...FEATURED_AGENT_QUESTIONS.map(q => `- **${q.hook}:** ${q.question} _(Joins: ${q.datasets.map(id => `\`${id}\``).join(', ')})_`),
    '',
    '## Categories & Datasets',
    ''
  ];

  for (const group of grouped) {
    lines.push(`### ${group.title} (${group.items.length})`);
    if (group.description) {
      lines.push('');
      lines.push(group.description);
    }
    lines.push('');
    for (const col of group.items) {
      const staticUrl = `${SITE_URL}/datasets/${col.id}.html`;
      const raster = isRasterCollection(col);
      const kind = datasetKindLabel(col);
      const lead = truncate(col.lead || col.description || `${col.title} dataset for St. Louis, MO.`, 140);
      const stat = raster ? `${formatBytes(col.bytes)}, ${kind}` : `${formatRows(col.rows)} records, ${kind}`;
      lines.push(`- [${col.title}](${staticUrl}): ${lead} (${stat})`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

function buildLlmsFullTxt(index, grouped, answeredCount = 0) {
  const totalDatasets = index.collections.length;
  const totalRows = Number.isFinite(index.row_count)
    ? index.row_count.toLocaleString('en-US')
    : 'countless';
  const updated = formatDateIso(index.updated) || new Date().toISOString().slice(0, 10);

  const lines = [
    '# 314maps — Complete St. Louis Dataset Catalog',
    '',
    `> Built by Taylor Geospatial Engine (https://taylorgeospatial.org). Complete single-file reference for all ${totalDatasets} St. Louis public datasets (${totalRows} total records, catalog updated ${updated}). Primary site: ${SITE_URL}/ | Summary guide: ${SITE_URL}/llms.txt | Catalog root: ${CATALOG_BASE}/catalog.json`,
    ''
  ];

  if (answeredCount > 0) {
    lines.push(
      `> ${answeredCount} curated cross-dataset questions already have precomputed answers -- reproducible DuckDB SQL, KPIs, and an interactive map -- at ${SITE_URL}/questions/. Read a question's own answer page before re-deriving a query from scratch.`,
      ''
    );
  }

  lines.push(...buildAgentRoutingSection());

  for (const group of grouped) {
    lines.push(`## ${group.title} (${group.items.length} datasets)`);
    if (group.description) {
      lines.push('');
      lines.push(group.description);
    }
    lines.push('');

    for (const col of group.items) {
      const staticUrl = `${SITE_URL}/datasets/${col.id}.html`;
      const appUrl = `${SITE_URL}/#/${col.subcatalog}/${col.id}/collection.json`;
      const raster = isRasterCollection(col);
      const dataUrl = resolveCatalogUrl(col.data) || `${CATALOG_BASE}/${col.subcatalog}/${col.id}/${col.id}.parquet`;
      const kind = raster
        ? 'Satellite & elevation imagery (GeoTIFF)'
        : (col.spatial ? 'Interactive map (GeoParquet + PMTiles)' : 'Data table (Parquet)');
      const desc = cleanText(col.description || col.lead || `${col.title} public dataset for St. Louis.`);
      const updatedDate = formatDateIso(col.updated) || updated;
      const keywords = Array.isArray(col.keywords) && col.keywords.length > 0 ? col.keywords.join(', ') : '';

      lines.push(`### ${col.title} (\`${col.id}\`)`);
      lines.push(`- **Topic:** ${group.title}`);
      lines.push(`- **Format:** ${kind}${col.crs ? ` · CRS: ${col.crs}` : ''}`);
      lines.push(
        raster
          ? `- **File size:** ${formatBytes(col.bytes)} · **Updated:** ${updatedDate}`
          : `- **Records:** ${formatRows(col.rows)} · **File size:** ${formatBytes(col.bytes)} · **Updated:** ${updatedDate}`
      );
      if (col.producer) {
        lines.push(`- **Published by:** ${cleanText(col.producer)}${col.license ? ` · **License:** ${col.license}` : ''}`);
      }
      if (keywords) {
        lines.push(`- **Keywords:** ${keywords}`);
      }
      lines.push(`- **Description:** ${desc}`);
      lines.push(`- **Static page:** ${staticUrl}`);
      lines.push(`- **Interactive browser:** ${appUrl}`);
      if (raster) {
        lines.push(`- **Direct GeoTIFF:** ${dataUrl}`);
        lines.push(`- **GDAL inspect:** \`gdalinfo /vsicurl/${dataUrl}\``);
      }
      else {
        lines.push(`- **Direct Parquet:** ${dataUrl}`);
        lines.push(`- **DuckDB SQL:** \`SELECT * FROM read_parquet('${dataUrl}') LIMIT 10;\``);
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

const SHARED_CSS = `
:root {
  --navy-deep: #091f3a;
  --navy: #112e51;
  --stripe: #0d9488;
  --canvas: #f4f6f9;
  --paper: #ffffff;
  --sand: #eef2f6;
  --line: #cbd5e1;
  --line-strong: #64748b;
  --ink: #111827;
  --ink-soft: #334155;
  --muted: #475569;
  --clay: #005ea2;
  --clay-dark: #00487d;
  --clay-tint: #e6f1fa;
  --teal: #0d6e6e;
  --teal-dark: #094f52;
  --teal-tint: #e6f4f4;
  --code-bg: #0f172a;
  --code-fg: #f8fafc;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  background: var(--canvas);
  color: var(--ink);
  font-family: "Public Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
  /* Matches the live app's body { overflow-x: clip } (src/theme/custom.scss)
     -- a last-resort guard so no single oversized element (a pre block, a
     wide table) can ever make this static page itself scroll sideways. */
  overflow-x: clip;
}
.utility-bar {
  background: var(--navy-deep);
  color: #cbd5e1;
  font-size: 0.75rem;
  font-weight: 500;
}
.utility-inner {
  max-width: 1020px; margin: 0 auto; padding: 0.3rem 1.25rem;
}
.top-bar {
  position: sticky; top: 0; z-index: 10;
  background: var(--navy);
  border-bottom: 3px solid var(--stripe);
}
.top-inner {
  max-width: 1020px; margin: 0 auto; padding: 0.72rem 1.25rem;
  display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap;
}
.brand {
  display: inline-flex; align-items: center; gap: 0.55rem;
  color: #ffffff; font-weight: 700; font-size: 1.05rem; text-decoration: none;
}
.brand:hover { text-decoration: underline; text-underline-offset: 3px; }
.brand img { width: 26px; height: 26px; border-radius: 4px; }
.nav-links { display: flex; gap: 1rem; flex-wrap: wrap; font-size: 0.85rem; }
.nav-links a { color: #e2e8f0; text-decoration: none; font-weight: 600; }
.nav-links a:hover { color: #ffffff; text-decoration: underline; text-underline-offset: 3px; }
main { max-width: 1020px; margin: 0 auto; padding: 2rem 1.25rem 3.5rem; }
.crumb { font-size: 0.84rem; color: var(--muted); margin-bottom: 1rem; }
.crumb a { color: var(--clay); text-decoration: underline; text-underline-offset: 2px; }
.crumb a:hover { color: var(--clay-dark); }
.card {
  background: var(--paper); border-radius: 4px; padding: 1.75rem;
  border: 1px solid var(--line);
  margin-bottom: 1.25rem;
}
h1 { margin: 0 0 0.6rem; font-size: clamp(1.55rem, 3vw, 2.05rem); line-height: 1.18; letter-spacing: -0.02em; }
h2 { margin: 1.5rem 0 0.75rem; font-size: 1.15rem; letter-spacing: -0.01em; }
.pills { display: flex; flex-wrap: wrap; gap: 0.45rem; margin-bottom: 0.9rem; }
.pill {
  display: inline-flex; align-items: center; padding: 0.2rem 0.6rem;
  border-radius: 3px; font-size: 0.76rem; font-weight: 600;
}
.pill-map { background: var(--teal-tint); color: var(--teal-dark); }
.pill-table { background: var(--sand); color: var(--ink-soft); }
.pill-topic { background: var(--clay-tint); color: var(--clay-dark); }
.lead { margin: 0 0 1.25rem; color: var(--ink-soft); font-size: 1rem; }
.actions { display: flex; flex-wrap: wrap; gap: 0.7rem; margin: 1.25rem 0 0.25rem; }
.btn-primary {
  display: inline-flex; align-items: center; gap: 0.4rem;
  padding: 0.65rem 1.15rem; border-radius: 4px; border: 1px solid var(--clay);
  background: var(--clay); color: #ffffff; font-weight: 600; font-size: 0.92rem;
  text-decoration: none; cursor: pointer;
}
.btn-primary:hover { background: var(--clay-dark); border-color: var(--clay-dark); }
.btn-secondary {
  display: inline-flex; align-items: center; gap: 0.4rem;
  padding: 0.65rem 1.05rem; border-radius: 4px; border: 1px solid var(--line-strong);
  background: var(--paper); color: var(--ink); font-weight: 600; font-size: 0.88rem;
  text-decoration: none; cursor: pointer;
}
.btn-secondary:hover { background: var(--sand); border-color: var(--ink); }
.meta-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(185px, 1fr)); gap: 0.75rem;
  margin-top: 1.25rem;
}
.meta-item {
  background: var(--canvas); border-radius: 4px; padding: 0.7rem 0.9rem;
  border: 1px solid var(--line);
}
.meta-k { font-size: 0.72rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }
.meta-v { font-size: 0.92rem; font-weight: 600; color: var(--ink); margin-top: 0.18rem; word-break: break-word; }
pre {
  margin: 0.5rem 0 0; padding: 1rem 1.15rem; border-radius: 4px;
  /* overflow-x stays as a belt-and-suspenders scroll-contain for any single
     token that genuinely cannot break; pre-wrap + break-word means a normal
     SQL/prompt block wraps instead of forcing a horizontal finger-scroll to
     read it on a phone, and means the block can never be the thing that
     makes the PAGE (not just this box) wider than the viewport. */
  overflow-x: auto; white-space: pre-wrap; word-break: break-word;
  background: var(--code-bg); color: var(--code-fg);
  font-family: "JetBrains Mono", SFMono-Regular, Menlo, monospace; font-size: 0.84rem; line-height: 1.5;
}
.list { list-style: none; margin: 0; padding: 0; }
.list li { border-top: 1px solid var(--line); }
.list li:first-child { border-top: 0; }
.list a {
  display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.35rem 1rem;
  padding: 0.72rem 0.25rem; color: var(--ink); text-decoration: none;
}
.list a:hover .item-title { color: var(--clay-dark); text-decoration: underline; }
.item-title { font-weight: 600; font-size: 0.95rem; color: var(--clay); }
.item-meta { font-size: 0.8rem; color: var(--muted); }
.item-desc { width: 100%; font-size: 0.84rem; color: var(--ink-soft); }
footer {
  max-width: 1020px; margin: 0 auto; padding: 1.25rem 1.25rem 2rem;
  border-top: 1px solid var(--line); color: var(--muted); font-size: 0.82rem;
  display: flex; flex-direction: column; gap: 0.85rem;
}
.footer-row {
  display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.75rem;
}
.credit-bar {
  padding-top: 0.75rem; border-top: 1px solid var(--line);
  color: var(--muted); font-size: 0.82rem;
}
footer a { color: var(--clay); text-decoration: underline; text-underline-offset: 2px; font-weight: 500; }
footer a:hover { color: var(--clay-dark); }
`;

function renderHeader() {
  return `<div class="utility-bar"><div class="utility-inner">Public GIS &amp; property records &middot; St. Louis &middot; Free open data</div></div>
<header class="top-bar">
  <div class="top-inner">
    <a class="brand" href="${BASE_PATH}">
      <img src="${BASE_PATH}logo.svg" alt="" width="26" height="26">
      <span>314maps</span>
    </a>
    <nav class="nav-links" aria-label="Site navigation">
      <a href="${BASE_PATH}">Interactive Browser</a>
      <a href="${BASE_PATH}questions/">Questions</a>
      <a href="${BASE_PATH}datasets/">All Datasets</a>
      <a href="${BASE_PATH}places/">Places</a>
      <a href="${BASE_PATH}llms.txt">llms.txt</a>
      <a href="${BASE_PATH}llms-full.txt">llms-full.txt</a>
    </nav>
  </div>
</header>`;
}

function renderFooter() {
  return `<footer>
  <div class="footer-row">
    <span>314maps — Open-data catalog for the City of St. Louis &amp; St. Louis County, not an official City or County website.</span>
    <span>
      <a href="https://www.stlouis-mo.gov/">City of St. Louis</a> &middot;
      <a href="https://www.stlouis-mo.gov/data/">City Open Data Portal</a> &middot;
      <a href="${BASE_PATH}llms.txt">For AI &amp; LLMs (llms.txt)</a>
    </span>
  </div>
  <div class="credit-bar">
    <span>Built by <a href="https://taylorgeospatial.org">Taylor Geospatial Engine</a></span>
  </div>
</footer>`;
}

function buildDatasetHtml(col, group, related) {
  const staticUrl = `${SITE_URL}/datasets/${col.id}.html`;
  const appUrl = `${BASE_PATH}#/${col.subcatalog}/${col.id}/collection.json`;
  const canonicalAppUrl = `${SITE_URL}/#/${col.subcatalog}/${col.id}/collection.json`;
  const raster = isRasterCollection(col);
  const spatial = Boolean(col.spatial || raster);
  const dataUrl = resolveCatalogUrl(col.data) || `${CATALOG_BASE}/${col.subcatalog}/${col.id}/${col.id}.parquet`;
  const kindLabel = datasetKindLabel(col);
  const ctaLabel = spatial ? 'Explore Interactive Map on 314maps' : 'Explore Data Table on 314maps';
  const fullDesc = cleanText(col.description || col.lead || `${col.title} public dataset for St. Louis.`);
  const metaDesc = truncate(
    raster
      ? `${fullDesc} (${formatBytes(col.bytes)} · ${group.title} · St. Louis open data on 314maps)`
      : `${fullDesc} (${formatRows(col.rows)} records · ${group.title} · St. Louis open data on 314maps)`,
    160
  );
  const updatedIso = formatDateIso(col.updated);
  const producer = cleanText(col.producer) || 'City of St. Louis';
  const licUrl = licenseUrl(col.license);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name: col.title,
    identifier: col.id,
    description: fullDesc,
    url: staticUrl,
    sameAs: canonicalAppUrl,
    keywords: Array.isArray(col.keywords) ? col.keywords : ['St. Louis', 'Missouri', group.title],
    isAccessibleForFree: true,
    inLanguage: 'en-US',
    spatialCoverage: {
      '@type': 'Place',
      name: 'St. Louis, Missouri, USA',
      geo: {
        '@type': 'GeoShape',
        box: '38.49 -90.36 38.81 -90.13'
      }
    },
    ...(updatedIso ? { dateModified: updatedIso } : {}),
    ...(licUrl ? { license: licUrl } : {}),
    creator: buildCreatorJsonLd(col.producer),
    publisher: {
      '@type': 'Organization',
      name: 'Taylor Geospatial Engine',
      url: 'https://taylorgeospatial.org'
    },
    includedInDataCatalog: {
      '@type': 'DataCatalog',
      name: '314maps — St. Louis Open Data',
      url: `${SITE_URL}/`
    },
    isPartOf: {
      '@type': 'DataCatalog',
      name: '314maps',
      url: `${SITE_URL}/`
    },
    distribution: [
      {
        '@type': 'DataDownload',
        encodingFormat: raster
          ? 'image/tiff; application=geotiff; profile=cloud-optimized'
          : 'application/vnd.apache.parquet',
        contentUrl: dataUrl,
        ...(Number.isFinite(col.bytes) ? { contentSize: formatBytes(col.bytes) } : {})
      },
      {
        '@type': 'DataDownload',
        encodingFormat: 'text/html',
        contentUrl: canonicalAppUrl
      }
    ]
  };

  const relatedHtml = related.length > 0
    ? `<section class="card" aria-labelledby="related-heading">
  <h2 id="related-heading" style="margin-top:0;">More in ${escapeHtml(group.title)}</h2>
  <ul class="list">
    ${related.map(r => `<li><a href="${BASE_PATH}datasets/${encodeURIComponent(r.id)}.html">
      <span class="item-title">${escapeHtml(r.title)}</span>
      <span class="item-meta">${isRasterCollection(r) ? escapeHtml(formatBytes(r.bytes)) : `${escapeHtml(formatRows(r.rows))} records`} &middot; ${escapeHtml(datasetKindLabel(r))}</span>
    </a></li>`).join('\n    ')}
  </ul>
</section>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(col.title)} — St. Louis Open Data | 314maps</title>
  <meta name="description" content="${escapeHtml(metaDesc)}">
  <link rel="canonical" href="${escapeHtml(staticUrl)}">
  <link rel="alternate" type="text/markdown" href="${SITE_URL}/llms-full.txt" title="Complete 314maps LLM catalog">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${escapeHtml(staticUrl)}">
  <meta property="og:title" content="${escapeHtml(col.title)} · 314maps">
  <meta property="og:description" content="${escapeHtml(metaDesc)}">
  <meta property="og:image" content="${OG_IMAGE}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${OG_IMAGE_ALT}">
  <meta property="og:site_name" content="314maps">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(col.title)} · 314maps">
  <meta name="twitter:description" content="${escapeHtml(metaDesc)}">
  <meta name="twitter:image" content="${OG_IMAGE}">
  <meta name="twitter:image:alt" content="${OG_IMAGE_ALT}">
  <link rel="icon" type="image/svg+xml" href="${BASE_PATH}favicon.svg">
  <link rel="icon" type="image/png" href="${BASE_PATH}favicon.png">
  <link rel="apple-touch-icon" href="${BASE_PATH}logo.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>${SHARED_CSS}</style>
  <script type="application/ld+json">
${safeJsonLd(jsonLd)}
  </script>
</head>
<body>
${renderHeader()}
<main>
  <nav class="crumb" aria-label="Breadcrumb">
    <a href="${BASE_PATH}">314maps</a> &rsaquo;
    <a href="${BASE_PATH}datasets/">Datasets</a> &rsaquo;
    <a href="${BASE_PATH}datasets/#${encodeURIComponent(group.id)}">${escapeHtml(group.title)}</a> &rsaquo;
    <span>${escapeHtml(col.title)}</span>
  </nav>

  <article class="card">
    <div class="pills">
      <span class="pill ${spatial ? 'pill-map' : 'pill-table'}">${kindLabel}</span>
      <span class="pill pill-topic">${escapeHtml(group.title)}</span>
    </div>
    <h1>${escapeHtml(col.title)}</h1>
    <p class="lead">${escapeHtml(fullDesc)}</p>

    <div class="actions">
      <a class="btn-primary" href="${escapeHtml(appUrl)}">${ctaLabel} &rarr;</a>
      <a class="btn-secondary" href="${escapeHtml(dataUrl)}">${raster ? 'Download GeoTIFF' : 'Download Parquet'} (${escapeHtml(formatBytes(col.bytes))})</a>
    </div>

    <div class="meta-grid">
      ${raster ? '' : `<div class="meta-item">
        <div class="meta-k">Records</div>
        <div class="meta-v">${escapeHtml(formatRows(col.rows))}</div>
      </div>`}
      <div class="meta-item">
        <div class="meta-k">File Size</div>
        <div class="meta-v">${escapeHtml(formatBytes(col.bytes))}</div>
      </div>
      <div class="meta-item">
        <div class="meta-k">Format</div>
        <div class="meta-v">${raster ? 'Satellite &amp; elevation imagery (GeoTIFF)' : (col.spatial ? 'GeoParquet + PMTiles' : 'Parquet table')}</div>
      </div>
      ${col.crs ? `<div class="meta-item">
        <div class="meta-k">Coordinate System</div>
        <div class="meta-v">${escapeHtml(col.crs)}</div>
      </div>` : ''}
      <div class="meta-item">
        <div class="meta-k">Published By</div>
        <div class="meta-v">${escapeHtml(producer)}</div>
      </div>
      ${updatedIso ? `<div class="meta-item">
        <div class="meta-k">Last Updated</div>
        <div class="meta-v">${escapeHtml(updatedIso)}</div>
      </div>` : ''}
    </div>

    <h2>${raster ? 'Inspect Directly with GDAL or Python' : 'Query Directly with DuckDB'}</h2>
    <pre><code>${escapeHtml(duckdbSnippet(col))}</code></pre>
  </article>

  ${relatedHtml}
</main>
${renderFooter()}
</body>
</html>
`;
}

function buildDirectoryHtml(index, grouped) {
  const totalDatasets = index.collections.length;
  const totalRows = Number.isFinite(index.row_count) ? index.row_count.toLocaleString('en-US') : 'open';
  const desc = `Complete static directory of all ${totalDatasets} St. Louis open datasets on 314maps.`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'DataCatalog',
    name: '314maps — St. Louis Dataset Directory',
    url: `${SITE_URL}/datasets/`,
    description: desc,
    publisher: {
      '@type': 'Organization',
      name: 'Taylor Geospatial Engine',
      url: 'https://taylorgeospatial.org'
    },
    spatialCoverage: {
      '@type': 'Place',
      name: 'St. Louis, Missouri, USA'
    },
    dataset: index.collections.map(col => ({
      '@type': 'Dataset',
      name: col.title,
      url: `${SITE_URL}/datasets/${col.id}.html`,
      description: truncate(col.lead || col.description || col.title, 180)
    }))
  };

  const tocHtml = grouped
    .map(g => `<a class="btn-secondary" style="padding:0.42rem 0.8rem;font-size:0.84rem;" href="#${encodeURIComponent(g.id)}">${escapeHtml(g.title)} (${g.items.length})</a>`)
    .join('\n      ');

  const sectionsHtml = grouped.map(group => `<section class="card" id="${escapeHtml(group.id)}" aria-labelledby="h-${escapeHtml(group.id)}">
    <h2 id="h-${escapeHtml(group.id)}" style="margin-top:0;">${escapeHtml(group.title)} (${group.items.length})</h2>
    ${group.description ? `<p class="lead" style="font-size:0.94rem;margin-bottom:0.85rem;">${escapeHtml(group.description)}</p>` : ''}
    <ul class="list">
      ${group.items.map(col => `<li><a href="${BASE_PATH}datasets/${encodeURIComponent(col.id)}.html">
        <span class="item-title">${escapeHtml(col.title)}</span>
        <span class="item-meta">${isRasterCollection(col) ? escapeHtml(formatBytes(col.bytes)) : `${escapeHtml(formatRows(col.rows))} records`} &middot; ${escapeHtml(datasetKindLabel(col))}</span>
        <span class="item-desc">${escapeHtml(truncate(col.lead || col.description || '', 150))}</span>
      </a></li>`).join('\n      ')}
    </ul>
  </section>`).join('\n  ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>All ${totalDatasets} St. Louis Open Datasets | 314maps</title>
  <meta name="description" content="${escapeHtml(desc)}">
  <link rel="canonical" href="${SITE_URL}/datasets/">
  <link rel="alternate" type="text/markdown" href="${SITE_URL}/llms-full.txt" title="Complete 314maps LLM catalog">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${SITE_URL}/datasets/">
  <meta property="og:title" content="All ${totalDatasets} St. Louis Open Datasets | 314maps">
  <meta property="og:description" content="${escapeHtml(desc)}">
  <meta property="og:image" content="${OG_IMAGE}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${OG_IMAGE_ALT}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="${OG_IMAGE}">
  <meta name="twitter:image:alt" content="${OG_IMAGE_ALT}">
  <link rel="icon" type="image/svg+xml" href="${BASE_PATH}favicon.svg">
  <link rel="icon" type="image/png" href="${BASE_PATH}favicon.png">
  <link rel="apple-touch-icon" href="${BASE_PATH}logo.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>${SHARED_CSS}</style>
  <script type="application/ld+json">
${safeJsonLd(jsonLd)}
  </script>
</head>
<body>
${renderHeader()}
<main>
  <div class="card">
    <h1>St. Louis Open Data Directory</h1>
    <p class="lead">Browse all ${totalDatasets} public maps and datasets (${totalRows} records) mirrored from the City of St. Louis, St. Louis County, and federal portals. Each page includes a direct Parquet download, DuckDB SQL query, and a link to the interactive map on <a href="${BASE_PATH}" style="color:var(--clay-dark);font-weight:600;">314maps</a>.</p>
    <div class="actions" style="margin-top:0.75rem;">
      <a class="btn-primary" href="${BASE_PATH}">Open Interactive Map &amp; Address Lookup &rarr;</a>
      <a class="btn-secondary" href="${BASE_PATH}llms.txt">llms.txt</a>
      <a class="btn-secondary" href="${BASE_PATH}llms-full.txt">llms-full.txt</a>
    </div>
    <div class="actions" style="margin-top:1rem;">
      ${tocHtml}
    </div>
  </div>

  ${sectionsHtml}
</main>
${renderFooter()}
</body>
</html>
`;
}

function buildPlaceHtml(sub, related, updatedDate) {
  const slug = encodeURIComponent(sub.slug);
  const canonicalUrl = `${SITE_URL}/places/${slug}/`;
  const appUrl = buildPlaceAppUrl(sub);
  const plats = Array.isArray(sub.plats) ? sub.plats : [];
  const zips = Array.isArray(sub.zip_codes) ? sub.zip_codes : (sub.zip ? [sub.zip] : []);
  const lat = sub.centroid_lat ?? sub.lat;
  const lon = sub.centroid_lon ?? sub.lon;
  const hasStats = Number.isFinite(sub.total_parcels) && sub.total_parcels > 0;
  const hasResMedian = Number.isFinite(sub.median_res_mkt_value) && sub.median_res_mkt_value > 0;
  const headlineMedian = hasResMedian
    ? `median single-family market value ${formatCurrency(sub.median_res_mkt_value)}`
    : `median parcel market value ${formatCurrency(sub.median_all_mkt_value)}`;
  const zipClause = zips.length > 0 ? ` ZIP ${zips.join(', ')}.` : '';
  const lead = hasStats
    ? `${sub.name} in St. Louis contains ${formatRows(sub.total_parcels)} matched parcel rows across ${formatAcres(sub.total_acres)}, with ${headlineMedian}.${zipClause}`
    : `${sub.name} (${sub.kind || 'Place'}) in St. Louis.${zipClause} Open the interactive 314maps briefing for parcels, vacancy, crime, and local civic layers.`;
  const metaDesc = truncate(lead, 160);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Place',
    name: `${sub.name}, St. Louis, MO`,
    url: canonicalUrl,
    sameAs: `${SITE_URL}/${appUrl.replace(BASE_PATH, '')}`,
    description: lead,
    containedInPlace: {
      '@type': 'AdministrativeArea',
      name: 'St. Louis, Missouri, USA'
    },
    ...(Number.isFinite(lat) && Number.isFinite(lon) ? {
      geo: {
        '@type': 'GeoCoordinates',
        latitude: lat,
        longitude: lon
      }
    } : {}),
    ...(hasStats ? {
      additionalProperty: [
        { '@type': 'PropertyValue', name: 'Total Parcels', value: sub.total_parcels },
        ...(hasResMedian ? [{ '@type': 'PropertyValue', name: 'Median Residential Market Value (USD)', value: sub.median_res_mkt_value }] : [])
      ]
    } : {})
  };

  const platsHtml = plats.length > 0
    ? `<section class="card" aria-labelledby="plats-heading">
  <h2 id="plats-heading" style="margin-top:0;">Recorded Plats (${plats.length})</h2>
  <ul class="list">
    ${plats.map(p => `<li style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:0.35rem 1rem;padding:0.65rem 0.25rem;">
      <span class="item-title">${escapeHtml(p.plat_name)}</span>
      <span class="item-meta">Plat #${escapeHtml(p.plat_number || 'N/A')}</span>
    </li>`).join('\n    ')}
  </ul>
</section>`
    : '';

  const relatedHtml = related.length > 0
    ? `<section class="card" aria-labelledby="related-places-heading">
  <h2 id="related-places-heading" style="margin-top:0;">More St. Louis Places</h2>
  <ul class="list">
    ${related.map(r => `<li><a href="${BASE_PATH}places/${encodeURIComponent(r.slug)}/">
      <span class="item-title">${escapeHtml(r.name)}</span>
      <span class="item-meta">${escapeHtml(r.kind || 'Place')}${r.zip ? ` &middot; ZIP ${escapeHtml(r.zip)}` : ''}</span>
    </a></li>`).join('\n    ')}
  </ul>
</section>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(sub.name)} — Neighborhood Summary | 314maps</title>
  <meta name="description" content="${escapeHtml(metaDesc)}">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <link rel="alternate" type="text/markdown" href="${SITE_URL}/llms.txt" title="314maps LLM &amp; DuckDB query guide">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  <meta property="og:title" content="${escapeHtml(sub.name)} · St. Louis | 314maps">
  <meta property="og:description" content="${escapeHtml(metaDesc)}">
  <meta property="og:image" content="${OG_IMAGE}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${OG_IMAGE_ALT}">
  <meta property="og:site_name" content="314maps">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(sub.name)} · St. Louis | 314maps">
  <meta name="twitter:description" content="${escapeHtml(metaDesc)}">
  <meta name="twitter:image" content="${OG_IMAGE}">
  <meta name="twitter:image:alt" content="${OG_IMAGE_ALT}">
  <link rel="icon" type="image/svg+xml" href="${BASE_PATH}favicon.svg">
  <link rel="icon" type="image/png" href="${BASE_PATH}favicon.png">
  <link rel="apple-touch-icon" href="${BASE_PATH}logo.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>${SHARED_CSS}</style>
  <script type="application/ld+json">
${safeJsonLd(jsonLd)}
  </script>
</head>
<body>
${renderHeader()}
<main>
  <nav class="crumb" aria-label="Breadcrumb">
    <a href="${BASE_PATH}">314maps</a> &rsaquo;
    <a href="${BASE_PATH}places/">Places</a> &rsaquo;
    <span>${escapeHtml(sub.name)}</span>
  </nav>

  <article class="card">
    <div class="pills">
      <span class="pill pill-map">${escapeHtml(sub.kind || 'Place Summary')}</span>
      <span class="pill pill-topic">St. Louis, MO</span>
      ${zips.length > 0 ? `<span class="pill pill-table">ZIP ${escapeHtml(zips.join(', '))}</span>` : ''}
    </div>
    <h1>${escapeHtml(sub.name)}</h1>
    <p class="lead">${escapeHtml(lead)}</p>

    <div class="actions">
      <a class="btn-primary" href="${escapeHtml(appUrl)}">Explore ${escapeHtml(sub.name)} on 314maps &rarr;</a>
      <a class="btn-secondary" href="${BASE_PATH}datasets/parcels.html">Parcels Dataset</a>
      <a class="btn-secondary" href="${BASE_PATH}datasets/floodplain.html">Floodplain</a>
      <a class="btn-secondary" href="${BASE_PATH}llms.txt">Query Guide (llms.txt)</a>
    </div>

    <div class="meta-grid">
      <div class="meta-item">
        <div class="meta-k">City &amp; FIPS</div>
        <div class="meta-v">City of St. Louis (FIPS 29510)</div>
      </div>
      ${sub.municipality ? `<div class="meta-item">
        <div class="meta-k">Jurisdiction</div>
        <div class="meta-v">${escapeHtml(sub.municipality)}</div>
      </div>` : ''}
      ${hasStats ? `<div class="meta-item">
        <div class="meta-k">Total Parcels</div>
        <div class="meta-v">${escapeHtml(formatRows(sub.total_parcels))}</div>
      </div>` : ''}
      ${Number.isFinite(sub.building_count) && sub.building_count > 0 ? `<div class="meta-item">
        <div class="meta-k">Buildings Mapped</div>
        <div class="meta-v">${escapeHtml(formatRows(sub.building_count))}</div>
      </div>` : ''}
      ${hasResMedian ? `<div class="meta-item">
        <div class="meta-k">Median Home Market Value</div>
        <div class="meta-v">${escapeHtml(formatCurrency(sub.median_res_mkt_value))}</div>
      </div>` : (Number.isFinite(sub.median_all_mkt_value) && sub.median_all_mkt_value > 0 ? `<div class="meta-item">
        <div class="meta-k">Median Parcel Market Value</div>
        <div class="meta-v">${escapeHtml(formatCurrency(sub.median_all_mkt_value))}</div>
      </div>` : '')}
      ${Number.isFinite(sub.flood_sfha_pct) ? `<div class="meta-item">
        <div class="meta-k">FEMA 100-Yr Floodplain</div>
        <div class="meta-v">${sub.flood_sfha_pct.toFixed(1)}% of area</div>
      </div>` : ''}
      ${Number.isFinite(sub.median_income) && sub.median_income > 0 ? `<div class="meta-item">
        <div class="meta-k">Median Household Income</div>
        <div class="meta-v">${escapeHtml(formatCurrency(sub.median_income))}</div>
      </div>` : ''}
      ${sub.election_2024_margin_label ? `<div class="meta-item">
        <div class="meta-k">2024 Pres. Election Margin</div>
        <div class="meta-v">${escapeHtml(sub.election_2024_margin_label)}</div>
      </div>` : ''}
      ${Number.isFinite(sub.crime_rate_per_100k) ? `<div class="meta-item">
        <div class="meta-k">2025 Crime Rate</div>
        <div class="meta-v">${sub.crime_rate_per_100k.toFixed(1)} per 100k</div>
      </div>` : ''}
      ${Number.isFinite(sub.diabetes_pct) ? `<div class="meta-item">
        <div class="meta-k">Adult Diabetes / Uninsured</div>
        <div class="meta-v">${sub.diabetes_pct.toFixed(1)}%${Number.isFinite(sub.uninsured_pct) ? ` · ${sub.uninsured_pct.toFixed(1)}% uninsured` : ''}</div>
      </div>` : ''}
      ${Number.isFinite(sub.broadband_served_pct) ? `<div class="meta-item">
        <div class="meta-k">Broadband Served (FCC)</div>
        <div class="meta-v">${sub.broadband_served_pct.toFixed(1)}%</div>
      </div>` : ''}
      ${Number.isFinite(lat) && Number.isFinite(lon) ? `<div class="meta-item">
        <div class="meta-k">Coordinates</div>
        <div class="meta-v">${lat.toFixed(4)}&deg; N, ${Math.abs(lon).toFixed(4)}&deg; W</div>
      </div>` : ''}
      <div class="meta-item">
        <div class="meta-k">Updated</div>
        <div class="meta-v">${escapeHtml(updatedDate)}</div>
      </div>
    </div>

    <h2>Query Directly in DuckDB</h2>
    <pre><code>${escapeHtml(normalizePlaceDuckdbSql(sub))}</code></pre>
  </article>

  ${platsHtml}
  ${relatedHtml}
</main>
${renderFooter()}
</body>
</html>
`;
}

function buildPlacesDirectoryHtml(subdivisions, updatedDate) {
  const count = subdivisions.length;
  const desc = `Directory of ${count} St. Louis neighborhoods and landmarks with interactive map briefings and DuckDB SQL queries on 314maps.`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: `St. Louis Places (${count} Places)`,
    url: `${SITE_URL}/places/`,
    description: desc,
    dateModified: updatedDate,
    publisher: {
      '@type': 'Organization',
      name: 'Taylor Geospatial Engine',
      url: 'https://taylorgeospatial.org'
    }
  };

  const sortedByName = [...subdivisions].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>St. Louis Places (${count} Places) | 314maps</title>
  <meta name="description" content="${escapeHtml(desc)}">
  <link rel="canonical" href="${SITE_URL}/places/">
  <link rel="alternate" type="text/markdown" href="${SITE_URL}/llms.txt" title="314maps LLM &amp; DuckDB query guide">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${SITE_URL}/places/">
  <meta property="og:title" content="St. Louis Places (${count} Places) | 314maps">
  <meta property="og:description" content="${escapeHtml(desc)}">
  <meta property="og:image" content="${OG_IMAGE}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${OG_IMAGE_ALT}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="${OG_IMAGE}">
  <meta name="twitter:image:alt" content="${OG_IMAGE_ALT}">
  <link rel="icon" type="image/svg+xml" href="${BASE_PATH}favicon.svg">
  <link rel="icon" type="image/png" href="${BASE_PATH}favicon.png">
  <link rel="apple-touch-icon" href="${BASE_PATH}logo.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>${SHARED_CSS}</style>
  <script type="application/ld+json">
${safeJsonLd(jsonLd)}
  </script>
</head>
<body>
${renderHeader()}
<main>
  <div class="card">
    <h1>St. Louis Places</h1>
    <p class="lead">Neighborhoods and landmarks across St. Louis — each linked to live parcel, vacancy, and civic briefings on 314maps.</p>
    <div class="actions" style="margin-top:0.75rem;">
      <a class="btn-primary" href="${BASE_PATH}">Open Interactive Map &amp; Address Lookup &rarr;</a>
      <a class="btn-secondary" href="${BASE_PATH}datasets/parcels.html">Parcels Dataset</a>
      <a class="btn-secondary" href="${BASE_PATH}datasets/floodplain.html">Floodplain</a>
      <a class="btn-secondary" href="${BASE_PATH}llms.txt">Query Guide (llms.txt)</a>
    </div>
  </div>

  <section class="card" aria-labelledby="all-places-heading">
    <h2 id="all-places-heading" style="margin-top:0;">All ${count} St. Louis Places (A–Z)</h2>
    <ul class="list">
      ${sortedByName.map(sub => {
        const zips = Array.isArray(sub.zip_codes) && sub.zip_codes.length > 0 ? ` · ZIP ${sub.zip_codes.join(', ')}` : (sub.zip ? ` · ZIP ${sub.zip}` : '');
        const meta = Number.isFinite(sub.total_parcels) && sub.total_parcels > 0
          ? `${formatRows(sub.total_parcels)} parcels · ${formatCurrency(sub.median_res_mkt_value || sub.median_all_mkt_value)} median${zips}`
          : `${sub.kind || 'Place'}${zips}`;
        return `<li><a href="${BASE_PATH}places/${encodeURIComponent(sub.slug)}/">
        <span class="item-title">${escapeHtml(sub.name)}</span>
        <span class="item-meta">${escapeHtml(meta)}</span>
      </a></li>`;
      }).join('\n      ')}
    </ul>
  </section>
</main>
${renderFooter()}
</body>
</html>
`;
}

function loadQuestionAnswers() {
  const answers = new Map();
  if (!existsSync(ANSWERS_DIR)) {
    return answers;
  }
  for (const q of ALL_AGENT_QUESTIONS) {
    const filePath = join(ANSWERS_DIR, `${q.id}.json`);
    if (!existsSync(filePath)) {
      continue;
    }
    try {
      const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        answers.set(q.id, parsed);
      }
    }
    catch (err) {
      console.warn(`[generate-seo] Skipping malformed answer JSON ${q.id}.json: ${err.message}`);
    }
  }
  return answers;
}

function loadQuestionMapAssets(distDir) {
  const empty = { scripts: [], stylesheets: [], preloads: [] };
  const manifestPath = join(distDir, '.vite', 'manifest.json');
  if (!existsSync(manifestPath)) {
    return empty;
  }
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  }
  catch (err) {
    console.warn(`[generate-seo] Could not parse Vite manifest (${err.message}); skipping map bundle injection.`);
    return empty;
  }
  if (!manifest || typeof manifest !== 'object') {
    return empty;
  }

  const entryKey = manifest['src/question-map-entry.js']
    ? 'src/question-map-entry.js'
    : Object.keys(manifest).find(k => manifest[k]?.name === 'questionMap');
  if (!entryKey) {
    return empty;
  }

  const entry = manifest[entryKey];
  const scripts = [];
  const stylesheets = [];
  const preloads = [];
  const seenKeys = new Set();
  const seenCss = new Set();
  const seenPreloads = new Set();

  const toAppPath = p => `${BASE_PATH}${String(p).replace(/^\/+/, '')}`;

  const visit = (key, isRoot) => {
    if (!key || seenKeys.has(key)) {
      return;
    }
    seenKeys.add(key);
    const chunk = manifest[key];
    if (!chunk) {
      return;
    }
    if (Array.isArray(chunk.css)) {
      for (const cssFile of chunk.css) {
        const href = toAppPath(cssFile);
        if (!seenCss.has(href)) {
          seenCss.add(href);
          stylesheets.push(href);
        }
      }
    }
    if (!isRoot && chunk.file) {
      const href = toAppPath(chunk.file);
      if (!seenPreloads.has(href)) {
        seenPreloads.add(href);
        preloads.push(href);
      }
    }
    if (Array.isArray(chunk.imports)) {
      for (const impKey of chunk.imports) {
        visit(impKey, false);
      }
    }
  };

  visit(entryKey, true);
  if (entry.file) {
    scripts.push(toAppPath(entry.file));
  }

  return { scripts, stylesheets, preloads };
}

function buildQuestionAnswerHtml(q, answer, related, updatedDate, mapAssets = { scripts: [], stylesheets: [], preloads: [] }) {
  const theme = QUESTION_THEMES.find(t => t.id === q.theme);
  const canonicalUrl = `${SITE_URL}/questions/${encodeURIComponent(q.id)}/`;
  const headline = answer.headline || q.hook;
  const summary = answer.summary || answer.shortAnswer || q.why;
  const metaDesc = truncate(summary, 160);
  const pageTitle = `${headline} — St. Louis Data Map | 314maps`;
  const generatedDate = formatDateIso(answer.generatedAt) || updatedDate;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline,
    description: summary,
    url: canonicalUrl,
    dateModified: generatedDate,
    datePublished: generatedDate,
    author: {
      '@type': 'Organization',
      name: 'Taylor Geospatial Engine',
      url: 'https://taylorgeospatial.org'
    },
    publisher: {
      '@type': 'Organization',
      name: 'Taylor Geospatial Engine',
      url: 'https://taylorgeospatial.org'
    },
    about: {
      '@type': 'Place',
      name: 'St. Louis'
    }
  };

  // One unbroken 1.1k-3.6k character string in the answer payload. Rendered as
  // a single <p> it pushed the interactive map clean off a 900px-tall laptop
  // viewport, so it ships as paragraphs with only the (clamped) lead paragraph
  // open until the reader presses "Show more". Every paragraph is in the HTML
  // either way -- the collapse is CSS, so crawlers and the <noscript> rule
  // below still get the whole summary.
  const summaryParagraphs = splitAnswerParagraphs(summary);
  const summaryHtml = summaryParagraphs.length > 0
    ? `<div class="summary-block">
      <div id="answer-summary" class="summary-body${summaryParagraphs.length > 1 ? ' is-collapsed' : ''}">
        ${summaryParagraphs.map(para => `<p class="lead">${escapeHtml(para)}</p>`).join('\n        ')}
      </div>
      ${summaryParagraphs.length > 1
        ? `<button type="button" class="summary-toggle" aria-expanded="false" aria-controls="answer-summary" data-more-label="Show more" data-less-label="Show less">Show more</button>`
        : ''}
    </div>`
    : '';

  // Rendered below the map, not above it: five cards of label + value + detail
  // wrap to two rows and measured 334px tall, which on its own pushed the map
  // under the fold of a 900px viewport even with the summary collapsed.
  const kpis = Array.isArray(answer.kpis) ? answer.kpis : [];
  const kpisHtml = kpis.length > 0
    ? `<section class="kpi-grid" aria-label="Key findings">
    ${kpis.map(kpi => `<div class="kpi-card">
      <div class="meta-k">${escapeHtml(kpi.label)}</div>
      <div class="kpi-val">${escapeHtml(kpi.value)}</div>
      ${kpi.detail ? `<div class="kpi-detail">${escapeHtml(kpi.detail)}</div>` : ''}
    </div>`).join('\n    ')}
  </section>`
    : '';

  const mapSectionHtml = answer.map
    ? `<section class="sa-q-map-section" aria-label="${escapeHtml(answer.map.title || 'Interactive Map')}">
    <div id="sa-q-map-root" data-question-id="${escapeHtml(q.id)}" data-base-url="${escapeHtml(BASE_PATH)}">
      <div class="sa-q-map-bar">
        <div class="sa-q-map-titles">
          <h2 id="sa-q-map-title">${escapeHtml(answer.map.title || 'Interactive Map')}</h2>
          ${answer.map.subtitle ? `<p class="sa-q-map-sub">${escapeHtml(answer.map.subtitle)}</p>` : ''}
        </div>
      </div>
      <div class="sa-q-map-stage">
        <div class="sa-q-map-loading" role="status">Loading interactive map&hellip;</div>
      </div>
    </div>
  </section>`
    : '';

  const table = answer.table;
  const hasTable = table && Array.isArray(table.columns) && table.columns.length > 0;
  const tableHtml = hasTable
    ? `<section class="card" aria-labelledby="table-heading">
    <h2 id="table-heading" style="margin-top:0;">${escapeHtml(table.title || 'Data Breakdown')}</h2>
    <div class="tbl-scroll">
      <table class="data-tbl">
        <thead>
          <tr>
            ${table.columns.map(col => `<th class="${col.align === 'right' ? 'r' : 'l'}">${escapeHtml(col.label)}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${(Array.isArray(table.rows) ? table.rows : []).map(row => `<tr>
            ${table.columns.map(col => {
              const raw = row?.[col.key];
              const text = raw === null || raw === undefined || raw === '' ? '—' : String(raw);
              return `<td class="${col.align === 'right' ? 'r' : 'l'}">${escapeHtml(text)}</td>`;
            }).join('')}
          </tr>`).join('\n          ')}
        </tbody>
      </table>
    </div>
  </section>`
    : '';

  const dsPills = q.datasets.map((dsId, i) => {
    const label = q.datasetLabels[i] || dsId;
    const sub = DATASET_SUBCATALOGS[dsId];
    const mapUrl = sub ? `${BASE_PATH}#/${sub}/${dsId}/collection.json` : `${BASE_PATH}datasets/${encodeURIComponent(dsId)}.html`;
    return `<a class="ds-chip" href="${escapeHtml(mapUrl)}">${escapeHtml(label)}</a>`;
  }).join(' ');

  const sqlHtml = answer.sql
    ? `<details class="sql-details">
      <summary>View reproducible DuckDB SQL</summary>
      <div class="prompt-head" style="margin-top:0.6rem;">
        <span class="meta-k">DuckDB SQL</span>
        <button type="button" class="copy-btn" data-copy-label="Copy SQL" data-copy-text="${escapeHtml(answer.sql)}">Copy SQL</button>
      </div>
      <pre><code>${escapeHtml(answer.sql)}</code></pre>
    </details>`
    : '';

  const relatedHtml = related.length > 0
    ? `<section class="card" aria-labelledby="related-heading">
    <h2 id="related-heading" style="margin-top:0;">Related ${escapeHtml(q.themeLabel)} Questions</h2>
    <ul class="list">
      ${related.map(rel => `<li><a href="${BASE_PATH}questions/${encodeURIComponent(rel.id)}/">
        <span class="item-title">${escapeHtml(rel.hook)}</span>
        <span class="item-meta">${rel.datasets.length} datasets &rarr;</span>
        <span class="item-desc">${escapeHtml(rel.question)}</span>
      </a></li>`).join('\n      ')}
    </ul>
  </section>`
    : '';

  const extraCss = `
button.btn-primary, button.btn-secondary { border: 0; font-family: inherit; cursor: pointer; }
.resident-q { margin: 0 0 0.5rem; color: var(--teal-dark); font-size: 0.96rem; font-weight: 600; }
.summary-block { margin-bottom: 1.25rem; }
.summary-body .lead { margin: 0 0 0.85rem; max-width: 76ch; }
.summary-body .lead:last-child { margin-bottom: 0; }
/* Collapsed: lead paragraph only, clamped -- a single generated sentence can
   run 900 characters, so hiding the later paragraphs alone was not enough to
   keep the map on screen. */
.summary-body.is-collapsed .lead { display: none; }
.summary-body.is-collapsed .lead:first-child {
  display: -webkit-box; overflow: hidden; margin-bottom: 0;
  -webkit-box-orient: vertical; -webkit-line-clamp: 4; line-clamp: 4;
}
.summary-toggle {
  display: inline-flex; align-items: center; gap: 0.3rem; margin-top: 0.55rem;
  padding: 0.2rem 0; border: 0; background: none; color: var(--teal-dark);
  font-family: inherit; font-size: 0.88rem; font-weight: 600; cursor: pointer;
}
.summary-toggle:hover { text-decoration: underline; text-underline-offset: 3px; }
.summary-toggle::after {
  content: "\\25be"; display: inline-block; font-size: 0.9em; line-height: 1;
}
.summary-toggle[aria-expanded="true"]::after { content: "\\25b4"; }
.caveat { margin: 0 0 0.9rem; color: var(--ink-soft); font-size: 0.9rem; }
.kpi-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(195px, 1fr));
  gap: 0.85rem; margin-bottom: 1.25rem;
}
.kpi-card {
  background: var(--paper); border-radius: 4px; padding: 1rem 1.1rem;
  border: 1px solid var(--line);
}
.kpi-val {
  font-family: "Public Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; font-size: 1.55rem; font-weight: 700;
  color: var(--ink); line-height: 1.15; margin-top: 0.2rem; font-variant-numeric: tabular-nums;
}
.kpi-detail { font-size: 0.8rem; color: var(--ink-soft); margin-top: 0.25rem; }
.sa-q-map-section {
  margin: 0 0 1.35rem; border-radius: 4px; background: var(--paper);
  border: 1px solid var(--line); overflow: hidden;
}
.sa-q-map-stage { position: relative; width: 100%; height: 520px; background: var(--sand); }
@media (max-width: 768px) { .sa-q-map-stage { height: 380px; } }
.sa-q-map-loading {
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  color: var(--muted); font-size: 0.9rem; background: var(--canvas);
}
.tbl-scroll { overflow-x: auto; }
.data-tbl { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
.data-tbl thead tr { border-top: 2px solid var(--ink); border-bottom: 1px solid var(--ink); }
.data-tbl th {
  padding: 0.52rem 0.7rem; font-size: 0.75rem; font-weight: 700;
  text-transform: uppercase; letter-spacing: 0.03em; color: var(--ink); white-space: nowrap;
}
.data-tbl tbody tr { border-bottom: 1px solid rgba(30, 36, 38, 0.08); }
.data-tbl tbody tr:last-child { border-bottom: 2px solid var(--ink); }
.data-tbl td { padding: 0.55rem 0.7rem; color: var(--ink-soft); }
.data-tbl .l { text-align: left; }
.data-tbl .r { text-align: right; font-family: "JetBrains Mono", monospace; font-size: 0.82rem; white-space: nowrap; }
.ds-row { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0.5rem 0 0.9rem; }
.ds-chip {
  display: inline-flex; align-items: center; padding: 0.2rem 0.58rem;
  border-radius: 6px; background: var(--canvas); color: var(--teal-dark);
  border: 1px solid rgba(30, 36, 38, 0.12); font-size: 0.78rem; font-weight: 600;
  text-decoration: none;
}
.ds-chip:hover { background: var(--teal-tint); border-color: rgba(27, 94, 99, 0.4); }
.sql-details { margin-top: 0.85rem; padding-top: 0.75rem; border-top: 1px solid rgba(30, 36, 38, 0.08); }
.sql-details summary { color: var(--teal); font-weight: 600; font-size: 0.88rem; cursor: pointer; }
.prompt-head { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.2rem; }
.copy-btn:not(.btn-primary):not(.btn-secondary) {
  padding: 0.3rem 0.72rem; border-radius: 6px; border: 1px solid var(--line);
  background: var(--canvas); color: var(--ink); font-size: 0.78rem; font-weight: 600; cursor: pointer;
}
.copy-btn:not(.btn-primary):not(.btn-secondary):hover { background: var(--clay-tint); border-color: var(--clay); color: var(--clay-dark); }
.copy-btn.is-copied { background: var(--teal-tint); border-color: rgba(27, 94, 99, 0.45); color: var(--teal-dark); }
.prompt-hint { margin: 0.55rem 0 0; color: var(--muted); font-size: 0.85rem; line-height: 1.45; }
`;

  const stylesheetTags = (mapAssets.stylesheets || [])
    .map(href => `  <link rel="stylesheet" href="${escapeHtml(href)}">`)
    .join('\n');
  const preloadTags = (mapAssets.preloads || [])
    .map(href => `  <link rel="modulepreload" href="${escapeHtml(href)}">`)
    .join('\n');
  const scriptTags = (mapAssets.scripts || []).length > 0
    ? mapAssets.scripts.map(src => `<script type="module" src="${escapeHtml(src)}"></script>`).join('\n')
    : `<script>
// Fallback for a build with no hashed module assets: the same two behaviours
// question-map-entry.js wires (copy buttons, the summary "Show more" toggle),
// minus the map.
document.addEventListener('click', function (e) {
  var toggle = e.target.closest('.summary-toggle');
  if (toggle) {
    var body = document.getElementById(toggle.getAttribute('aria-controls'));
    if (body) {
      var willOpen = body.classList.contains('is-collapsed');
      body.classList.toggle('is-collapsed', !willOpen);
      toggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      toggle.textContent = willOpen
        ? (toggle.getAttribute('data-less-label') || 'Show less')
        : (toggle.getAttribute('data-more-label') || 'Show more');
    }
    return;
  }
  var btn = e.target.closest('.copy-btn');
  if (!btn || !navigator.clipboard) return;
  var text = btn.getAttribute('data-copy-text') || btn.getAttribute('data-prompt') || '';
  var orig = btn.getAttribute('data-copy-label') || 'Copy';
  navigator.clipboard.writeText(text).then(function () {
    btn.textContent = 'Copied';
    btn.classList.add('is-copied');
    setTimeout(function () { btn.textContent = orig; btn.classList.remove('is-copied'); }, 2000);
  });
});
</script>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(metaDesc)}">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <link rel="alternate" type="text/markdown" href="${SITE_URL}/llms.txt" title="314maps LLM &amp; DuckDB query guide">
  <meta property="og:type" content="article">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  <meta property="og:title" content="${escapeHtml(pageTitle)}">
  <meta property="og:description" content="${escapeHtml(metaDesc)}">
  <meta property="og:image" content="${OG_IMAGE}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${OG_IMAGE_ALT}">
  <meta property="og:site_name" content="314maps">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(pageTitle)}">
  <meta name="twitter:description" content="${escapeHtml(metaDesc)}">
  <meta name="twitter:image" content="${OG_IMAGE}">
  <meta name="twitter:image:alt" content="${OG_IMAGE_ALT}">
  <link rel="icon" type="image/svg+xml" href="${BASE_PATH}favicon.svg">
  <link rel="icon" type="image/png" href="${BASE_PATH}favicon.png">
  <link rel="apple-touch-icon" href="${BASE_PATH}logo.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Public+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>${SHARED_CSS}${extraCss}</style>
  <noscript><style>
/* Nothing can expand the summary without JS, so show all of it and drop the
   button. The :first-child selector is not redundant: the clamp rule above is
   also :first-child, and specificity, not source order, decides -- a plain
   .summary-body.is-collapsed .lead override loses to it and leaves the lead
   paragraph clipped at four lines with no button to undo it. */
.summary-body.is-collapsed .lead,
.summary-body.is-collapsed .lead:first-child { display: block; margin-bottom: 0.85rem; overflow: visible; -webkit-line-clamp: none; line-clamp: none; }
.summary-body.is-collapsed .lead:last-child { margin-bottom: 0; }
.summary-toggle { display: none; }
  </style></noscript>
${stylesheetTags ? `${stylesheetTags}\n` : ''}${preloadTags ? `${preloadTags}\n` : ''}  <script type="application/ld+json">
${safeJsonLd(jsonLd)}
  </script>
</head>
<body>
${renderHeader()}
<main>
  <p class="crumb"><a href="${BASE_PATH}">314maps</a> &rsaquo; <a href="${BASE_PATH}questions/">Questions</a> &rsaquo; ${escapeHtml(q.themeLabel)}</p>

  <section class="card">
    <div class="pills">
      <span class="pill ${theme?.tone === 'teal' ? 'pill-map' : 'pill-topic'}">${escapeHtml(q.themeLabel)}</span>
      <span class="pill pill-table">${q.datasets.length} datasets joined</span>
      <span class="pill pill-table">Snapshot ${escapeHtml(generatedDate)}</span>
    </div>
    <p class="resident-q">${escapeHtml(q.question)}</p>
    <h1>${escapeHtml(headline)}</h1>
    ${summaryHtml}
    <div class="actions">
      <a class="btn-secondary" href="${BASE_PATH}">&larr; Back to 314maps</a>
      <a class="btn-secondary" href="${BASE_PATH}questions/">All ${ALL_AGENT_QUESTIONS.length} questions</a>
      <button type="button" class="btn-primary copy-btn" data-copy-text="${escapeHtml(canonicalUrl)}" data-copy-label="Share map link">Share map link</button>
      <button type="button" class="btn-secondary copy-btn" data-copy-text="${escapeHtml(q.agentPrompt)}" data-copy-label="${escapeHtml(COPY_PROMPT_LABEL)}" title="${escapeHtml(COPY_PROMPT_HINT)}" aria-describedby="prompt-hint">${escapeHtml(COPY_PROMPT_LABEL)}</button>
    </div>
    <p class="prompt-hint" id="prompt-hint">${escapeHtml(COPY_PROMPT_HINT)}</p>
  </section>

  ${mapSectionHtml}
  ${kpisHtml}
  ${tableHtml}

  <section class="card" aria-labelledby="repro-heading">
    <h2 id="repro-heading" style="margin-top:0;">Methodology &amp; Source Datasets</h2>
    ${splitAnswerParagraphs(answer.caveats)
      // Same label the SPA view prints for the same field.
      .map((para, idx) => `<p class="caveat">${idx === 0 ? `<strong>${escapeHtml(CAVEATS_LABEL)}</strong> ` : ''}${escapeHtml(para)}</p>`)
      .join('\n    ')}
    <div class="meta-k">Source datasets on 314maps</div>
    <div class="ds-row">${dsPills}</div>
    ${sqlHtml}
  </section>

  ${relatedHtml}
</main>
${renderFooter()}
${scriptTags}
</body>
</html>
`;
}

function buildQuestionsHtml(index, updatedDate, answersMap = new Map()) {
  const totalDatasets = index.collections.length;
  const count = ALL_AGENT_QUESTIONS.length;
  const featuredCount = ALL_AGENT_QUESTIONS.filter(q => q.featured).length;
  const desc = `${count} curated multi-dataset St. Louis resident questions joining ${totalDatasets} live GeoParquet layers on 314maps, with interactive maps and self-contained DuckDB agent prompts.`;
  const pageTitle = `${count} St. Louis Questions, Mapped | 314maps`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: `${count} St. Louis Questions, Mapped — 314maps`,
    url: `${SITE_URL}/questions/`,
    description: desc,
    dateModified: updatedDate,
    publisher: {
      '@type': 'Organization',
      name: 'Taylor Geospatial Engine',
      url: 'https://taylorgeospatial.org'
    },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: count,
      itemListElement: ALL_AGENT_QUESTIONS.map((q, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: q.hook,
        description: answersMap.get(q.id)?.shortAnswer || q.question,
        url: `${SITE_URL}/questions/${encodeURIComponent(q.id)}/`
      }))
    }
  };

  const filterPillsHtml = [
    `<button type="button" class="q-filter-pill is-active" data-theme-filter="all" aria-pressed="true">All (${count})</button>`,
    `<button type="button" class="q-filter-pill" data-theme-filter="featured" aria-pressed="false">Featured (${featuredCount})</button>`,
    ...QUESTION_THEMES.map(
      t => `<button type="button" class="q-filter-pill" data-theme-filter="${escapeHtml(t.id)}" aria-pressed="false">${escapeHtml(t.shortLabel)} (${t.count})</button>`
    )
  ].join('\n      ');

  const sectionsHtml = QUESTION_THEMES.map(theme => {
    const items = ALL_AGENT_QUESTIONS.filter(q => q.theme === theme.id);
    const cardsHtml = items.map(q => {
      const answer = answersMap.get(q.id);
      const questionUrl = `${BASE_PATH}questions/${encodeURIComponent(q.id)}/`;
      const dsPills = q.datasets.map((dsId, i) => {
        const label = q.datasetLabels[i] || dsId;
        const sub = DATASET_SUBCATALOGS[dsId];
        const mapUrl = sub ? `${BASE_PATH}#/${sub}/${dsId}/collection.json` : `${BASE_PATH}datasets/${encodeURIComponent(dsId)}.html`;
        return `<a class="ds-chip" href="${escapeHtml(mapUrl)}">${escapeHtml(label)}</a>`;
      }).join(' ');

      const findingHtml = answer?.shortAnswer
        ? `<p class="q-finding">${escapeHtml(answer.shortAnswer)}</p>`
        : '';

      const searchHaystack = [
        q.hook,
        q.question,
        q.why,
        q.themeLabel,
        answer?.shortAnswer || '',
        ...q.datasets,
        ...q.datasetLabels
      ].join(' ').toLowerCase();

      return `<article class="q-item" id="${escapeHtml(q.id)}" data-theme="${escapeHtml(q.theme)}" data-featured="${q.featured ? '1' : '0'}" data-search="${escapeHtml(searchHaystack)}">
      <div class="pills" style="margin-bottom:0.45rem;">
        <span class="pill ${theme.tone === 'teal' ? 'pill-map' : 'pill-topic'}">${escapeHtml(theme.shortLabel)}</span>
        ${q.featured ? '<span class="pill pill-table">Featured</span>' : ''}
        <span class="pill pill-table">${q.datasets.length} datasets</span>
      </div>
      <h3 style="margin:0 0 0.35rem;font-size:1.05rem;"><a class="q-title-link" href="${escapeHtml(questionUrl)}">${escapeHtml(q.hook)}</a></h3>
      ${findingHtml}
      <p style="margin:0 0 0.45rem;font-size:0.96rem;color:var(--ink);">${escapeHtml(q.question)}</p>
      <p style="margin:0 0 0.7rem;font-size:0.86rem;color:var(--muted);">${escapeHtml(q.why)}</p>
      <div class="q-cta-row">
        <a class="q-map-cta" href="${escapeHtml(questionUrl)}">View interactive map &rarr;</a>
        <button type="button" class="copy-btn" data-copy-text="${escapeHtml(q.agentPrompt)}" data-copy-label="${escapeHtml(COPY_PROMPT_LABEL)}" title="${escapeHtml(COPY_PROMPT_HINT)}">${escapeHtml(COPY_PROMPT_LABEL)}</button>
      </div>
      <p class="prompt-hint">${escapeHtml(COPY_PROMPT_HINT)}</p>
      <div class="ds-row">${dsPills}</div>
      <details class="sql-details" style="margin-top:0.4rem;padding-top:0.5rem;">
        <summary>Preview agent prompt</summary>
        <pre><code>${escapeHtml(q.agentPrompt)}</code></pre>
      </details>
    </article>`;
    }).join('\n    ');

    return `<section class="card q-theme-section" id="${escapeHtml(theme.id)}" data-section-theme="${escapeHtml(theme.id)}" aria-labelledby="h-${escapeHtml(theme.id)}">
    <h2 id="h-${escapeHtml(theme.id)}" style="margin-top:0;">${escapeHtml(theme.label)} (${items.length})</h2>
    ${cardsHtml}
  </section>`;
  }).join('\n  ');

  const extraCss = `
.q-controls { margin-top: 1rem; display: flex; flex-direction: column; gap: 0.7rem; }
.q-search-wrap { display: flex; gap: 0.5rem; align-items: center; }
.q-search-input {
  flex: 1; min-width: 0; padding: 0.58rem 0.85rem; border-radius: 10px;
  border: 1px solid var(--line); background: var(--canvas); color: var(--ink);
  font-family: inherit; font-size: 0.92rem;
}
.q-search-input:focus { outline: 2px solid var(--clay); outline-offset: 1px; background: var(--paper); }
.q-filter-bar { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.q-filter-pill {
  padding: 0.34rem 0.72rem; border-radius: 999px; border: 1px solid var(--line);
  background: var(--canvas); color: var(--ink-soft); font-family: inherit;
  font-size: 0.8rem; font-weight: 600; cursor: pointer;
}
.q-filter-pill:hover { background: var(--sand); color: var(--ink); }
.q-filter-pill.is-active { background: var(--clay); border-color: var(--clay); color: #ffffff; }
.q-status { margin: 0.35rem 0 0; font-size: 0.82rem; color: var(--muted); font-weight: 500; }
.q-empty { text-align: center; padding: 2rem 1.25rem; }
.q-empty[hidden], .q-theme-section[hidden], .q-item[hidden] { display: none; }
.q-item {
  padding: 1.15rem 0;
  border-top: 1px solid rgba(30, 36, 38, 0.08);
}
.q-item:first-of-type { border-top: 0; padding-top: 0.25rem; }
.q-title-link { color: var(--ink); text-decoration: none; }
.q-title-link:hover { color: var(--clay-dark); text-decoration: underline; }
.q-finding {
  margin: 0 0 0.55rem; padding: 0.45rem 0.7rem; border-left: 3px solid var(--teal);
  border-radius: 0 6px 6px 0; background: var(--teal-tint); color: var(--teal-dark);
  font-size: 0.88rem; font-weight: 600;
}
.q-cta-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin: 0 0 0.75rem; }
.q-map-cta {
  display: inline-flex; align-items: center; padding: 0.42rem 0.88rem; border-radius: 8px;
  background: var(--clay); color: #ffffff; font-size: 0.84rem; font-weight: 600; text-decoration: none;
}
.q-map-cta:hover { background: var(--clay-dark); }
.ds-row {
  display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.45rem;
}
.ds-chip {
  display: inline-flex; align-items: center; padding: 0.18rem 0.55rem;
  border-radius: 6px; background: var(--canvas); color: var(--teal-dark);
  border: 1px solid rgba(30, 36, 38, 0.12); font-size: 0.78rem; font-weight: 500;
  text-decoration: none;
}
.ds-chip:hover { background: var(--teal-tint); border-color: rgba(27, 94, 99, 0.4); }
.sql-details { border-top: 1px solid rgba(30, 36, 38, 0.07); }
.sql-details summary { color: var(--teal); font-weight: 600; font-size: 0.82rem; cursor: pointer; }
.copy-btn {
  padding: 0.4rem 0.78rem; border-radius: 8px; border: 1px solid var(--line);
  background: var(--canvas); color: var(--ink); font-family: inherit; font-size: 0.8rem; font-weight: 600;
  cursor: pointer;
}
.copy-btn:hover { background: var(--clay-tint); border-color: var(--clay); color: var(--clay-dark); }
.copy-btn.is-copied { background: var(--teal-tint); border-color: rgba(27, 94, 99, 0.45); color: var(--teal-dark); }
.prompt-hint { margin: 0 0 0.7rem; color: var(--muted); font-size: 0.82rem; line-height: 1.45; }
`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(desc)}">
  <link rel="canonical" href="${SITE_URL}/questions/">
  <link rel="alternate" type="text/markdown" href="${SITE_URL}/llms.txt" title="314maps LLM &amp; DuckDB query guide">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${SITE_URL}/questions/">
  <meta property="og:title" content="${escapeHtml(pageTitle)}">
  <meta property="og:description" content="${escapeHtml(desc)}">
  <meta property="og:image" content="${OG_IMAGE}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${OG_IMAGE_ALT}">
  <meta property="og:site_name" content="314maps">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(pageTitle)}">
  <meta name="twitter:description" content="${escapeHtml(desc)}">
  <meta name="twitter:image" content="${OG_IMAGE}">
  <meta name="twitter:image:alt" content="${OG_IMAGE_ALT}">
  <link rel="icon" type="image/svg+xml" href="${BASE_PATH}favicon.svg">
  <link rel="icon" type="image/png" href="${BASE_PATH}favicon.png">
  <link rel="apple-touch-icon" href="${BASE_PATH}logo.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Public+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>${SHARED_CSS}${extraCss}</style>
  <script type="application/ld+json">
${safeJsonLd(jsonLd)}
  </script>
</head>
<body>
${renderHeader()}
<main>
  <div class="card">
    <h1>${count} St. Louis Questions, Mapped</h1>
    <p class="lead">Each report combines multiple public datasets on <a href="${BASE_PATH}" style="color:var(--clay);font-weight:600;">314maps</a> &mdash; open any map and data table, or copy the prompt to explore further.</p>
    <div class="actions" style="margin-top:0.75rem;">
      <a class="btn-secondary" href="${BASE_PATH}">&larr; Back to 314maps</a>
      <a class="btn-secondary" href="${BASE_PATH}llms.txt">Query Guide (llms.txt)</a>
      <a class="btn-secondary" href="${BASE_PATH}datasets/">All ${totalDatasets} Datasets</a>
    </div>
    <div class="q-controls">
      <div class="q-search-wrap">
        <input id="q-search" class="q-search-input" type="search" placeholder="Filter by neighborhood, topic, or dataset (e.g. tornado, LRA, redlining, floodplain)..." aria-label="Filter St. Louis questions" autocomplete="off">
        <button id="q-clear" type="button" class="copy-btn" hidden>Clear</button>
      </div>
      <div class="q-filter-bar" role="group" aria-label="Filter questions by topic">
        ${filterPillsHtml}
      </div>
      <p id="q-status" class="q-status" role="status">Showing ${count} of ${count} questions</p>
    </div>
  </div>

  <div id="q-empty" class="card q-empty" hidden>
    <p style="margin:0 0 0.75rem;color:var(--ink-soft);">No questions match that filter.</p>
    <button id="q-reset" type="button" class="btn-primary" style="border:0;font-family:inherit;cursor:pointer;">Show all ${count} questions</button>
  </div>

  ${sectionsHtml}
</main>
${renderFooter()}
<script>
(function () {
  var searchEl = document.getElementById('q-search');
  var clearEl = document.getElementById('q-clear');
  var statusEl = document.getElementById('q-status');
  var emptyEl = document.getElementById('q-empty');
  var resetEl = document.getElementById('q-reset');
  var pills = Array.prototype.slice.call(document.querySelectorAll('[data-theme-filter]'));
  var items = Array.prototype.slice.call(document.querySelectorAll('.q-item'));
  var sections = Array.prototype.slice.call(document.querySelectorAll('.q-theme-section'));
  var activeTheme = 'all';
  var total = items.length;

  function applyFilter() {
    var q = (searchEl ? searchEl.value : '').trim().toLowerCase();
    var tokens = q ? q.split(/\\s+/) : [];
    if (clearEl) clearEl.hidden = !q;
    var shown = 0;
    items.forEach(function (el) {
      var themeOk = activeTheme === 'all'
        || (activeTheme === 'featured' ? el.getAttribute('data-featured') === '1' : el.getAttribute('data-theme') === activeTheme);
      var hay = el.getAttribute('data-search') || '';
      var textOk = tokens.every(function (t) { return hay.indexOf(t) !== -1; });
      var vis = themeOk && textOk;
      el.hidden = !vis;
      if (vis) shown += 1;
    });
    sections.forEach(function (sec) {
      sec.hidden = !sec.querySelector('.q-item:not([hidden])');
    });
    if (statusEl) statusEl.textContent = 'Showing ' + shown + ' of ' + total + ' questions';
    if (emptyEl) emptyEl.hidden = shown > 0;
  }

  pills.forEach(function (pill) {
    pill.addEventListener('click', function () {
      activeTheme = pill.getAttribute('data-theme-filter') || 'all';
      pills.forEach(function (p) {
        var on = p === pill;
        p.classList.toggle('is-active', on);
        p.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      applyFilter();
    });
  });

  if (searchEl) searchEl.addEventListener('input', applyFilter);
  if (clearEl) clearEl.addEventListener('click', function () { searchEl.value = ''; applyFilter(); searchEl.focus(); });
  if (resetEl) resetEl.addEventListener('click', function () {
    if (searchEl) searchEl.value = '';
    activeTheme = 'all';
    pills.forEach(function (p) {
      var on = p.getAttribute('data-theme-filter') === 'all';
      p.classList.toggle('is-active', on);
      p.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    applyFilter();
  });

  document.addEventListener('click', function (e) {
    var btn = e.target.closest('.copy-btn');
    if (!btn) return;
    var text = btn.getAttribute('data-copy-text') || btn.getAttribute('data-prompt') || '';
    if (!text || !navigator.clipboard) return;
    var orig = btn.getAttribute('data-copy-label') || 'Copy prompt';
    navigator.clipboard.writeText(text).then(function () {
      btn.textContent = 'Copied';
      btn.classList.add('is-copied');
      setTimeout(function () { btn.textContent = orig; btn.classList.remove('is-copied'); }, 1800);
    });
  });
})();
</script>
</body>
</html>
`;
}

function buildSitemapXml(index, subdivisions = [], answeredIds = []) {
  const rootDate = formatDateIso(index.updated) || new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: `${SITE_URL}/`, lastmod: rootDate, priority: '1.0' },
    { loc: `${SITE_URL}/datasets/`, lastmod: rootDate, priority: '0.9' },
    { loc: `${SITE_URL}/questions/`, lastmod: rootDate, priority: '0.85' },
    ...answeredIds.map(id => ({
      loc: `${SITE_URL}/questions/${encodeURIComponent(id)}/`,
      lastmod: rootDate,
      priority: '0.8'
    })),
    ...(subdivisions.length > 0 ? [{ loc: `${SITE_URL}/places/`, lastmod: rootDate, priority: '0.85' }] : []),
    { loc: `${SITE_URL}/llms.txt`, lastmod: rootDate, priority: '0.8' },
    { loc: `${SITE_URL}/llms-full.txt`, lastmod: rootDate, priority: '0.8' },
    ...index.collections.map(col => ({
      loc: `${SITE_URL}/datasets/${encodeURIComponent(col.id)}.html`,
      lastmod: formatDateIso(col.updated) || rootDate,
      priority: '0.7'
    })),
    ...subdivisions.map(sub => ({
      loc: `${SITE_URL}/places/${encodeURIComponent(sub.slug)}/`,
      lastmod: rootDate,
      priority: '0.65'
    }))
  ];

  const entries = urls.map(u => `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    <lastmod>${escapeXml(u.lastmod)}</lastmod>
    <priority>${u.priority}</priority>
  </url>`).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}

async function main() {
  if (!existsSync(DIST)) {
    mkdirSync(DIST, { recursive: true });
  }
  const { data: index, source } = await loadIndex();
  const subdivisions = loadSubdivisions();
  const answersMap = loadQuestionAnswers();
  const answeredIds = Array.from(answersMap.keys());
  const updatedDate = formatDateIso(index.updated) || new Date().toISOString().slice(0, 10);
  const subMeta = new Map((index.subcatalogs || []).map(s => [s.id, s]));

  const groupMap = new Map();
  for (const sub of (index.subcatalogs || [])) {
    const fallback = FALLBACK_SUBCATALOGS[sub.id];
    groupMap.set(sub.id, {
      id: sub.id,
      title: sub.title || fallback?.title || sub.id,
      description: cleanText(sub.description || fallback?.description || ''),
      items: []
    });
  }
  for (const col of index.collections) {
    if (!col?.id) {
      continue;
    }
    const subId = col.subcatalog || 'other';
    if (!groupMap.has(subId)) {
      const meta = subMeta.get(subId);
      const fallback = FALLBACK_SUBCATALOGS[subId];
      groupMap.set(subId, {
        id: subId,
        title: col.subcatalog_title || meta?.title || fallback?.title || subId,
        description: cleanText(meta?.description || fallback?.description || ''),
        items: []
      });
    }
    groupMap.get(subId).items.push(col);
  }
  const grouped = Array.from(groupMap.values()).filter(g => g.items.length > 0);

  const datasetsDir = join(DIST, 'datasets');
  mkdirSync(datasetsDir, { recursive: true });
  const questionsDir = join(DIST, 'questions');
  mkdirSync(questionsDir, { recursive: true });

  writeFileSync(join(DIST, 'robots.txt'), buildRobotsTxt(), 'utf8');
  writeFileSync(join(DIST, 'llms.txt'), buildLlmsTxt(index, grouped, subdivisions), 'utf8');
  writeFileSync(join(DIST, 'llms-full.txt'), buildLlmsFullTxt(index, grouped, answeredIds.length), 'utf8');
  writeFileSync(join(DIST, 'sitemap.xml'), buildSitemapXml(index, subdivisions, answeredIds), 'utf8');
  writeFileSync(join(datasetsDir, 'index.html'), buildDirectoryHtml(index, grouped), 'utf8');
  writeFileSync(join(questionsDir, 'index.html'), buildQuestionsHtml(index, updatedDate, answersMap), 'utf8');

  const mapAssets = loadQuestionMapAssets(DIST);
  let answerPageCount = 0;
  for (const q of ALL_AGENT_QUESTIONS) {
    const answer = answersMap.get(q.id);
    if (!answer) {
      continue;
    }
    const related = ALL_AGENT_QUESTIONS
      .filter(other => other.theme === q.theme && other.id !== q.id)
      .slice(0, 3);
    const qDir = join(questionsDir, q.id);
    mkdirSync(qDir, { recursive: true });
    writeFileSync(
      join(qDir, 'index.html'),
      buildQuestionAnswerHtml(q, answer, related, updatedDate, mapAssets),
      'utf8'
    );
    answerPageCount += 1;
  }

  let pageCount = 0;
  for (const group of grouped) {
    for (const col of group.items) {
      const related = group.items.filter(item => item.id !== col.id).slice(0, 6);
      writeFileSync(join(datasetsDir, `${col.id}.html`), buildDatasetHtml(col, group, related), 'utf8');
      pageCount += 1;
    }
  }

  let placePageCount = 0;
  if (subdivisions.length > 0) {
    const placesDir = join(DIST, 'places');
    mkdirSync(placesDir, { recursive: true });
    writeFileSync(join(placesDir, 'index.html'), buildPlacesDirectoryHtml(subdivisions, updatedDate), 'utf8');

    for (let i = 0; i < subdivisions.length; i++) {
      const sub = subdivisions[i];
      const primaryZip = Array.isArray(sub.zip_codes) && sub.zip_codes[0];
      const sameZip = primaryZip
        ? subdivisions.filter(other => other.slug !== sub.slug && Array.isArray(other.zip_codes) && other.zip_codes.includes(primaryZip))
        : [];
      const fallbackRelated = subdivisions.filter(other => other.slug !== sub.slug && !sameZip.includes(other));
      const related = [...sameZip, ...fallbackRelated].slice(0, 6);
      const slugDir = join(placesDir, sub.slug);
      mkdirSync(slugDir, { recursive: true });
      writeFileSync(join(slugDir, 'index.html'), buildPlaceHtml(sub, related, updatedDate), 'utf8');
      placePageCount += 1;
    }
  }

  console.log(
    `[generate-seo] Generated robots.txt, llms.txt, llms-full.txt, sitemap.xml, questions/index.html (${ALL_AGENT_QUESTIONS.length} questions, ${answerPageCount} answer pages), datasets/index.html (${pageCount} dataset pages), and places/index.html (${placePageCount} subdivision pages) (${source} index.json) -> ${DIST}`
  );
}

main().catch(err => {
  console.error('[generate-seo] Failed:', err);
  process.exit(1);
});
