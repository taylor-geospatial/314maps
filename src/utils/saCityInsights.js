// "What is going on near this house" -- the city rows that describe a block
// rather than a parcel: recent sales, transit, businesses, building permits and
// the nearest park.
//
// Performance is the whole design here. Every one of these runs as a ranged
// GeoParquet read with row-group bbox pruning, in one parallel batch alongside
// the existing stage-2 queries, so the added wall time is roughly the slowest
// single read rather than their sum.
//
// Column names were read off the published files. Several contradict both
// collection.json and AGENTS.md; each disagreement is called out where it bites.

import {
  DEFAULT_BASE,
  pickField,
  resolveJoinedLayer,
  resolveOptionalLayer,
  resolvePmtilesUrl
} from './saLayerResolve';
import { queryParquetBBox, readParquetTable } from './saNeighborhood3d';
import { queryPmtilesNear } from './saPmtilesLookup';

// A quarter mile: the "5-minute walk" the activity band already uses.
export const WALK_RADIUS_M = 402;
// The tight radius the briefing's other "right here" counts use.
export const BLOCK_RADIUS_M = 150;
// Park search, widened in two steps.
//
// `queryPmtilesNear` fetches every z14 tile its radius touches, and the tile
// count grows with the square of the radius: 600 m touches at most four tiles,
// 1,600 m touches up to nine. Most city addresses have a park inside the first
// ring, so searching the small one first and only widening on a miss keeps the
// common case at roughly half the tile fetches without ever reporting "no park"
// for an address that has one.
export const PARK_SEARCH_RADII_M = [600, 1600];

const METRES_PER_DEG_LAT = 110574;

function degBox(lon, lat, radiusM) {
  const dLat = radiusM / METRES_PER_DEG_LAT;
  const dLon = dLat / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  return { xmin: lon - dLon, xmax: lon + dLon, ymin: lat - dLat, ymax: lat + dLat };
}

// Distance to a bbox rectangle, 0 inside it. For the point layers here this is
// the true distance; for the park polygons it is an over-estimate bounded by the
// polygon's own extent, which still orders them correctly.
export function boxDistanceM(box, lon, lat) {
  if (!box || !Number.isFinite(box.xmin)) {
    return Infinity;
  }
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const dx = Math.max(box.xmin - lon, 0, lon - box.xmax) * METRES_PER_DEG_LAT * cosLat;
  const dy = Math.max(box.ymin - lat, 0, lat - box.ymax) * METRES_PER_DEG_LAT;
  return Math.hypot(dx, dy);
}

export function median(values) {
  const nums = values.filter(v => Number.isFinite(v)).sort((a, b) => a - b);
  if (nums.length === 0) {
    return null;
  }
  const mid = nums.length >> 1;
  return nums.length % 2 ? nums[mid] : Math.round((nums[mid - 1] + nums[mid]) / 2);
}

// Sale types that are an arms-length transfer of one property at a real price.
// The rest of the file is bulk conveyances and paper transfers: `Multi Loc.`
// and `Multi-Valid` are multi-parcel deals with medians in the millions and
// `Zero Value` is a literal $1, so an unfiltered median runs ~11% high.
const MARKET_SALE_TYPES = new Set(['valid', 'unver. valid', 'investor']);
// Below this a "sale" is a nominal transfer, not a price.
const MIN_MARKET_PRICE = 1000;

/**
 * Median sale price and count near the point.
 *
 * Reads `property-sales-joined.parquet`, the published sibling that carries the
 * parcel polygon already attached. The tabular `property-sales.parquet` has no
 * geometry at all, and joining it through the 31.6 MB parcels layer in the
 * browser cost 1.6-2.4 s before a single sale was read.
 *
 * The price of that speed is granularity: the joined file keeps only
 * `SALE_YEAR`, not `SaleDate`. So this reports whole years, and the UI says
 * "2024-2025 sales" rather than claiming a rolling 24-month window it cannot
 * actually compute. That is the honest label anyway -- the file stops at
 * 2025-12-31, so a literal "last 24 months" would silently cover about half the
 * window it names.
 */
