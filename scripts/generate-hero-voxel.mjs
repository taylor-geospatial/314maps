#!/usr/bin/env bun
/**
 * Builds public/data/stl_hero_voxel.json — the downtown St. Louis riverfront
 * diorama behind the home-page hero, rendered by src/utils/saVoxelRenderer.js.
 *
 *   bun scripts/generate-hero-voxel.mjs
 *
 * The scene is a 1.5 km square of the Gateway Arch grounds and the downtown
 * blocks west of them, placed from real longitude/latitude: the Arch, the Old
 * Courthouse, the Old Cathedral, Kiener Plaza and the Gateway Mall, Busch
 * Stadium, the Eads Bridge, Laclede's Landing, the cobblestone levee and the
 * Mississippi River all sit where they sit in the city, on the street grid
 * they sit on. Block infill between the named buildings is procedural, from a
 * fixed seed, so the file regenerates byte-for-byte.
 *
 * Vertical scale: ZM metres per voxel level. The renderer draws a cell 8 px
 * wide and a level 3 px tall, so height is exaggerated about 1.35x relative to
 * plan — enough to give the towers presence while the Arch still reads as the
 * near-square catenary it is.
 */

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const W = 144;
const H = 144;
const ZM = 5.8; // metres per voxel level
const FT = 0.3048;

// 1.5 km square framed on the Arch grounds, with downtown to the west.
const LON0 = -90.1945;
const LAT0 = 38.61981;
const M_PER_DEG_LON = 86935; // at 38.627°N
const M_PER_DEG_LAT = 110990;
const SPAN_M = 1500;
const DLON = SPAN_M / M_PER_DEG_LON;
const DLAT = SPAN_M / M_PER_DEG_LAT;
const LON1 = LON0 + DLON;
const LAT1 = LAT0 + DLAT;
const M_PER_CELL = SPAN_M / W;

// Ground classes (GROUND_COLORS in saVoxelRenderer.js)
const G_LOT = 0;
const G_STREET = 1;
const G_PLAZA = 2;
const G_PARK = 3;
const G_WATER = 4;
const G_BRIDGE = 5;

// Materials (MATERIALS in saVoxelRenderer.js)
const M_BRICK = 1;
const M_LIMESTONE = 2;
const M_MONUMENT = 3;
const M_COMMERCIAL = 4;
const M_TOWER = 6;
const M_WAREHOUSE = 7;
const M_DOME = 8;
const M_STAINLESS = 9;
const M_TREE = 10;
const M_TREE_DEEP = 11;
const M_CIVIC = 13;
const M_SLATE = 14;

// Landmark ids. 1-6 and 9 get map pins (PIN_IDS in the renderer); 1, 2, 3 and 9
// are the ones that carry a visible label.
const L_ARCH = 1;
const L_EADS = 2;
const L_LANDING = 3;
const L_COURTHOUSE = 4;
const L_GROUNDS = 5;
const L_BUSCH = 6;
const L_KIENER = 7;
const L_CATHEDRAL = 8;
const L_RIVER = 9;
const L_METSQUARE = 10;

const ground = new Uint8Array(W * H).fill(G_LOT);
const spans = [];
const occupied = new Uint8Array(W * H);

function gx(lon) {
  return Math.round(((lon - LON0) / DLON) * (W - 1));
}

function gy(lat) {
  return Math.round(((LAT1 - lat) / DLAT) * (H - 1));
}

function cells(metres) {
  return metres / M_PER_CELL;
}

function levels(metres) {
  return Math.max(1, Math.round(metres / ZM));
}

function paint(x0, y0, x1, y1, type) {
  for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) {
      ground[y * W + x] = type;
    }
  }
}

function paintDisc(cx, cy, r, type) {
  for (let y = Math.max(0, Math.ceil(cy - r)); y <= Math.min(H - 1, Math.floor(cy + r)); y++) {
    for (let x = Math.max(0, Math.ceil(cx - r)); x <= Math.min(W - 1, Math.floor(cx + r)); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) ground[y * W + x] = type;
    }
  }
}

