/**
 * 314maps — Real-Data St. Louis Isometric Pixel-Art Voxel Renderer
 * Zero-dependency Canvas2D integer 2:1 pixel-art rasterizer with Uint32 pixel-exact hitmap,
 * cast shadows, recessed riverfront shimmer, 4-way isometric rotation, live neighborhood lenses,
 * ¼-mile walk ring, activity beacon columns, and in-model tooltips.
 */

// Material palette: [top, left, right, rim, windowColor|null]
// St. Louis "Gateway Stainless" diorama palette, tuned to src/theme/variables.scss:
// red pressed brick (the city's defining material), glazed terracotta-gold commerce,
// Old Courthouse dome green for civic, Gateway Arch brushed stainless for the monument,
// graphite slate for industry, and river slate-blue glass downtown.
export const MATERIALS = {
  1:  ['#c06a5c', '#a04a3e', '#80342a', '#d89184', '#6b2820'], // St. Louis red pressed brick / Residential
  2:  ['#e9e3d6', '#d2cabb', '#b3ab9c', '#f7f3ea', '#8d8678'], // Limestone buff / Unclassified
  3:  ['#f1efe8', '#dcd8cd', '#bdb8ab', '#ffffff', '#8e897c'], // Monument limestone (Old Courthouse, Old Cathedral)
  4:  ['#d9a455', '#bd8634', '#966624', '#eec285', '#7a5218'], // Glazed terracotta & cream brick / Commercial
  5:  ['#c3c69c', '#a8ac7e', '#868a5e', '#d9dcba', null],      // Open land / turf (agricultural)
  6:  ['#cdd9df', '#aebdc6', '#8b9ba5', '#e8f0f4', '#5c7b8a'], // River-glass downtown tower
  7:  ['#cfa58c', '#b1846a', '#8e6450', '#e6c3ae', '#6f4531'], // Riverfront warehouse brick
  8:  ['#3f9f84', '#2a7a66', '#1b594b', '#6cc0a8', null],      // Old Courthouse dome green (copper patina)
  9:  ['#e9eef1', '#bcc7ce', '#93a1aa', '#ffffff', null],      // Gateway Arch brushed stainless steel
  10: ['#7f9c63', '#65814c', '#4a6337', '#9ab87d', null],      // Tulip-tree canopy (Arch grounds allées)
  11: ['#63855f', '#4b6b48', '#355134', '#80a37b', null],      // Bur oak deep canopy
  12: ['#4a6f80', '#2f5261', '#1f3b47', '#7ca4b4', null],      // Observation window band (Arch tram deck)
  // Live 1 km neighborhood materials (opus_neighborhood_3d_spec.md §7)
  13: ['#2f8872', '#1f6b5a', '#144d41', '#5bb49c', '#cfe9e0'], // Civic dome green (Government / Education / Assembly)
  14: ['#8c969b', '#6f797e', '#555e62', '#aeb7bb', '#3d4549'], // Industrial / Utility graphite slate
  15: ['#d47f4f', '#c96a3c', '#a1522c', '#e8a57e', null],      // Flood SFHA high ($sa-risk-2 + brick waterline band)
  16: ['#edcd84', '#e3bd63', '#bd9a47', '#f6e3b4', null],      // Flood moderate ($sa-risk-1)
  17: ['#e0e3e4', '#cfd3d5', '#b4babd', '#eff1f2', null],      // Muted stainless context
  18: ['#d1594a', '#a62f26', '#7e231c', '#ef8e7e', '#ffe0d8'], // Searched target address brick-red glow ($sa-danger)
  // Housing lens: a 4-step sequential construction-era ramp, oldest darkest. It runs
  // through the city's own building materials in the order St. Louis actually built
  // in them -- aged soft brick, red pressed brick, buff limestone-and-tan brick,
  // then the pale stainless-and-panel era -- so the ramp reads as age, not as alarm.
  19: ['#9c5240', '#7e3f30', '#612e22', '#bd7360', '#50241a'], // Pre-1900 aged soft brick
  20: ['#c08471', '#a26a59', '#835043', '#d9a492', '#6d3c30'], // 1900-1939 red pressed brick
  21: ['#d9bc93', '#bfa179', '#9c825e', '#efd7b3', '#7a6244'], // 1940-1979 buff brick & limestone
  22: ['#e4e7e6', '#cbd0cf', '#aeb4b3', '#f4f6f5', '#8d9493'], // 1980+ pale panel & stainless
  23: ['#7a5a63', '#5f454c', '#473339', '#9c7a84', '#3a262b'], // Vacant building (boarded, drained of colour)
};

// Ground tile colors: [top, altDither]
export const GROUND_COLORS = {
  0:  ['#e6e8e9', '#e1e4e5'], // Pale concrete block ground / lot
  1:  ['#d5d9db', '#d0d5d7'], // Quiet asphalt street grid
  2:  ['#dcdad1', '#d5d2c8'], // Granite civic plaza & cobblestone levee
  3:  ['#8ba36f', '#809964'], // Park lawn (Arch grounds, Kiener Plaza, Gateway Mall)
  4:  ['#4e6673', '#587180'], // Mississippi River slate-blue channel
  5:  ['#d8d9d4', '#d0d1cb'], // Bridge deck over water (Eads Bridge)
  // Live 1 km neighborhood ground & flood drape (opus_neighborhood_3d_spec.md §7 & #149)
  6:  ['#dfe0dc', '#d9dad5'], // Vacant / open space
  7:  ['#e6e8e9', '#e1e4e5'], // Unknown ground while parcels stream in
  8:  ['#8f2e22', '#7f2a1f'], // FEMA Floodway drape ($sa-risk-3)
  9:  ['#c96a3c', '#bb6034'], // FEMA 100-year SFHA drape ($sa-risk-2)
  10: ['#e3bd63', '#d7b058'], // FEMA 500-year / future moderate drape ($sa-risk-1)
  11: ['#c9bf96', '#c2b88d'], // Housing lens: vacant lot (dried-grass ochre, distinct from park lawn and paved lot)
};

// 4 cardinal isometric views
const VIEWS = [
  { id: 0, label: 'SE', short: 'SE' },
  { id: 1, label: 'SW', short: 'SW' },
  { id: 2, label: 'NW', short: 'NW' },
  { id: 3, label: 'NE', short: 'NE' },
];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function packABGR(r, g, b, a = 255) {
  return ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
}

function darkenRgb(rgb, factor) {
  return [
    Math.max(0, Math.round(rgb[0] * factor)),
    Math.max(0, Math.round(rgb[1] * factor)),
    Math.max(0, Math.round(rgb[2] * factor)),
  ];
}