export async function querySales(lon, lat, { layerById, signal = null, now = new Date() } = {}) {
  const layer = resolveJoinedLayer(
    layerById,
    DEFAULT_BASE,
    'property-sales',
    'housing/property-sales/property-sales-joined.parquet'
  );
  if (!layer) {
    return null;
  }

  const res = await queryParquetBBox(
    layer.url,
    undefined,
    degBox(lon, lat, WALK_RADIUS_M),
    ['SalePrice', 'SaleTypeDescr', 'SALE_YEAR', 'bbox'],
    { signal }
  );

  const rows = (res.rows || []).filter(r => boxDistanceM(r.bbox, lon, lat) <= WALK_RADIUS_M);
  if (rows.length === 0) {
    return { count: 0, medianPrice: null, radiusM: WALK_RADIUS_M, fromYear: null, toYear: null };
  }

  const years = rows
    .map(r => Number(pickField(r, ['SALE_YEAR'])))
    .filter(y => Number.isFinite(y) && y > 1900 && y <= now.getFullYear());
  const latest = years.length > 0 ? Math.max(...years) : now.getFullYear();
  // Two whole calendar years ending at the newest year the file actually holds.
  const fromYear = latest - 1;

  const market = [];
  for (const r of rows) {
    const year = Number(pickField(r, ['SALE_YEAR']));
    if (!Number.isFinite(year) || year < fromYear || year > latest) {
      continue;
    }
    const price = Number(pickField(r, ['SalePrice']));
    const type = String(pickField(r, ['SaleTypeDescr']) || '').trim().toLowerCase();
    if (!Number.isFinite(price) || price < MIN_MARKET_PRICE) {
      continue;
    }
    if (type && !MARKET_SALE_TYPES.has(type)) {
      continue;
    }
    market.push(price);
  }

  return {
    count: market.length,
    medianPrice: median(market),
    radiusM: WALK_RADIUS_M,
    fromYear,
    toYear: latest
  };
}

/**
 * Nearest Metro transit stop and how many are within a walk.
 *
 * AGENTS.md says no transit stops are mirrored. That is stale: the Metro GTFS
 * stop layer is published, 5,215 stops in a single 400 KB row group, with the
 * routes and weekday trip counts already summarized per stop.
 */
export async function queryTransit(lon, lat, { layerById, signal = null } = {}) {
  const layer = resolveOptionalLayer(
    layerById,
    DEFAULT_BASE,
    'transit-stops',
    'transportation-infrastructure-and-utilities/transit-stops/transit-stops.parquet'
  );
  if (!layer) {
    return null;
  }

  const rows = await readParquetTable(
    layer.url,
    layer.entry?.bytes,
    ['stop_name', 'routes_served', 'modes', 'n_routes', 'weekday_trips', 'bbox'],
    { signal, cacheFullTable: true }
  );

  let nearest = null;
  let nearestD = Infinity;
  let within = 0;
  let weekdayTrips = 0;
  for (const r of rows || []) {
    const name = pickField(r, ['stop_name']);
    if (!name || !r?.bbox) {
      continue;
    }
    const d = boxDistanceM(r.bbox, lon, lat);
    const trips = Number(pickField(r, ['weekday_trips'])) || 0;
    if (d <= WALK_RADIUS_M) {
      within++;
      weekdayTrips += trips;
    }
    if (d < nearestD) {
      nearestD = d;
      nearest = {
        // `routes_served` is a comma-space joined string, not a list.
        name: String(name),
        routes: String(pickField(r, ['routes_served']) || '').trim(),
        mode: String(pickField(r, ['modes']) || '').trim(),
        weekdayTrips: trips
      };
    }
  }

  if (!nearest) {
    return null;
  }
  return {
    nearest: { ...nearest, distM: Math.round(nearestD) },
    within,
    weekdayTrips,
    radiusM: WALK_RADIUS_M
  };
}

/**
 * How many businesses and places are within a walk, and what kind.
 *
 * The category column is `basic_category`: the old nested `categories` struct is
 * gone as of the 2026-11-18 Overture release. `operating_status` must be
 * filtered or closed businesses are counted as if they were open.
 *
 * `business-licenses` was considered and rejected: it is a 2025-only snapshot,
 * four times sparser, and carries no category field at all.
 */
export async function queryPlaces(lon, lat, { layerById, signal = null } = {}) {
  const layer = resolveOptionalLayer(
    layerById,
    DEFAULT_BASE,
    'overture-places',
    'business-and-industry/overture-places/overture-places.parquet'
  );
  if (!layer) {
    return null;
  }

  const res = await queryParquetBBox(
    layer.url,
    layer.entry?.bytes,
    degBox(lon, lat, WALK_RADIUS_M),
    ['basic_category', 'operating_status', 'bbox'],
    { signal }
  );

  const counts = new Map();
  let total = 0;
  for (const r of res.rows || []) {
    if (boxDistanceM(r.bbox, lon, lat) > WALK_RADIUS_M) {
      continue;
    }
    const status = String(pickField(r, ['operating_status']) || '').trim().toLowerCase();
    if (status && status !== 'open') {
      continue;
    }
    total++;
    const cat = String(pickField(r, ['basic_category']) || '').trim();
    if (cat) {
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
  }

  if (total === 0) {
    return { count: 0, top: [], radiusM: WALK_RADIUS_M };
  }
  const top = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([label, n]) => ({ label, n }));
  return { count: total, top, radiusM: WALK_RADIUS_M };
}