/** Emit one span row and mark its footprint so later passes can avoid it. */
function span(y, x0, run, z1, mat, z0 = 0, lid = 0) {
  if (y < 0 || y >= H || run <= 0 || z1 <= z0) return;
  const start = Math.max(0, x0);
  const end = Math.min(W - 1, x0 + run - 1);
  if (end < start) return;
  const row = [y, start, end - start + 1, z1, mat];
  if (z0 !== 0 || lid !== 0) row.push(z0);
  if (lid !== 0) row.push(lid);
  spans.push(row);
  if (z0 === 0) for (let x = start; x <= end; x++) occupied[y * W + x] = 1;
}

/** Rectangular building, one span row per grid row. */
function box(x0, y0, x1, y1, z1, mat, lid = 0, z0 = 0) {
  for (let y = y0; y <= y1; y++) span(y, x0, x1 - x0 + 1, z1, mat, z0, lid);
}

function isClear(x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || x >= W || y < 0 || y >= H) return false;
      if (occupied[y * W + x] || ground[y * W + x] !== G_LOT) return false;
    }
  }
  return true;
}

// Deterministic PRNG so the committed JSON is reproducible.
let seed = 0x3140ba5e;
function rnd() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function pick(list) {
  return list[Math.floor(rnd() * list.length)];
}

// ─────────────────────────── the city grid ───────────────────────────
// Downtown streets, by the longitude and latitude they actually run on.
const NS_STREETS = [
  ['9th St', -90.1937],
  ['8th St', -90.1925],
  ['7th St', -90.1913],
  ['6th St', -90.1901],
  ['Broadway', -90.1889],
  ['4th St', -90.1876],
  ['Memorial Dr', -90.1867]
].map(([name, lon]) => ({ name, x: gx(lon) }));

const EW_STREETS = [
  ['Washington Ave', 38.6312],
  ['Locust St', 38.6303],
  ['Olive St', 38.6295],
  ['Pine St', 38.6286],
  ['Chestnut St', 38.6278],
  ['Market St', 38.627],
  ['Walnut St', 38.6262],
  ['Clark Ave', 38.6254],
  ['Spruce St', 38.6245],
  ['Poplar St', 38.6232],
  ['Chouteau Ave', 38.6215]
].map(([name, lat]) => ({ name, y: gy(lat) }));

const MEMORIAL_X = NS_STREETS[NS_STREETS.length - 1].x;
const LEVEE_X = gx(-90.1809); // Leonor K. Sullivan Blvd on the cobblestone levee
const BANK_X = gx(-90.18); // west bank of the Mississippi

const ARCH_X = gx(-90.18453);
const ARCH_Y = gy(38.62457);
const ARCH_SPAN_CELLS = cells(192); // 630 ft between the leg centres

// 1. The Mississippi, with a levee and a bank that bows gently, as it does.
for (let y = 0; y < H; y++) {
  const bank = BANK_X + Math.round(2 * Math.sin((Math.PI * y) / (H - 1)));
  paint(bank, y, W - 1, y, G_WATER);
  paint(LEVEE_X, y, bank - 1, y, G_PLAZA);
}

// 2. Gateway Arch National Park grounds, Eads Bridge down to the Poplar St
//    Bridge, between Memorial Drive and the levee.
paint(MEMORIAL_X + 2, gy(38.6288), LEVEE_X - 1, H - 1, G_PARK);
// Luther Ely Smith Square, the block of the grounds west of Memorial Drive
paint(gx(-90.1876) + 2, gy(38.627) + 2, MEMORIAL_X - 1, gy(38.6262), G_PARK);

// 3. Street grid west of the grounds
for (const s of NS_STREETS) paint(s.x, 0, s.x + 1, H - 1, G_STREET);
for (const s of EW_STREETS) paint(0, s.y, MEMORIAL_X + 1, s.y + 1, G_STREET);
// Memorial Drive and the levee road run the full height of the frame
paint(MEMORIAL_X, 0, MEMORIAL_X + 1, H - 1, G_STREET);
paint(LEVEE_X - 2, 0, LEVEE_X - 1, H - 1, G_STREET);

// 4. Laclede's Landing: the warehouse blocks north of the Eads Bridge
const LANDING_Y1 = gy(38.6288);
const LANDING_X0 = MEMORIAL_X + 2;
const LANDING_X1 = LEVEE_X - 3;
paint(LANDING_X0, 0, LANDING_X1, LANDING_Y1 - 1, G_LOT);
for (let x = LANDING_X0 + 8; x < LANDING_X1; x += 11) paint(x, 0, x + 1, LANDING_Y1 - 1, G_STREET);
for (let y = 6; y < LANDING_Y1 - 2; y += 9) paint(LANDING_X0, y, LANDING_X1, y + 1, G_STREET);