function mixRgb(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function decodeGroundRLE(rle, total) {
  const out = new Uint8Array(total);
  let idx = 0;
  let count = 0;
  for (let i = 0; i < rle.length; i++) {
    const ch = rle.charCodeAt(i);
    if (ch >= 48 && ch <= 57) {
      count = count * 10 + (ch - 48);
    } else if (ch >= 97 && ch <= 107) {
      const val = ch - 97;
      const run = count > 0 ? count : 1;
      count = 0;
      const end = Math.min(total, idx + run);
      out.fill(val, idx, end);
      idx = end;
    }
  }
  return out;
}

export function decodeScene(data) {
  const W = data.w;
  const H = data.h;
  const ground = decodeGroundRLE(data.ground, W * H);
  const cols = new Array(W * H);
  const topZ = new Uint8Array(W * H);

  for (let i = 0; i < data.spans.length; i++) {
    const sp = data.spans[i];
    const y = sp[0];
    const x0 = sp[1];
    const run = sp[2];
    const z1 = sp[3];
    const mat = sp[4];
    const z0 = sp.length > 5 ? sp[5] : 0;
    const lid = sp.length > 6 ? sp[6] : 0;
    for (let dx = 0; dx < run; dx++) {
      const x = x0 + dx;
      if (x < 0 || x >= W || y < 0 || y >= H) continue;
      const idx = y * W + x;
      if (!cols[idx]) cols[idx] = [];
      cols[idx].push([z0, z1, mat, lid]);
      if (z1 > topZ[idx]) topZ[idx] = z1;
    }
  }

  for (let i = 0; i < cols.length; i++) {
    if (cols[i] && cols[i].length > 1) {
      cols[i].sort((a, b) => a[0] - b[0]);
    }
  }

  const landmarks = Array.isArray(data.landmarks) ? data.landmarks : [];
  const hasLandmarks = landmarks.length > 0;
  const groundLid = new Uint32Array(W * H);
  if (hasLandmarks) {
    const waterLmId = Number(data.waterLandmarkId) || landmarks.find(l => /water|resaca|laguna|bay/i.test(l.category || ''))?.id || 0;
    const parkLmId = Number(data.parkLandmarkId) || landmarks.find(l => /park|plaza|refuge/i.test(l.category || ''))?.id || 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = y * W + x;
        if (ground[idx] === 4 && waterLmId) {
          groundLid[idx] = waterLmId;
        } else if (ground[idx] === 3 && parkLmId) {
          groundLid[idx] = parkLmId;
        }
      }
    }
  }

  const landmarkById = new Map();
  for (const lm of landmarks) {
    landmarkById.set(lm.id, lm);
  }

  return { W, H, ground, groundLid, cols, topZ, landmarks, landmarkById };
}

function unrotate(rx, ry, W, H, angle) {
  if (angle === 0) return [rx, ry];
  if (angle === 1) return [W - 1 - ry, rx];
  if (angle === 2) return [W - 1 - rx, H - 1 - ry];
  return [ry, H - 1 - rx];
}

function rotateWorld(wx, wy, W, H, angle) {
  if (angle === 0) return [wx, wy];
  if (angle === 1) return [wy, W - 1 - wx];
  if (angle === 2) return [W - 1 - wx, H - 1 - wy];
  return [H - 1 - wy, wx];
}

function computeShadows(W, H, topZ, angle) {
  const shadow = new Uint8Array(W * H);
  for (let ry = 0; ry < H; ry++) {
    for (let rx = 0; rx < W; rx++) {
      const [wx, wy] = unrotate(rx, ry, W, H, angle);
      const idx = wy * W + wx;
      const h0 = topZ[idx];
      let inShadow = false;
      for (let step = 1; step <= 26; step++) {
        const sx = rx - step;
        const sy = ry - (step >> 2);
        if (sx < 0 || sy < 0 || sx >= W || sy >= H) break;
        const [swx, swy] = unrotate(sx, sy, W, H, angle);
        const sh = topZ[swy * W + swx];
        if (sh > h0 + step * 1.45) {
          inShadow = true;
          break;
        }
      }
      if (inShadow) shadow[idx] = 1;
    }
  }
  return shadow;
}