// The four trade-permit collections, and the word the UI uses for each.
const PERMIT_LAYERS = [
  ['electrical-permits', 'electrical', 'housing/electrical-permits/electrical-permits-joined.parquet'],
  ['mechanical-permits', 'mechanical', 'housing/mechanical-permits/mechanical-permits-joined.parquet'],
  ['plumbing-permits', 'plumbing', 'housing/plumbing-permits/plumbing-permits-joined.parquet'],
  ['occupancy-permits', 'occupancy', 'housing/occupancy-permits/occupancy-permits-joined.parquet']
];

/**
 * Building activity on the surrounding parcels.
 *
 * AGENTS.md records that permits have no geometry and concludes a radius permit
 * row is impossible. That conclusion no longer holds: each of the four trade
 * collections publishes a `-joined` GeoParquet carrying the parcel polygon, so
 * the radius can be read directly without touching the parcels layer.
 *
 * The joined files keep `PERMIT_YEAR` and drop `ISSUEDATE`, so this counts whole
 * years. That also sidesteps a trap in the tabular files, which carry
 * future-dated ISSUEDATE typos (2044-03-24, 2029-06-19) that make a naive
 * "most recent permit" read as 2044.
 *
 * `APPTYPE` is NOT the permit type -- it is constant per file (AE/AM/AP/AO).
 * The collection is the type.
 */
export async function queryPermits(lon, lat, { layerById, signal = null, now = new Date() } = {}) {
  const box = degBox(lon, lat, BLOCK_RADIUS_M);
  const thisYear = now.getFullYear();

  const layers = PERMIT_LAYERS.map(([id, , rel]) => resolveJoinedLayer(layerById, DEFAULT_BASE, id, rel));
  const settled = await Promise.allSettled(
    layers.map(layer => (layer
      ? queryParquetBBox(layer.url, undefined, box, ['PERMIT_YEAR', 'bbox'], { signal })
      : Promise.resolve({ rows: [] })))
  );

  // Every trade layer that actually exists in the index failed to fetch (a
  // network blip, not "no permits here" -- a layer missing from the index
  // resolves to `Promise.resolve({ rows: [] })` above and is never counted as
  // an attempt). Say so rather than returning a confident zero: this is the
  // export silent-zero bug for Building Permits.
  const attempted = layers.filter(Boolean).length;
  const failed = settled.filter((r, i) => layers[i] && r.status === 'rejected').length;
  if (attempted > 0 && failed === attempted) {
    return null;
  }

  let latestYear = null;
  for (let i = 0; i < settled.length; i++) {
    if (settled[i].status !== 'fulfilled') {
      continue;
    }
    for (const r of settled[i].value.rows || []) {
      const year = Number(pickField(r, ['PERMIT_YEAR']));
      if (Number.isFinite(year) && year > 1900 && year <= thisYear && (latestYear === null || year > latestYear)) {
        latestYear = year;
      }
    }
  }
  if (latestYear === null) {
    return { count: 0, radiusM: BLOCK_RADIUS_M, fromYear: null, toYear: null, recentKind: '', recentYear: null };
  }
  const fromYear = latestYear - 1;

  let count = 0;
  let recentKind = '';
  let recentYear = null;
  for (let i = 0; i < settled.length; i++) {
    if (settled[i].status !== 'fulfilled') {
      continue;
    }
    const kind = PERMIT_LAYERS[i][1];
    for (const r of settled[i].value.rows || []) {
      const year = Number(pickField(r, ['PERMIT_YEAR']));
      if (!Number.isFinite(year) || year < fromYear || year > thisYear) {
        continue;
      }
      if (boxDistanceM(r.bbox, lon, lat) > BLOCK_RADIUS_M) {
        continue;
      }
      count++;
      if (recentYear === null || year > recentYear) {
        recentYear = year;
        recentKind = kind;
      }
    }
  }

  return { count, radiusM: BLOCK_RADIUS_M, fromYear, toYear: latestYear, recentKind, recentYear };
}