// 5. Kiener Plaza and the Gateway Mall running west from it along Market St
paint(gx(-90.1907), gy(38.6278) + 2, gx(-90.1895) - 1, gy(38.627) - 1, G_PARK);
paint(0, gy(38.6274), gx(-90.1907) - 1, gy(38.6271), G_PARK);
for (const s of NS_STREETS) paint(s.x, gy(38.6274), s.x + 1, gy(38.6271), G_STREET);

// 6. The Old Courthouse block and its surrounding plaza
const CH_X = gx(-90.189);
const CH_Y = gy(38.62702);
paint(CH_X - 5, CH_Y - 5, CH_X + 5, CH_Y + 5, G_PLAZA);

// 7. The Grand Staircase: the walk from the Arch down to the river
paint(ARCH_X + 3, ARCH_Y - 2, W - 1, ARCH_Y + 2, G_PLAZA);
paint(BANK_X + 1, ARCH_Y - 2, W - 1, ARCH_Y + 2, G_WATER);
// and the axis west from the Arch to the Old Courthouse
paint(CH_X, ARCH_Y - 1, ARCH_X, ARCH_Y + 1, G_PLAZA);

// 8. Busch Stadium, south-west of downtown
const BUSCH_X = gx(-90.19314);
const BUSCH_Y = gy(38.62264);
const BUSCH_R = cells(230) / 2;
paintDisc(BUSCH_X, BUSCH_Y, BUSCH_R, G_PLAZA);
paintDisc(BUSCH_X, BUSCH_Y, BUSCH_R * 0.46, G_PARK);

// 9. Eads Bridge approach over the levee
const EADS_Y = gy(38.62877);
paint(MEMORIAL_X + 2, EADS_Y - 1, BANK_X - 1, EADS_Y + 1, G_BRIDGE);

// ─────────────────────────── the buildings ───────────────────────────

// Downtown blocks, filled between the street lines. Surface parking is left
// as-is: downtown St. Louis has a great deal of it, and the gaps let the
// skyline read.
const colEdges = [0, ...NS_STREETS.map(s => s.x)];
const rowEdges = [0, ...EW_STREETS.map(s => s.y), H - 1];

function coreHeat(x, y) {
  // The office core sits around Broadway and Olive, falling away to the south.
  const dx = (x - gx(-90.1892)) / 26;
  const dy = (y - gy(38.6288)) / 34;
  return Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy));
}

for (let ci = 0; ci < colEdges.length - 1; ci++) {
  for (let ri = 0; ri < rowEdges.length - 1; ri++) {
    const bx0 = colEdges[ci] + (ci === 0 ? 0 : 2);
    const bx1 = colEdges[ci + 1] - 1;
    const by0 = rowEdges[ri] + 2;
    const by1 = rowEdges[ri + 1] - 1;
    if (bx1 - bx0 < 3 || by1 - by0 < 3) continue;
    const heat = coreHeat((bx0 + bx1) / 2, (by0 + by1) / 2);
    if (rnd() < 0.12 + 0.2 * (1 - heat)) continue; // surface lot

    // Split the block into parcels in both directions so footprints stay
    // roughly square rather than running the whole block as one bar.
    const nx = bx1 - bx0 >= 7 && rnd() < 0.62 ? 2 : 1;
    const ny = by1 - by0 >= 8 ? (rnd() < 0.7 ? 2 : 1) : 1;
    const stepX = (bx1 - bx0 + 1) / nx;
    const stepY = (by1 - by0 + 1) / ny;
    for (let sx = 0; sx < nx; sx++) {
      for (let sy = 0; sy < ny; sy++) {
        if (rnd() < 0.14) continue; // a gap in the street wall
        const x0 = Math.round(bx0 + sx * stepX) + (sx > 0 ? 1 : 0);
        const x1 = Math.round(bx0 + (sx + 1) * stepX) - 1;
        const y0 = Math.round(by0 + sy * stepY) + (sy > 0 ? 1 : 0);
        const y1 = Math.round(by0 + (sy + 1) * stepY) - 1;
        if (x1 - x0 < 2 || y1 - y0 < 2) continue;
        if (!isClear(x0, y0, x1, y1)) continue;
        const tall = rnd() < 0.12 + 0.55 * heat;
        const metres = tall ? 55 + rnd() * (55 + 95 * heat) : 12 + rnd() * 28;
        const mat = tall
          ? pick([M_TOWER, M_TOWER, M_LIMESTONE, M_COMMERCIAL, M_BRICK])
          : pick([M_BRICK, M_COMMERCIAL, M_LIMESTONE, M_LIMESTONE, M_WAREHOUSE]);
        const base = levels(metres);
        box(x0, y0, x1, y1, base, mat);
        // Setback crown on some of the taller ones
        if (tall && x1 - x0 >= 4 && y1 - y0 >= 4 && rnd() < 0.5) {
          box(x0 + 1, y0 + 1, x1 - 1, y1 - 1, base + levels(10 + rnd() * 40), mat, 0, base);
        }
      }
    }
  }
}