export function createVoxelScene(container, initialScene, options = {}) {
  let scene = initialScene;

  // Pixel-art isometric geometry constants (strict integers for 2:1 crispness)
  const DX = 4;
  const DY = 2;
  const DZ = 3;
  const PLINTH_H = 12;
  const PAD_X = 20;
  const PAD_TOP = 16;
  const PAD_BOT = 34;

  let currentAngle = options.angle ?? 1;
  let currentLens = options.lens || 'neighborhood';
  let hoveredLid = 0;
  let selectedLid = 0;
  let ringOverlay = options.ring || null; // { gx, gy, rCells }
  let targetBeacon = options.targetBeacon || null; // { gx, gy, z, label? }
  let activityColumns = options.activityColumns || [];
  let describeFn = typeof options.describe === 'function' ? options.describe : null;
  let reducedMotion =
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;

  // Dissolve / crossfade morph state
  let prevSnapshot = null;
  let morphStartMs = 0;
  const MORPH_DISSOLVE_MS = 250;
  const MORPH_FADE_MS = 120;

  // Pre-parse palette RGB arrays
  const matRgb = {};
  for (const [k, vals] of Object.entries(MATERIALS)) {
    matRgb[k] = {
      top: hexToRgb(vals[0]),
      left: hexToRgb(vals[1]),
      right: hexToRgb(vals[2]),
      rim: hexToRgb(vals[3]),
      win: vals[4] ? hexToRgb(vals[4]) : null,
    };
  }
  const gndRgb = {};
  for (const [k, vals] of Object.entries(GROUND_COLORS)) {
    gndRgb[k] = [hexToRgb(vals[0]), hexToRgb(vals[1])];
  }
  const floodWaterlineL = packABGR(...hexToRgb('#8f2e22'));
  const floodWaterlineR = packABGR(...hexToRgb('#742418'));

  // Build DOM shell inside container
  container.classList.add('sa-voxel-root');
  if (options.compact) container.classList.add('sa-voxel-compact');
  container.innerHTML = '';

  const stage = document.createElement('div');
  stage.className = 'sa-voxel-stage';
  stage.tabIndex = 0;

  const canvas = document.createElement('canvas');
  canvas.className = 'sa-voxel-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute(
    'aria-label',
    options.ariaLabel ||
      'Interactive isometric pixel-art diorama of downtown St. Louis featuring the Gateway Arch, Eads Bridge, and the Mississippi River'
  );
  stage.appendChild(canvas);

  const pinLayer = document.createElement('div');
  pinLayer.className = 'sa-voxel-pins';
  stage.appendChild(pinLayer);

  const tooltip = document.createElement('div');
  tooltip.className = 'sa-voxel-tooltip';
  tooltip.setAttribute('aria-live', 'polite');
  tooltip.hidden = true;
  stage.appendChild(tooltip);

  const hasInitialLandmarks = Boolean(scene.landmarks && scene.landmarks.length > 0);
  // Imperial, matching saPlainLanguage.js's formatDistance -- hand-converted
  // rather than imported, because this renderer is intentionally zero-dependency
  // (it is on the home page's critical render path) and these two spans (1.5 km,
  // 1 km) are fixed scene constants, not values computed from live data.
  const initialBadge = options.badgeText ?? (hasInitialLandmarks ? 'Downtown St. Louis · 0.9 mi real data' : '5/8 mi real data');
  const showPinsBtn = options.showPinsButton ?? hasInitialLandmarks;

  const controls = document.createElement('div');
  controls.className = 'sa-voxel-controls';
  if (options.showControls === false) {
    controls.hidden = true;
  }
  controls.innerHTML = `
    <span class="sa-voxel-badge">
      <span class="sa-voxel-dot" aria-hidden="true"></span>
      <span data-role="badge-text">${escapeHtml(initialBadge)}</span>
    </span>
    <div class="sa-voxel-actions">
      <button type="button" class="sa-voxel-btn" data-action="rotate" aria-label="Rotate view 90 degrees" title="Rotate isometric camera 90° ([ / ])">
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M13.5 8a5.5 5.5 0 1 1-1.35-3.62M13.5 2.5v2.75h-2.75" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <span data-role="angle-label">${VIEWS[currentAngle].short}</span>
      </button>
      <button type="button" class="sa-voxel-btn sa-voxel-btn-icon" data-action="pins" aria-pressed="true" title="Toggle landmark callouts"${showPinsBtn ? '' : ' hidden'}>
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M8 14s4.5-3.8 4.5-7.5a4.5 4.5 0 1 0-9 0C3.5 10.2 8 14 8 14Z" stroke="currentColor" stroke-width="1.5"/>
          <circle cx="8" cy="6.5" r="1.5" fill="currentColor"/>
        </svg>
      </button>
    </div>
  `;
  stage.appendChild(controls);
  container.appendChild(stage);

  let showPins = options.showPins !== false && hasInitialLandmarks;
  const badgeTextEl = controls.querySelector('[data-role="badge-text"]');
  const angleLabelEl = controls.querySelector('[data-role="angle-label"]');
  const pinsBtn = controls.querySelector('[data-action="pins"]');
  const rotateBtn = controls.querySelector('[data-action="rotate"]');

  // Offscreen static buffer + Uint32 hitmap + water pixel list
  let bufW = 0;
  let bufH = 0;
  let originX = 0;
  let originY = 0;
  const baseCanvas = document.createElement('canvas');
  const baseCtx = baseCanvas.getContext('2d');
  let hitMap = new Uint32Array(0);
  let waterPixels = [];
  let idBounds = new Map();

  function isoProject(rx, ry, z) {
    return [
      originX + (rx - ry) * DX,
      originY + (rx + ry) * DY - z * DZ,
    ];
  }

  function rasterizeStatic() {
    const { W, H } = scene;
    const hasLandmarks = Boolean(scene.landmarks && scene.landmarks.length > 0);
    const RW = currentAngle % 2 === 0 ? W : H;
    const RH = currentAngle % 2 === 0 ? H : W;

    let minRawY = 0;
    for (let ry = 0; ry < RH; ry++) {
      for (let rx = 0; rx < RW; rx++) {
        const [wx, wy] = unrotate(rx, ry, W, H, currentAngle);
        const z = scene.topZ[wy * W + wx];
        const py = (rx + ry) * DY - z * DZ;
        if (py < minRawY) minRawY = py;
      }
    }

    const rawBottom = (RW + RH - 2) * DY + PLINTH_H + 10;
    bufW = (RW + RH) * DX + PAD_X * 2;
    bufH = Math.ceil(rawBottom - minRawY) + PAD_TOP + PAD_BOT;
    originX = PAD_X + RH * DX;
    originY = PAD_TOP - minRawY;

    stage.style.aspectRatio = `${bufW} / ${bufH}`;
    baseCanvas.width = bufW;
    baseCanvas.height = bufH;
    canvas.width = bufW;
    canvas.height = bufH;

    if (!baseCtx) return;
    const imgData = baseCtx.createImageData(bufW, bufH);
    const buf32 = new Uint32Array(imgData.data.buffer);
    hitMap = new Uint32Array(bufW * bufH);
    waterPixels = [];
    idBounds = new Map();

    const shadowCol = packABGR(178, 186, 190, 85);
    const shadowColInner = packABGR(152, 162, 168, 115);

    const setPx = (x, y, col, lid = 0) => {
      if (x < 0 || x >= bufW || y < 0 || y >= bufH) return;
      const p = y * bufW + x;
      buf32[p] = col;
      if (lid > 0) {
        hitMap[p] = lid;
        let b = idBounds.get(lid);
        if (!b) {
          b = { minX: x, minY: y, maxX: x, maxY: y };
          idBounds.set(lid, b);
        } else {
          if (x < b.minX) b.minX = x;
          if (x > b.maxX) b.maxX = x;
          if (y < b.minY) b.minY = y;
          if (y > b.maxY) b.maxY = y;
        }
      } else if (lid === -1) {
        hitMap[p] = 0;
      }
    };

    const drawDiamond = (cx, topY, col, rimCol, lid = 0, trackWater = false, phase = 0) => {
      setPx(cx - 1, topY, rimCol || col, lid);
      setPx(cx, topY, rimCol || col, lid);
      for (let x = cx - 3; x <= cx + 2; x++) {
        const c = rimCol && (x === cx - 3 || x === cx - 2) ? rimCol : col;
        setPx(x, topY + 1, c, lid);
        if (trackWater && (x === cx - 1 || x === cx)) {
          waterPixels.push([x, topY + 1, phase]);
        }
      }
      for (let x = cx - 3; x <= cx + 2; x++) {
        setPx(x, topY + 2, col, lid);
        if (trackWater && x === cx) {
          waterPixels.push([x, topY + 2, phase + 7]);
        }
      }
      setPx(cx - 1, topY + 3, col, lid);
      setPx(cx, topY + 3, col, lid);
    };

    const drawPrism = (cx, baseY, z0, z1, matId, lid, isShadowed, wx, wy) => {
      const m = matRgb[matId] || matRgb[1];
      const topRgb = isShadowed ? darkenRgb(m.top, 0.87) : m.top;
      const leftRgb = isShadowed ? darkenRgb(m.left, 0.89) : m.left;
      const rightRgb = isShadowed ? darkenRgb(m.right, 0.90) : m.right;
      const rimRgb = isShadowed ? darkenRgb(m.rim, 0.88) : m.rim;

      const cTop = packABGR(topRgb[0], topRgb[1], topRgb[2]);
      const cLeft = packABGR(leftRgb[0], leftRgb[1], leftRgb[2]);
      const cRight = packABGR(rightRgb[0], rightRgb[1], rightRgb[2]);
      const cRim = packABGR(rimRgb[0], rimRgb[1], rimRgb[2]);
      const leftEdgeRgb = darkenRgb(leftRgb, 0.93);
      const rightEdgeRgb = darkenRgb(rightRgb, 0.90);
      const cLeftEdge = packABGR(leftEdgeRgb[0], leftEdgeRgb[1], leftEdgeRgb[2]);
      const cRightEdge = packABGR(rightEdgeRgb[0], rightEdgeRgb[1], rightEdgeRgb[2]);
      const cLeftBase = packABGR(...darkenRgb(leftRgb, 0.84));
      const cRightBase = packABGR(...darkenRgb(rightRgb, 0.84));
      const cWinL = m.win ? packABGR(...mixRgb(leftRgb, m.win, 0.55)) : cLeft;
      const cWinR = m.win ? packABGR(...mixRgb(rightRgb, m.win, 0.65)) : cRight;

      const hPx = (z1 - z0) * DZ;
      const topY = baseY - z1 * DZ;
      const isTallTower = z1 - z0 >= 6 && m.win !== null;
      const isFloodHigh = matId === 15 && z0 === 0;

      const leftCols = [[-4, 2], [-3, 2], [-2, 3], [-1, 3]];
      const rightCols = [[0, 3], [1, 3], [2, 2], [3, 2]];

      for (let ci = 0; ci < 4; ci++) {
        const [ox, yOff] = leftCols[ci];
        const px = cx + ox;
        for (let dy = 0; dy < hPx; dy++) {
          let col = ci === 0 ? cLeftEdge : cLeft;
          if (isFloodHigh && dy >= hPx - DZ) col = floodWaterlineL;
          else if (z0 === 0 && dy >= hPx - 2) col = cLeftBase;
          else if (isTallTower && dy >= 2 && dy < hPx - 2 && dy % 3 === 1 && (ci === 1 || ci === 2)) {
            if (((wx + wy + (dy >> 1)) & 3) !== 0) col = cWinL;
          }
          setPx(px, topY + yOff + dy, col, lid);
        }
      }

      for (let ci = 0; ci < 4; ci++) {
        const [ox, yOff] = rightCols[ci];
        const px = cx + ox;
        for (let dy = 0; dy < hPx; dy++) {
          let col = ci === 0 ? cRightEdge : cRight;
          if (isFloodHigh && dy >= hPx - DZ) col = floodWaterlineR;
          else if (z0 === 0 && dy >= hPx - 2) col = cRightBase;
          else if (isTallTower && dy >= 2 && dy < hPx - 2 && dy % 3 === 1 && (ci === 1 || ci === 2)) {
            if (((wx * 3 + wy + (dy >> 1)) & 3) !== 0) col = cWinR;
          }
          setPx(px, topY + yOff + dy, col, lid);
        }
      }

      setPx(cx - 1, topY, cRim, lid);
      setPx(cx, topY, cRim, lid);
      for (let x = cx - 3; x <= cx + 2; x++) {
        setPx(x, topY + 1, x <= cx - 2 ? cRim : cTop, lid);
      }
      for (let x = cx - 4; x <= cx + 3; x++) {
        setPx(x, topY + 2, x === cx - 4 ? cRim : cTop, lid);
      }
      for (let x = cx - 2; x <= cx + 1; x++) {
        setPx(x, topY + 3, cTop, lid);
      }
    };

    const drawTree = (cx, baseY, z1, matId, lid, isShadowed, wx, wy) => {
      const m = matRgb[matId] || matRgb[10];
      const topRgb = isShadowed ? darkenRgb(m.top, 0.86) : m.top;
      const leftRgb = isShadowed ? darkenRgb(m.left, 0.88) : m.left;
      const rightRgb = isShadowed ? darkenRgb(m.right, 0.88) : m.right;
      const rimRgb = isShadowed ? darkenRgb(m.rim, 0.88) : m.rim;
      const cTop = packABGR(...topRgb);
      const cLeft = packABGR(...leftRgb);
      const cRight = packABGR(...rightRgb);
      const cRim = packABGR(...rimRgb);
      const cTrunk = packABGR(126, 102, 80);
      const cShad = packABGR(130, 146, 128, 170);

      setPx(cx - 1, baseY + 2, cShad, lid);
      setPx(cx, baseY + 2, cShad, lid);
      setPx(cx + 1, baseY + 2, cShad, lid);
      setPx(cx - 1, baseY + 1, cTrunk, lid);
      setPx(cx, baseY + 1, cTrunk, lid);

      const tall = z1 >= 2;
      const cy = baseY - (tall ? 5 : 3);
      setPx(cx - 1, cy - 2, cRim, lid);
      setPx(cx, cy - 2, cTop, lid);
      setPx(cx - 2, cy - 1, cRim, lid);
      setPx(cx - 1, cy - 1, cTop, lid);
      setPx(cx, cy - 1, cTop, lid);
      setPx(cx + 1, cy - 1, cLeft, lid);
      setPx(cx - 3, cy, cLeft, lid);
      setPx(cx - 2, cy, cTop, lid);
      setPx(cx - 1, cy, cLeft, lid);
      setPx(cx, cy, cLeft, lid);
      setPx(cx + 1, cy, cRight, lid);
      setPx(cx + 2, cy, cRight, lid);
      setPx(cx - 2, cy + 1, cLeft, lid);
      setPx(cx - 1, cy + 1, cLeft, lid);
      setPx(cx, cy + 1, cRight, lid);
      setPx(cx + 1, cy + 1, cRight, lid);
      if (tall) {
        setPx(cx - 2, cy + 2, cLeft, lid);
        setPx(cx - 1, cy + 2, cRight, lid);
        setPx(cx, cy + 2, cRight, lid);
        setPx(cx + 1, cy + 2, cRight, lid);
        if ((wx + wy) % 2 === 0) {
          setPx(cx - 1, cy - 3, cRim, lid);
          setPx(cx, cy - 3, cTop, lid);
        }
      }
    };

    // 1. Soft ground drop-shadow under plinth
    for (let rx = 0; rx < RW; rx++) {
      for (let ry = 0; ry < RH; ry++) {
        if (rx === RW - 1 || ry === RH - 1) {
          const [sx, sy] = isoProject(rx, ry, 0);
          for (let ox = -3; ox <= 3; ox++) {
            setPx(sx + ox, sy + PLINTH_H + 5, shadowCol, 0);
            setPx(sx + ox, sy + PLINTH_H + 6, shadowColInner, 0);
          }
        }
      }
    }

    // Skip sun shadows in Flood lens so the risk ramp drape reads cleanly (§9.6)
    const shadows = currentLens === 'flood' ? null : computeShadows(W, H, scene.topZ, currentAngle);

    // 2. Painter's order back-to-front
    // Plinth: a stainless edge with a brick-red datum line.
    const cPlinthL = packABGR(214, 218, 220);
    const cPlinthR = packABGR(188, 194, 197);
    const cPlinthAccentL = packABGR(166, 47, 38);
    const cPlinthAccentR = packABGR(132, 36, 29);
    const cPlinthBaseL = packABGR(176, 183, 186);
    const cPlinthBaseR = packABGR(150, 157, 161);
    // Channel wall under the recessed water: a deep river cut, not a sand bar.
    const cBankL = packABGR(92, 104, 110);
    const cBankR = packABGR(70, 81, 87);

    for (let sum = 0; sum <= RW + RH - 2; sum++) {
      const rxMin = Math.max(0, sum - (RH - 1));
      const rxMax = Math.min(RW - 1, sum);
      for (let rx = rxMin; rx <= rxMax; rx++) {
        const ry = sum - rx;
        const [wx, wy] = unrotate(rx, ry, W, H, currentAngle);
        const idx = wy * W + wx;
        const gType = scene.ground[idx];
        const gLid = scene.groundLid ? scene.groundLid[idx] : 0;
        const isShad = shadows ? shadows[idx] === 1 : false;
        const [sx, sy] = isoProject(rx, ry, 0);

        const gPair = gndRgb[gType] || gndRgb[0];
        let gRgb = ((wx + wy) & 1) === 0 ? gPair[0] : gPair[1];
        if (isShad && gType !== 4 && gType < 8) {
          gRgb = darkenRgb(gRgb, 0.89);
        }
        const gCol = packABGR(gRgb[0], gRgb[1], gRgb[2]);

        if (gType === 4) {
          for (let ox = -3; ox <= -1; ox++) {
            setPx(sx + ox, sy + 1, cBankL, gLid);
            setPx(sx + ox, sy + 2, cBankL, gLid);
          }
          for (let ox = 0; ox <= 2; ox++) {
            setPx(sx + ox, sy + 1, cBankR, gLid);
            setPx(sx + ox, sy + 2, cBankR, gLid);
          }
          const wPhase = (wx * 13 + wy * 7) & 31;
          drawDiamond(sx, sy + 2, gCol, null, gLid, true, wPhase);
        } else if (gType === 5) {
          const cBrRim = packABGR(248, 243, 234);
          drawDiamond(sx, sy, gCol, cBrRim, hasLandmarks ? 9 : gLid, false, 0);
        } else {
          drawDiamond(sx, sy, gCol, null, gLid, false, 0);
        }

        if (ry === RH - 1) {
          for (let ci = 0; ci < 4; ci++) {
            const ox = -4 + ci;
            const yOff = ci < 2 ? 2 : 3;
            for (let dy = 0; dy < PLINTH_H; dy++) {
              let col = cPlinthL;
              if (dy === PLINTH_H - 3) col = cPlinthAccentL;
              else if (dy >= PLINTH_H - 2) col = cPlinthBaseL;
              setPx(sx + ox, sy + yOff + dy, col, -1);
            }
          }
        }
        if (rx === RW - 1) {
          for (let ci = 0; ci < 4; ci++) {
            const ox = ci;
            const yOff = ci < 2 ? 3 : 2;
            for (let dy = 0; dy < PLINTH_H; dy++) {
              let col = cPlinthR;
              if (dy === PLINTH_H - 3) col = cPlinthAccentR;
              else if (dy >= PLINTH_H - 2) col = cPlinthBaseR;
              setPx(sx + ox, sy + yOff + dy, col, -1);
            }
          }
        }

        const segs = scene.cols[idx];
        if (segs) {
          for (let s = 0; s < segs.length; s++) {
            const [z0, z1, mat, lid] = segs[s];
            if (mat === 10 || mat === 11) {
              drawTree(sx, sy, z1, mat, lid, isShad, wx, wy);
            } else {
              drawPrism(sx, sy, z0, z1, mat, lid, isShad && z1 < 8, wx, wy);
            }
          }
        }
      }
    }

    baseCtx.putImageData(imgData, 0, 0);
    renderPins();
    drawFrame(typeof performance !== 'undefined' ? performance.now() : 0);
  }

  // Flagship pins (downtown St. Louis diorama mode only)
  const PIN_IDS = [1, 2, 3, 4, 5, 6, 9];
  const LABELED_DESKTOP = new Set([1, 2, 3, 9]);
  const LABELED_COMPACT = new Set([1, 2, 9]);
  const pinEls = new Map();

  function renderPins() {
    pinLayer.innerHTML = '';
    pinEls.clear();
    if (!showPins || !scene.landmarkById || scene.landmarkById.size === 0) return;

    const { W, H } = scene;
    const labeledSet = options.compact ? LABELED_COMPACT : LABELED_DESKTOP;
    for (const id of PIN_IDS) {
      const lm = scene.landmarkById.get(id);
      if (!lm) continue;
      const [rx, ry] = rotateWorld(lm.gx, lm.gy, W, H, currentAngle);
      const [sx, sy] = isoProject(rx, ry, lm.gz + 1);
      const pctX = Math.max(8, Math.min(92, (sx / bufW) * 100));
      const pctY = Math.max(7, Math.min(88, (sy / bufH) * 100));

      const isLabeled = labeledSet.has(id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = isLabeled ? 'sa-voxel-pin' : 'sa-voxel-pin is-dot-only';
      if (isLabeled && pctX > 74) btn.classList.add('is-right-edge');
      if (isLabeled && pctX < 20) btn.classList.add('is-left-edge');
      if (id === 1 || id === 2 || id === 5) btn.classList.add('is-terracotta');
      if (id === 9 || id === 3 || id === 4) btn.classList.add('is-teal');
      btn.style.left = `${pctX.toFixed(2)}%`;
      btn.style.top = `${pctY.toFixed(2)}%`;
      btn.dataset.lid = String(id);
      const shortName = lm.shortName || lm.name;
      btn.setAttribute('aria-label', lm.name);
      btn.innerHTML = `<span class="sa-voxel-pin-dot"></span><span class="sa-voxel-pin-label">${escapeHtml(shortName)}</span>`;
      btn.addEventListener('mouseenter', () => setHover(id));
      btn.addEventListener('mouseleave', () => setHover(0));
      btn.addEventListener('click', e => {
        e.stopPropagation();
        selectEntity(id);
      });
      pinLayer.appendChild(btn);
      pinEls.set(id, btn);
    }
    syncPinStates();
  }

  function syncPinStates() {
    const active = selectedLid || hoveredLid;
    for (const [id, el] of pinEls.entries()) {
      el.classList.toggle('is-active', id === active);
      el.classList.toggle('is-dim', active > 0 && id !== active);
      el.classList.toggle('is-hidden-by-tooltip', selectedLid > 0 && id === selectedLid);
    }
  }

  const ctx = canvas.getContext('2d');
  if (ctx) ctx.imageSmoothingEnabled = false;

  function drawSilhouetteOutline(activeLid, strokeColor) {
    const b = idBounds.get(activeLid);
    if (!b || !ctx) return;
    const padX0 = Math.max(1, b.minX - 1);
    const padX1 = Math.min(bufW - 2, b.maxX + 1);
    const padY0 = Math.max(1, b.minY - 1);
    const padY1 = Math.min(bufH - 2, b.maxY + 1);
    ctx.fillStyle = strokeColor;
    for (let py = padY0; py <= padY1; py++) {
      const row = py * bufW;
      for (let px = padX0; px <= padX1; px++) {
        if (hitMap[row + px] === activeLid) {
          if (
            hitMap[row + px - 1] !== activeLid ||
            hitMap[row + px + 1] !== activeLid ||
            hitMap[row - bufW + px] !== activeLid ||
            hitMap[row + bufW + px] !== activeLid
          ) {
            ctx.fillRect(px, py, 1, 1);
          }
        }
      }
    }
  }

  function drawWalkRing() {
    if (!ringOverlay || !ctx) return;
    const { gx, gy, rCells } = ringOverlay;
    if (!(rCells > 2)) return;
    const { W, H } = scene;
    const steps = Math.max(72, Math.round(rCells * 7));
    ctx.fillStyle = 'rgba(168, 66, 32, 0.72)';
    for (let i = 0; i < steps; i++) {
      // Dithered dashed cadence on ground cells
      if ((i & 3) === 3) continue;
      const theta = (i / steps) * Math.PI * 2;
      const wx = gx + Math.cos(theta) * rCells;
      const wy = gy + Math.sin(theta) * rCells;
      if (wx < 1 || wy < 1 || wx >= W - 1 || wy >= H - 1) continue;
      const [rx, ry] = rotateWorld(wx, wy, W, H, currentAngle);
      const [sx, sy] = isoProject(rx, ry, 0);
      ctx.fillRect(Math.round(sx) - 1, Math.round(sy) + 1, 2, 1);
    }
  }

  function drawActivityColumnsOverlay() {
    if (!activityColumns || activityColumns.length === 0 || !ctx) return;
    const { W, H } = scene;
    const projected = activityColumns.map(col => {
      const [rx, ry] = rotateWorld(col.gx, col.gy, W, H, currentAngle);
      return { col, rx, ry, depth: rx + ry };
    });
    projected.sort((a, b) => a.depth - b.depth);

    for (const { col, rx, ry } of projected) {
      const idx = Math.floor(col.gy) * W + Math.floor(col.gx);
      const baseZ = idx >= 0 && idx < scene.topZ.length ? scene.topZ[idx] : 0;
      const [sx, sy] = isoProject(rx, ry, baseZ);
      const px = Math.round(sx);
      const py = Math.round(sy);
      const hPx = Math.max(6, col.levels * DZ);
      const alpha = col.dimmed ? 0.22 : 0.94;

      ctx.save();
      ctx.globalAlpha = alpha;
      // 1-cell crisp pixel column (4px wide: 2px lit left, 2px shaded right)
      ctx.fillStyle = col.color;
      ctx.fillRect(px - 2, py - hPx, 2, hPx);
      ctx.fillStyle = col.highlighted ? col.color : 'rgba(20, 24, 26, 0.25)';
      ctx.fillRect(px, py - hPx, 2, hPx);
      if (!col.highlighted) {
        ctx.fillStyle = col.color;
        ctx.globalAlpha = alpha * 0.78;
        ctx.fillRect(px, py - hPx, 2, hPx);
      }
      // Cap pixel
      ctx.globalAlpha = alpha;
      ctx.fillStyle = col.highlighted ? '#ffffff' : (col.capColor || '#ffffff');
      ctx.fillRect(px - 2, py - hPx - 2, 4, 2);
      if (col.highlighted) {
        ctx.strokeStyle = '#8f2e22';
        ctx.lineWidth = 1;
        ctx.strokeRect(px - 3.5, py - hPx - 3.5, 7, hPx + 5);
      }
      ctx.restore();
    }
  }

  function drawTargetBeaconOverlay(timeMs) {
    if (!targetBeacon || !ctx) return;
    const { W, H } = scene;
    const [rx, ry] = rotateWorld(targetBeacon.gx, targetBeacon.gy, W, H, currentAngle);
    const zTop = Math.max(targetBeacon.z || 0, 2);
    const [sx, sy] = isoProject(rx, ry, zTop);
    const px = Math.round(sx);
    const py = Math.round(sy);

    // Subtle pulsing outline on target building silhouette
    if (scene.targetLid > 0) {
      const pulse = reducedMotion ? 0.85 : 0.55 + 0.45 * Math.sin(timeMs / 340);
      drawSilhouetteOutline(scene.targetLid, `rgba(166, 47, 38, ${pulse.toFixed(2)})`);
    }

    // Brick-red address beacon stem + diamond head
    const bob = reducedMotion ? 0 : Math.round(Math.sin(timeMs / 380) * 1.5);
    const headY = py - 14 + bob;
    ctx.fillStyle = 'rgba(30, 36, 38, 0.32)';
    ctx.fillRect(px - 2, py + 1, 4, 2);
    ctx.fillStyle = '#742418';
    ctx.fillRect(px, headY + 6, 1, Math.max(4, py - (headY + 6) + 1));

    // Pixel pin head
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(px - 4, headY - 1, 9, 8);
    ctx.fillStyle = '#a62f26';
    ctx.fillRect(px - 3, headY, 7, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(px - 1, headY + 2, 3, 2);
  }

  function drawFrame(timeMs) {
    if (!ctx || !bufW || !bufH) return;
    ctx.clearRect(0, 0, bufW, bufH);

    // Handle optional morph transition from previous scene snapshot
    if (prevSnapshot && morphStartMs > 0) {
      const dur = reducedMotion ? MORPH_FADE_MS : MORPH_DISSOLVE_MS;
      const elapsed = timeMs - morphStartMs;
      const t = Math.max(0, Math.min(1, elapsed / dur));
      if (t >= 1) {
        prevSnapshot = null;
        morphStartMs = 0;
        ctx.drawImage(baseCanvas, 0, 0);
      } else if (reducedMotion) {
        ctx.drawImage(prevSnapshot, 0, 0, bufW, bufH);
        ctx.save();
        ctx.globalAlpha = t;
        ctx.drawImage(baseCanvas, 0, 0);
        ctx.restore();
      } else {
        // Staggered radial reveal from center of the tile
        ctx.drawImage(prevSnapshot, 0, 0, bufW, bufH);
        const cx = bufW / 2;
        const cy = bufH / 2;
        const maxR = Math.hypot(cx, cy);
        const revealR = maxR * (t * (2 - t));
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, revealR, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(baseCanvas, 0, 0);
        ctx.restore();
      }
    } else {
      ctx.drawImage(baseCanvas, 0, 0);
    }

    // 1. River/creek pixel shimmer (paused if reducedMotion)
    const tick = reducedMotion ? 0 : Math.floor(timeMs / 260);
    ctx.fillStyle = 'rgba(138, 212, 214, 0.55)';
    for (let i = 0; i < waterPixels.length; i++) {
      const wp = waterPixels[i];
      const wave = (wp[2] + tick) & 15;
      if (wave === 0 || wave === 1) {
        ctx.fillRect(wp[0], wp[1], 2, 1);
      } else if (wave === 8) {
        ctx.fillStyle = 'rgba(72, 152, 156, 0.45)';
        ctx.fillRect(wp[0], wp[1], 1, 1);
        ctx.fillStyle = 'rgba(138, 212, 214, 0.55)';
      }
    }

    // 2. ¼-mile walk ring overlay (Neighborhood & Activity lenses)
    if (ringOverlay) {
      drawWalkRing();
    }

    // 3. Activity lens columns
    if (currentLens === 'activity' && activityColumns.length > 0) {
      drawActivityColumnsOverlay();
    }

    // 4. Target address beacon
    if (targetBeacon) {
      drawTargetBeaconOverlay(timeMs);
    }

    // 5. Crisp 1px pixel silhouette highlight on hovered or selected entity
    const activeLid = selectedLid || hoveredLid;
    if (activeLid > 0) {
      const isWater = activeLid === 9 && Boolean(scene.landmarkById?.has(9));
      drawSilhouetteOutline(activeLid, isWater ? '#8fc3d6' : '#c05a3f');
    }
  }

  function updateTooltip() {
    const activeId = selectedLid || hoveredLid;
    if (!activeId) {
      tooltip.hidden = true;
      return;
    }

    let info = null;
    let anchorGx = null;
    let anchorGy = null;
    let anchorGz = 2;
    let exploreLandmark = null;

    if (describeFn) {
      info = describeFn(activeId);
      if (info) {
        anchorGx = info.gx;
        anchorGy = info.gy;
        anchorGz = info.gz ?? 2;
      }
    } else if (scene.landmarkById) {
      const lm = scene.landmarkById.get(activeId);
      if (lm) {
        exploreLandmark = lm;
        info = {
          category: lm.category,
          stat: lm.height_ft > 0 ? `${lm.height_ft} ft` : '',
          title: lm.name,
          subtitle: lm.subtitle,
          chips: lm.datasets || [],
          address: lm.address,
          showExplore: true
        };
        anchorGx = lm.gx;
        anchorGy = lm.gy;
        anchorGz = lm.gz + 2;
      }
    }

    if (!info) {
      tooltip.hidden = true;
      return;
    }

    const statHtml = info.stat ? `<span class="sa-voxel-tt-stat">${escapeHtml(info.stat)}</span>` : '';
    const chipsHtml = (info.chips || [])
      .map(d => `<span class="sa-voxel-tt-chip">${escapeHtml(d)}</span>`)
      .join('');
    const footHtml =
      info.address || info.showExplore
        ? `<div class="sa-voxel-tt-foot">
             <span class="sa-voxel-tt-addr">${escapeHtml(info.address || '')}</span>
             ${info.showExplore ? '<button type="button" class="sa-voxel-tt-cta" data-action="explore">Explore area &rarr;</button>' : ''}
           </div>`
        : '';

    tooltip.innerHTML = `
      <div class="sa-voxel-tt-top">
        <span class="sa-voxel-tt-cat">${escapeHtml(info.category || 'Building')}</span>
        ${statHtml}
      </div>
      <div class="sa-voxel-tt-title">${escapeHtml(info.title)}</div>
      ${info.subtitle ? `<div class="sa-voxel-tt-sub">${escapeHtml(info.subtitle)}</div>` : ''}
      ${chipsHtml ? `<div class="sa-voxel-tt-chips">${chipsHtml}</div>` : ''}
      ${footHtml}
    `;

    // Determine screen anchor either from world coords or silhouette bounds
    let pctX = 50;
    let pctY = 50;
    const { W, H } = scene;
    if (Number.isFinite(anchorGx) && Number.isFinite(anchorGy)) {
      const [rx, ry] = rotateWorld(anchorGx, anchorGy, W, H, currentAngle);
      const [sx, sy] = isoProject(rx, ry, anchorGz);
      pctX = (sx / bufW) * 100;
      pctY = (sy / bufH) * 100;
    } else {
      const b = idBounds.get(activeId);
      if (b) {
        pctX = (((b.minX + b.maxX) / 2) / bufW) * 100;
        pctY = (b.minY / bufH) * 100;
      }
    }

    tooltip.hidden = false;

    // On narrow viewports (<520px stage width), dock tooltip cleanly inside bottom frame so it never overflows left/right
    const stageWidth = stage.getBoundingClientRect().width || 600;
    if (stageWidth < 520) {
      tooltip.classList.remove('align-right', 'align-bottom');
      tooltip.style.left = '8px';
      tooltip.style.right = '8px';
      tooltip.style.top = 'auto';
      tooltip.style.bottom = '46px';
      tooltip.style.width = 'auto';
      tooltip.style.transform = 'none';
    } else {
      tooltip.style.right = '';
      tooltip.style.bottom = '';
      tooltip.style.width = '';
      tooltip.style.transform = '';
      tooltip.classList.toggle('align-right', pctX > 52);
      tooltip.classList.toggle('align-bottom', pctY < 38);
      const clampedX = Math.max(12, Math.min(86, pctX));
      const clampedY = Math.max(12, Math.min(72, pctY));
      tooltip.style.left = `${clampedX}%`;
      tooltip.style.top = `${clampedY}%`;
    }

    const cta = tooltip.querySelector('[data-action="explore"]');
    if (cta && exploreLandmark) {
      cta.addEventListener('click', e => {
        e.stopPropagation();
        if (typeof options.onExploreLandmark === 'function') {
          options.onExploreLandmark(exploreLandmark);
        }
      });
    }
  }

  function setHover(lid) {
    if (hoveredLid === lid) return;
    hoveredLid = lid;
    canvas.style.cursor = lid > 0 ? 'pointer' : 'default';
    syncPinStates();
    if (!selectedLid) updateTooltip();
    drawFrame(typeof performance !== 'undefined' ? performance.now() : 0);
  }

  function selectEntity(lid) {
    selectedLid = selectedLid === lid ? 0 : lid;
    syncPinStates();
    updateTooltip();
    drawFrame(typeof performance !== 'undefined' ? performance.now() : 0);
    if (typeof options.onSelect === 'function') {
      options.onSelect(selectedLid);
    }
  }

  function canvasCoordsFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return [-1, -1];
    const px = Math.floor(((e.clientX - rect.left) / rect.width) * bufW);
    const py = Math.floor(((e.clientY - rect.top) / rect.height) * bufH);
    return [px, py];
  }

  function hitTest(px, py) {
    if (px < 0 || px >= bufW || py < 0 || py >= bufH) return 0;
    let found = hitMap[py * bufW + px];
    if (!found) {
      for (let dy = -2; dy <= 2 && !found; dy++) {
        for (let dx = -2; dx <= 2 && !found; dx++) {
          const nx = px + dx;
          const ny = py + dy;
          if (nx >= 0 && nx < bufW && ny >= 0 && ny < bufH) {
            const v = hitMap[ny * bufW + nx];
            if (v > 0) found = v;
          }
        }
      }
    }
    return found;
  }

  // Pointer interaction + touch horizontal swipe rotation
  let touchStartX = null;
  let touchStartY = null;

  function onPointerMove(e) {
    const [px, py] = canvasCoordsFromEvent(e);
    if (px >= 0 && px < bufW && py >= 0 && py < bufH) {
      setHover(hitTest(px, py));
    }

    if (!reducedMotion && e.pointerType !== 'touch') {
      const rect = stage.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        canvas.style.transform = `translate3d(${(-nx * 5).toFixed(1)}px, ${(-ny * 3.5).toFixed(1)}px, 0)`;
        pinLayer.style.transform = `translate3d(${(-nx * 5).toFixed(1)}px, ${(-ny * 3.5).toFixed(1)}px, 0)`;
      }
    }
  }

  function onPointerLeave() {
    setHover(0);
    canvas.style.transform = '';
    pinLayer.style.transform = '';
  }

  function onClick(e) {
    const [px, py] = canvasCoordsFromEvent(e);
    if (px >= 0 && px < bufW && py >= 0 && py < bufH) {
      const lid = hitTest(px, py) || hoveredLid;
      if (lid > 0) {
        selectEntity(lid);
      } else if (selectedLid) {
        selectEntity(0);
      }
    }
  }

  function onTouchStart(e) {
    if (e.touches.length !== 1) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }

  function onTouchEnd(e) {
    if (touchStartX === null || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    touchStartX = null;
    touchStartY = null;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      rotate(dx > 0 ? 1 : -1);
    }
  }

  function onKeyDown(e) {
    if (e.key === '[') {
      e.preventDefault();
      rotate(-1);
    } else if (e.key === ']') {
      e.preventDefault();
      rotate(1);
    } else if (e.key === 'Escape' && selectedLid) {
      selectEntity(0);
    }
  }

  function rotate(delta = 1) {
    currentAngle = (((currentAngle + delta) % 4) + 4) % 4;
    if (angleLabelEl) angleLabelEl.textContent = VIEWS[currentAngle].short;
    rasterizeStatic();
    if (selectedLid) updateTooltip();
    if (typeof options.onRotate === 'function') {
      options.onRotate(currentAngle);
    }
  }

  rotateBtn?.addEventListener('click', () => rotate(1));
  pinsBtn?.addEventListener('click', () => {
    showPins = !showPins;
    pinsBtn.setAttribute('aria-pressed', showPins ? 'true' : 'false');
    renderPins();
  });

  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('click', onClick);
  canvas.addEventListener('touchstart', onTouchStart, { passive: true });
  canvas.addEventListener('touchend', onTouchEnd, { passive: true });
  stage.addEventListener('keydown', onKeyDown);

  // Animation loop (~6fps shimmer / pulse, or 60fps during 250ms morph).
  // Automatically pauses when hidden, scrolled offscreen, or idle (no water/beacon/morph).
  let rafId = 0;
  let lastDraw = 0;
  let destroyed = false;
  let isVisible = true;
  let isDocHidden = typeof document !== 'undefined' && Boolean(document.hidden);

  function needsAnimation() {
    const inMorph = Boolean(prevSnapshot && morphStartMs > 0);
    if (inMorph) return true;
    if (reducedMotion) return false;
    return waterPixels.length > 0 || Boolean(targetBeacon);
  }

  function syncRaf() {
    if (destroyed) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      return;
    }
    const shouldRun = isVisible && !isDocHidden && needsAnimation();
    if (shouldRun && !rafId) {
      rafId = requestAnimationFrame(loop);
    } else if (!shouldRun && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function loop(ts) {
    if (destroyed || !isVisible || isDocHidden || !needsAnimation()) {
      rafId = 0;
      return;
    }
    const inMorph = Boolean(prevSnapshot && morphStartMs > 0);
    if (inMorph) {
      drawFrame(ts);
      lastDraw = ts;
      if (needsAnimation() && isVisible && !isDocHidden && !destroyed) {
        rafId = requestAnimationFrame(loop);
      } else {
        rafId = 0;
      }
      return;
    }
    if (ts - lastDraw >= 140) {
      drawFrame(ts);
      lastDraw = ts;
    }
    rafId = requestAnimationFrame(loop);
  }

  function onVisibilityChange() {
    isDocHidden = typeof document !== 'undefined' && Boolean(document.hidden);
    syncRaf();
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  let io = null;
  if (typeof IntersectionObserver !== 'undefined') {
    io = new IntersectionObserver(
      entries => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        isVisible = entry.isIntersecting;
        syncRaf();
      },
      { threshold: 0.01 }
    );
    io.observe(stage);
  }

  rasterizeStatic();
  syncRaf();

  return {
    setScene(
      newScene,
      {
        morph = false,
        describe = undefined,
        showPinsButton = undefined,
        lens = undefined,
        ring = undefined,
        targetBeacon: nextBeacon = undefined,
        activityColumns: nextCols = undefined
      } = {}
    ) {
      if (morph && bufW > 0 && bufH > 0) {
        const snap = document.createElement('canvas');
        snap.width = bufW;
        snap.height = bufH;
        const sctx = snap.getContext('2d');
        if (sctx) {
          sctx.drawImage(baseCanvas, 0, 0);
          prevSnapshot = snap;
          morphStartMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        }
      }
      scene = newScene;
      if (lens !== undefined) {
        currentLens = lens || 'neighborhood';
      }
      if (ring !== undefined) {
        ringOverlay = ring || null;
      }
      if (nextBeacon !== undefined) {
        targetBeacon = nextBeacon || null;
      }
      if (nextCols !== undefined) {
        activityColumns = Array.isArray(nextCols) ? nextCols : [];
      }
      if (describe !== undefined) {
        describeFn = typeof describe === 'function' ? describe : null;
      }
      const hasLm = Boolean(scene.landmarks && scene.landmarks.length > 0);
      if (showPinsButton !== undefined) {
        if (pinsBtn) pinsBtn.hidden = !showPinsButton;
      } else if (pinsBtn) {
        pinsBtn.hidden = !hasLm;
      }
      if (!hasLm) {
        showPins = false;
      }
      hoveredLid = 0;
      selectedLid = 0;
      tooltip.hidden = true;
      rasterizeStatic();
      syncRaf();
    },
    setLens(lens) {
      const next = lens || 'neighborhood';
      const changed = next !== currentLens;
      currentLens = next;
      if (changed) {
        rasterizeStatic();
      } else {
        drawFrame(typeof performance !== 'undefined' ? performance.now() : 0);
      }
      syncRaf();
    },
    setRing(ring) {
      ringOverlay = ring || null;
      drawFrame(typeof performance !== 'undefined' ? performance.now() : 0);
    },
    setTargetBeacon(beacon) {
      targetBeacon = beacon || null;
      drawFrame(typeof performance !== 'undefined' ? performance.now() : 0);
      syncRaf();
    },
    setActivityColumns(cols) {
      activityColumns = Array.isArray(cols) ? cols : [];
      drawFrame(typeof performance !== 'undefined' ? performance.now() : 0);
    },
    setBadge(text) {
      if (badgeTextEl) badgeTextEl.textContent = String(text || '');
    },
    setAriaLabel(text) {
      if (text) canvas.setAttribute('aria-label', String(text));
    },
    setAngle(a) {
      currentAngle = ((a % 4) + 4) % 4;
      if (angleLabelEl) angleLabelEl.textContent = VIEWS[currentAngle].short;
      rasterizeStatic();
      if (selectedLid) updateTooltip();
    },
    rotate,
    getAngle() {
      return currentAngle;
    },
    getHitAt(px, py) {
      return hitTest(px, py);
    },
    selectLandmark(id) {
      selectedLid = id || 0;
      syncPinStates();
      updateTooltip();
      drawFrame(typeof performance !== 'undefined' ? performance.now() : 0);
    },
    setShowPins(flag) {
      showPins = Boolean(flag);
      if (pinsBtn) pinsBtn.setAttribute('aria-pressed', showPins ? 'true' : 'false');
      renderPins();
    },
    destroy() {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      if (io) {
        io.disconnect();
        io = null;
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('click', onClick);
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchend', onTouchEnd);
      stage.removeEventListener('keydown', onKeyDown);
    },
  };
}

let sharedDowntownPromise = null;

export function loadDowntownDiorama() {
  if (!sharedDowntownPromise) {
    const base = import.meta.env.BASE_URL || '/';
    sharedDowntownPromise = fetch(`${base.replace(/\/+$/, '')}/data/stl_hero_voxel.json`)
      .then(res => (res.ok ? res.json() : null))
      .catch(() => null);
  }
  return sharedDowntownPromise;
}

export function clearDowntownDioramaCache() {
  sharedDowntownPromise = null;
}

export function createSaVoxelDiorama(container, rawData, options = {}) {
  return createVoxelScene(container, decodeScene(rawData), options);
}