/**
 * Nearest city park, by true polygon-edge distance.
 *
 * This reads the tileset, not the parquet, and that is the whole point. A park
 * is a polygon, and the bbox-rectangle distance the other rows use is an
 * under-estimate bounded by the polygon's own extent -- which for a sprawling
 * park is large enough to REORDER the candidates. Measured at Soulard, the bbox
 * method named Ray Leisure Park at 400 m when the real nearest is Pontiac Square
 * Park at 414 m; `queryPmtilesNear` walks the actual rings and gets it right.
 *
 * The name column is `TEXT_`, not `NAME` -- there is no NAME/PARK_NAME column in
 * this file at all.
 */
export async function queryNearestPark(lon, lat, { layerById, signal = null } = {}) {
  const url = resolvePmtilesUrl(
    layerById,
    DEFAULT_BASE,
    'parks',
    'leisure-and-culture/parks/parks.pmtiles',
    true
  );
  if (!url) {
    return null;
  }
  for (const radiusM of PARK_SEARCH_RADII_M) {
    const res = await queryPmtilesNear(url, lon, lat, { radiusM, signal });
    const name = res?.hit ? pickField(res.hit, ['TEXT_']) : null;
    if (!name) {
      continue;
    }
    const acres = Number(pickField(res.hit, ['AREA_ACRES', 'ACRES']));
    return {
      name: String(name).trim(),
      kind: String(pickField(res.hit, ['NEW_CLASS', 'CLASS']) || '').trim(),
      acres: Number.isFinite(acres) && acres > 0 ? Math.round(acres * 10) / 10 : null,
      distM: res.inside ? 0 : Math.round(res.distM ?? 0)
    };
  }
  return null;
}

/**
 * Nearest fire station.
 *
 * AGENTS.md says no fire stations are mirrored, which is true of a dedicated
 * collection but not of the data: `overture-places` carries named, high-
 * confidence stations (34 inside the city limits once clipped). The nearest one
 * is a real civic fact; a citywide COUNT from this layer would not be, because
 * the file is not clipped to the city line and contains duplicate name variants
 * at identical addresses.
 */
export async function queryNearestFireStation(lon, lat, { layerById, signal = null } = {}) {
  const layer = resolveOptionalLayer(
    layerById,
    DEFAULT_BASE,
    'overture-places',
    'business-and-industry/overture-places/overture-places.parquet'
  );
  if (!layer) {
    return null;
  }
  const res = await queryParquetBBox(
    layer.url,
    layer.entry?.bytes,
    degBox(lon, lat, 4000),
    ['names', 'basic_category', 'operating_status', 'bbox'],
    { signal }
  );

  let best = null;
  let bestD = Infinity;
  for (const r of res.rows || []) {
    if (String(pickField(r, ['basic_category']) || '') !== 'fire_station') {
      continue;
    }
    const status = String(pickField(r, ['operating_status']) || '').trim().toLowerCase();
    if (status && status !== 'open') {
      continue;
    }
    const d = boxDistanceM(r.bbox, lon, lat);
    if (d < bestD) {
      bestD = d;
      // The name is nested at names.primary; there is no flat `name` column.
      const names = pickField(r, ['names']);
      const primary = names && typeof names === 'object' ? names.primary || names.PRIMARY : null;
      best = { name: String(primary || 'Fire station').trim() };
    }
  }
  return best && Number.isFinite(bestD) ? { ...best, distM: Math.round(bestD) } : null;
}

/**
 * The city rows added to a briefing inside the city limits, in one parallel
 * batch. Every one degrades to null rather than throwing, so a layer that is
 * missing from the index drops its row instead of breaking the briefing.
 */
export async function lookupCityInsights(lon, lat, { layerById, signal = null, now = new Date() } = {}) {
  const settled = await Promise.allSettled([
    querySales(lon, lat, { layerById, signal, now }),
    queryTransit(lon, lat, { layerById, signal }),
    queryPlaces(lon, lat, { layerById, signal }),
    queryPermits(lon, lat, { layerById, signal, now }),
    queryNearestPark(lon, lat, { layerById, signal }),
    queryNearestFireStation(lon, lat, { layerById, signal })
  ]);
  const val = i => (settled[i]?.status === 'fulfilled' ? settled[i].value : null);
  return {
    recentSales: val(0),
    transit: val(1),
    places: val(2),
    permits: val(3),
    nearestPark: val(4),
    nearestFireStation: val(5)
  };
}