// Laclede's Landing brick warehouses, 3 to 5 storeys on the old river blocks
for (let y = 8; y < LANDING_Y1 - 4; y += 9) {
  for (let x = LANDING_X0 + 10; x < LANDING_X1 - 3; x += 11) {
    const bx1 = Math.min(x + (rnd() < 0.4 ? 3 : 7), LANDING_X1 - 1);
    const by1 = Math.min(y + (rnd() < 0.3 ? 3 : 5), LANDING_Y1 - 3);
    if (!isClear(x, y, bx1, by1)) continue;
    box(x, y, bx1, by1, levels(11 + rnd() * 16), pick([M_WAREHOUSE, M_WAREHOUSE, M_BRICK, M_LIMESTONE]), L_LANDING);
    if (bx1 < x + 6 && isClear(bx1 + 2, y, Math.min(x + 7, LANDING_X1 - 1), by1)) {
      box(bx1 + 2, y, Math.min(x + 7, LANDING_X1 - 1), by1, levels(11 + rnd() * 14), M_BRICK, L_LANDING);
    }
  }
}

// One Metropolitan Square — 180 m, the tallest building in Missouri, and still
// shorter than the Arch.
box(gx(-90.1899) - 3, gy(38.6283) - 3, gx(-90.1899) + 3, gy(38.6283) + 3,
  levels(180), M_TOWER, L_METSQUARE);

// The Old Courthouse: limestone block, cast-iron dome, lantern.
box(CH_X - 4, CH_Y - 4, CH_X + 4, CH_Y + 4, levels(22), M_MONUMENT, L_COURTHOUSE);
box(CH_X - 2, CH_Y - 2, CH_X + 2, CH_Y + 2, levels(42), M_DOME, L_COURTHOUSE, levels(22));
box(CH_X - 1, CH_Y - 1, CH_X + 1, CH_Y + 1, levels(58), M_DOME, L_COURTHOUSE, levels(42));

// The Old Cathedral (Basilica of St. Louis, King of France, 1834) on the grounds
const CATH_X = gx(-90.18775);
const CATH_Y = gy(38.62365);
box(CATH_X - 3, CATH_Y - 2, CATH_X + 3, CATH_Y + 2, levels(20), M_MONUMENT, L_CATHEDRAL);
box(CATH_X - 1, CATH_Y - 1, CATH_X + 1, CATH_Y + 1, levels(41), M_MONUMENT, L_CATHEDRAL, levels(20));

// Kiener Plaza: the fountain basin carries the plaza's own landmark id.
const KIENER_X = gx(-90.1901);
const KIENER_Y = gy(38.6274);
box(KIENER_X - 1, KIENER_Y - 1, KIENER_X + 1, KIENER_Y + 1, 1, M_LIMESTONE, L_KIENER);

// Busch Stadium: a brick seating bowl around an open field, with light towers.
for (let y = Math.ceil(BUSCH_Y - BUSCH_R); y <= Math.floor(BUSCH_Y + BUSCH_R); y++) {
  let runStart = -1;
  for (let x = Math.ceil(BUSCH_X - BUSCH_R); x <= Math.floor(BUSCH_X + BUSCH_R) + 1; x++) {
    const d = Math.sqrt((x - BUSCH_X) ** 2 + (y - BUSCH_Y) ** 2);
    const inBowl = d <= BUSCH_R && d >= BUSCH_R * 0.62;
    if (inBowl && runStart < 0) runStart = x;
    if ((!inBowl || x > BUSCH_X + BUSCH_R) && runStart >= 0) {
      span(y, runStart, x - runStart, levels(34), M_BRICK, 0, L_BUSCH);
      runStart = -1;
    }
  }
}
for (const [ox, oy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
  const lx = Math.round(BUSCH_X + ox * BUSCH_R * 0.82);
  const ly = Math.round(BUSCH_Y + oy * BUSCH_R * 0.82);
  span(ly, lx, 1, levels(58), M_SLATE, levels(34), L_BUSCH);
}

// The Eads Bridge: 1874, the first crossing here, deck on two river piers.
const EADS_DECK = levels(26);
for (let y = EADS_Y - 1; y <= EADS_Y + 1; y++) {
  span(y, BANK_X - 2, W - (BANK_X - 2), EADS_DECK + 1, M_SLATE, EADS_DECK, L_EADS);
}
for (const px of [BANK_X + 7, BANK_X + 17]) {
  box(px, EADS_Y - 1, px + 1, EADS_Y + 1, EADS_DECK, M_LIMESTONE, L_EADS);
}

// Tulip-tree allées: two curved double rows flanking the Arch, the shape the
// grounds have been planted in since the 1960s.
for (let y = 0; y < H; y++) {
  const dy = Math.abs(y - ARCH_Y);
  if (dy < 13 || dy > 46) continue;
  const bulge = Math.round(9 * Math.sin((Math.PI * (dy - 13)) / 33));
  for (const x of [MEMORIAL_X + 4 + bulge, MEMORIAL_X + 7 + bulge, LEVEE_X - 4 - bulge, LEVEE_X - 7 - bulge]) {
    const nearArch = Math.abs(x - ARCH_X) < 5 && Math.abs(y - ARCH_Y) < 12;
    if (nearArch || y % 2 !== 0 || ground[y * W + x] !== G_PARK || occupied[y * W + x]) continue;
    span(y, x, 1, rnd() < 0.5 ? 2 : 3, rnd() < 0.35 ? M_TREE_DEEP : M_TREE, 0, 0);
  }
}
// Street trees along the Gateway Mall and Kiener Plaza
for (let x = 2; x < KIENER_X + 8; x += 4) {
  const y = gy(38.6274) - 1;
  if (ground[y * W + x] === G_PARK && !occupied[y * W + x]) span(y, x, 1, 2, M_TREE, 0, 0);
}

// ─────────────────────── the Gateway Arch itself ───────────────────────
// Centroid curve of the Arch, from the Bureau of Public Roads drawings:
//   y = 693.8597 - 68.7672 cosh(0.0100333 x)   feet, |x| <= 299.2239
// Height is set in whole voxel levels so the rendered catenary keeps the
// monument's true near-square span-to-height proportion under the renderer's
// isometric vertical exaggeration.
const A = 693.8597;
const B = 68.7672;
const C = 0.0100333;
const APEX_FT = A - B;
const ARCH_LEVELS = levels(192); // 630 ft at the scene's own vertical scale
const FT_PER_LEVEL = APEX_FT / ARCH_LEVELS;

function halfSpanCells(heightFt) {
  if (heightFt >= APEX_FT) return 0;
  const xFt = Math.acosh((A - heightFt) / B) / C;
  return (xFt * FT) / M_PER_CELL;
}

for (let z = 0; z < ARCH_LEVELS; z++) {
  const c0 = halfSpanCells(z * FT_PER_LEVEL);
  const c1 = halfSpanCells((z + 1) * FT_PER_LEVEL);
  // The cross-section tapers from 54 ft on a side at the springing to 17 ft at
  // the crown — under one cell at this grid, so the leg is drawn two to three
  // cells thick to stay solid at render size, padded on the outer face where
  // the curve runs vertical.
  const depth = z < ARCH_LEVELS * 0.5 ? 3 : 2;
  const pad = z < ARCH_LEVELS * 0.55 ? 1 : 0;
  for (const sign of [-1, 1]) {
    const yA = Math.round(ARCH_Y + sign * c0);
    const yB = Math.round(ARCH_Y + sign * c1);
    let lo = Math.min(yA, yB);
    let hi = Math.max(yA, yB);
    if (sign < 0) lo -= pad;
    else hi += pad;
    for (let y = lo; y <= hi; y++) span(y, ARCH_X, depth, z + 1, M_STAINLESS, z, L_ARCH);
  }
}
// The underground visitor centre, reading at grade as a low limestone kerb
box(MEMORIAL_X + 4, ARCH_Y + 6, MEMORIAL_X + 11, ARCH_Y + 9, 1, M_MONUMENT, L_GROUNDS);

// The grounds' curving walks, north and south of the Arch
for (let y = 0; y < H; y++) {
  const dy = Math.abs(y - ARCH_Y);
  if (dy < 10 || dy > 50) continue;
  const bulge = Math.round(11 * Math.sin((Math.PI * (dy - 10)) / 40));
  for (const x of [MEMORIAL_X + 9 + bulge, LEVEE_X - 9 - bulge]) {
    if (ground[y * W + x] === G_PARK && !occupied[y * W + x]) ground[y * W + x] = G_PLAZA;
  }
}

// ─────────────────────────── encode and write ───────────────────────────
function encodeGround(arr) {
  const letters = 'abcdefghijk';
  let out = '';
  let i = 0;
  while (i < arr.length) {
    const v = arr[i];
    let n = 1;
    while (i + n < arr.length && arr[i + n] === v) n++;
    out += (n > 1 ? String(n) : '') + letters[v];
    i += n;
  }
  return out;
}

spans.sort((a, b) => a[0] - b[0] || a[1] - b[1] || (a[5] ?? 0) - (b[5] ?? 0));

const landmarks = [
  {
    id: L_ARCH,
    slug: 'gateway-arch',
    name: 'Gateway Arch',
    shortName: 'Arch',
    subtitle: "1965 stainless-steel catenary on the riverfront · 630 ft, the nation's tallest monument",
    category: 'Iconic Landmark',
    height_ft: 630,
    lon: -90.18453,
    lat: 38.62457,
    address: '11 N 4th St, St. Louis',
    datasets: ['Overture Buildings', 'Historic Landmarks', 'City Parks'],
    gx: ARCH_X,
    gy: ARCH_Y,
    gz: ARCH_LEVELS
  },
  {
    id: L_EADS,
    slug: 'eads-bridge',
    name: 'Eads Bridge',
    shortName: 'Eads Bridge',
    subtitle: '1874 steel-arch road and rail crossing to East St. Louis, Illinois',
    category: 'River Crossing',
    height_ft: 85,
    lon: -90.182,
    lat: 38.62877,
    address: 'Eads Bridge · Mississippi River crossing',
    datasets: ['Overture Transportation', 'Historic Landmarks', 'Streets'],
    gx: BANK_X + 12,
    gy: EADS_Y,
    gz: EADS_DECK + 1
  },
  {
    id: L_LANDING,
    slug: 'lacledes-landing',
    name: "Laclede's Landing",
    shortName: 'Riverfront',
    subtitle: 'Cast-iron and brick warehouse district on the original 1764 riverfront',
    category: 'Waterfront',
    height_ft: 0,
    lon: -90.183,
    lat: 38.6305,
    address: "Laclede's Landing, St. Louis",
    datasets: ['Overture Buildings', 'Historic Districts', 'Floodplain'],
    gx: gx(-90.183),
    gy: gy(38.6305),
    gz: 4
  },
  {
    id: L_COURTHOUSE,
    slug: 'old-courthouse',
    name: 'Old Courthouse',
    shortName: 'Courthouse',
    subtitle: 'Greek Revival courthouse under a cast-iron dome; the Dred Scott case was tried here',
    category: 'Historic Landmark',
    height_ft: 192,
    lon: -90.189,
    lat: 38.62702,
    address: '11 N 4th St, St. Louis',
    datasets: ['Historic Landmarks', 'Parcels', 'Neighborhoods'],
    gx: CH_X,
    gy: CH_Y,
    gz: levels(58)
  },
  {
    id: L_GROUNDS,
    slug: 'gateway-arch-grounds',
    name: 'Gateway Arch park grounds',
    shortName: 'Arch grounds',
    subtitle: 'The 91-acre national park, its tulip-tree allées, the Gateway Mall and Kiener Plaza',
    category: 'Park',
    height_ft: 0,
    lon: -90.1855,
    lat: 38.6232,
    address: 'Gateway Arch National Park, St. Louis',
    datasets: ['City Parks', 'Overture Land', 'Neighborhoods'],
    gx: ARCH_X + 4,
    gy: ARCH_Y + 18,
    gz: 1
  },
  {
    id: L_BUSCH,
    slug: 'busch-stadium',
    name: 'Busch Stadium',
    shortName: 'Busch Stadium',
    subtitle: 'Ballpark of the St. Louis Cardinals, opened 2006, seating 44,494',
    category: 'Stadium',
    height_ft: 112,
    lon: -90.19314,
    lat: 38.62264,
    address: '700 Clark Ave, St. Louis',
    datasets: ['Overture Buildings', 'Parcels', 'Zoning'],
    gx: BUSCH_X,
    gy: BUSCH_Y,
    gz: levels(34)
  },
  {
    id: L_KIENER,
    slug: 'kiener-plaza',
    name: 'Kiener Plaza',
    shortName: 'Kiener Plaza',
    subtitle: 'Downtown lawn and fountain on the Gateway Mall axis, rebuilt in 2017',
    category: 'Park',
    height_ft: 0,
    lon: -90.1901,
    lat: 38.6274,
    address: '500 Chestnut St, St. Louis',
    datasets: ['City Parks', 'Overture Land', 'Neighborhoods'],
    gx: KIENER_X,
    gy: KIENER_Y,
    gz: 1
  },
  {
    id: L_CATHEDRAL,
    slug: 'old-cathedral',
    name: 'Basilica of St. Louis, King of France',
    shortName: 'Old Cathedral',
    subtitle: "The Old Cathedral, 1834 — the city's oldest building, left standing on the cleared riverfront",
    category: 'Historic Landmark',
    height_ft: 135,
    lon: -90.18775,
    lat: 38.62365,
    address: '209 Walnut St, St. Louis',
    datasets: ['Historic Landmarks', 'Parcels', 'City Parks'],
    gx: CATH_X,
    gy: CATH_Y,
    gz: levels(41)
  },
  {
    id: L_RIVER,
    slug: 'mississippi-river',
    name: 'Mississippi River',
    shortName: 'River',
    subtitle: 'The river the city was founded on, 1,500 ft wide at the Arch',
    category: 'Waterway',
    height_ft: 0,
    lon: -90.1775,
    lat: 38.6265,
    address: 'Mississippi River, St. Louis',
    datasets: ['Overture Water', 'Floodplain', 'Flood Controls'],
    gx: W - 10,
    gy: Math.round(H / 2),
    gz: 0
  },
  {
    id: L_METSQUARE,
    slug: 'one-metropolitan-square',
    name: 'One Metropolitan Square',
    shortName: 'Met Square',
    subtitle: "592 ft, 42 storeys — the tallest building in Missouri, and still shorter than the Arch",
    category: 'Office Tower',
    height_ft: 592,
    lon: -90.1899,
    lat: 38.6283,
    address: '211 N Broadway, St. Louis',
    datasets: ['Overture Buildings', 'Parcels', 'Zoning'],
    gx: gx(-90.1899),
    gy: gy(38.6283),
    gz: levels(180)
  }
];

const scene = {
  v: 1,
  w: W,
  h: H,
  zm: ZM,
  bbox: [Number(LON0.toFixed(5)), Number(LAT0.toFixed(5)), Number(LON1.toFixed(5)), Number(LAT1.toFixed(5))],
  waterLandmarkId: L_RIVER,
  parkLandmarkId: L_GROUNDS,
  sources: [
    'Downtown St. Louis riverfront diorama: a 1.5 km square on the Gateway Arch grounds, built by scripts/generate-hero-voxel.mjs.',
    'Named landmarks, the street grid and the river bank are placed from real coordinates; infill between them is procedural from a fixed seed.',
    'Gateway Arch centroid curve: y = 693.8597 - 68.7672 cosh(0.0100333 x) ft (Bureau of Public Roads).',
    'City of St. Louis Overture Buildings extract (overture-buildings)',
    'City of St. Louis Parcels (parcels)',
    'City of St. Louis Streets (streets)'
  ],
  ground: encodeGround(ground),
  spans,
  landmarks
};

const out = resolve(process.cwd(), 'public/data/stl_hero_voxel.json');
writeFileSync(out, `${JSON.stringify(scene)}\n`);
console.log(
  `wrote ${out}: ${W}x${H} cells, ${spans.length} spans, arch ${ARCH_LEVELS} levels, ` +
    `${(JSON.stringify(scene).length / 1024).toFixed(1)} KB`
);
