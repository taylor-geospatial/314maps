// 100% client-side Address/Neighborhood Report Exporter (5 templates × PPTX & PDF).
// Dynamically imports pptxgenjs and jspdf ONLY when the user clicks Export (0 initial bundle bloat).

import homeConfig from '../../config/home.config.js';
import {
  buildTakeaway,
  callTypePlain,
  floodPlain,
  humanCase,
  RISK_COLORS,
  soilPlain,
  stationPlain,
  stormSurgePlain,
  zoningPlain
} from './saPlainLanguage';
import {
  DEFAULT_CATALOG_BASE,
  DEFAULT_REPORT_TEMPLATE,
  DPS_SEX_OFFENDER_URL,
  enrichReportData,
  getReportTemplate,
  IMAGERY_CATALOG_LINKS,
  REPORT_TEMPLATES,
  TEMPLATE_SOURCE_IDS
} from './saReportEnrich';
import { buildShareUrl } from './saShareUrl';

export {
  DEFAULT_REPORT_TEMPLATE,
  DPS_SEX_OFFENDER_URL,
  IMAGERY_CATALOG_LINKS,
  REPORT_TEMPLATES,
  getReportTemplate
};

// Mirrors the Gateway Stainless tokens in src/theme/variables.scss so exported
// PDF and PPTX reports match the site chrome. Keep in sync.
export const BRAND = {
  canvas: '#F2F4F5',
  paper: '#FFFFFF',
  sand: '#E8EBEC',
  line: '#C7CED1',
  lineStrong: '#5F6A6F',
  ink: '#141A1D',
  inkSoft: '#313C41',
  muted: '#48545A',
  clay: '#15577B',
  clayDark: '#0F3F5C',
  clayTint: '#E4EEF3',
  teal: '#16695A',
  tealDark: '#0E4D42',
  tealTint: '#E4F0EC',
  risk: [RISK_COLORS[0], RISK_COLORS[1], RISK_COLORS[2], RISK_COLORS[3]],
  riskUnknown: RISK_COLORS.unknown,
  footer: '956maps.com · Built by Isaac Corley · isaac.earth',
  contact: 'Isaac Corley · isaac.earth'
};

export const ESRI_BASE_TILE_URL =
  'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}';
export const ESRI_REF_TILE_URL =
  'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}';

const FALLBACK_SOURCE_TITLES = {
  'cameron-cad-parcels-2026': 'Cameron County Appraisal District (CCAD) Parcels (2026)',
  'fema-nfhl-flood-zones': 'FEMA National Flood Hazard Layer (incl. Zone VE)',
  'fema-nfhl-bfe': 'FEMA Base Flood Elevation (BFE) Lines',
  'noaa-slosh-storm-surge': 'NOAA SLOSH Hurricane Storm Surge (Cat 1, 3 & 5)',
  'noaa-slr-inundation': 'NOAA / USGS Coastal Sea Level Rise Inundation (1–10 ft)',
  'txdot-cameron-evacuation-routes': 'TxDOT Hurricane Evacuation Routes',
  'usda-ssurgo-soils': 'USDA NRCS SSURGO Soils (TX061)',
  'cob-zoning-districts': 'City of Brownsville Zoning Districts',
  'harlingen-zoning': 'City of Harlingen Zoning Districts',
  'spi-zoning': 'City of South Padre Island Zoning',
  'la-feria-zoning': 'City of La Feria Zoning Districts',
  'cameron-cities-2026': 'Cameron County Incorporated Municipalities (19 Cities incl. Starbase)',
  'census-starbase-boundary-2026': 'City of Starbase Official Census Boundary (2026)',
  'cameron-commissioner-precincts': 'Cameron County Commissioner Precincts',
  'tea-cameron-school-districts-2026': 'TEA Independent School Districts (2026)',
  'census-tiger-cameron-zctas': 'U.S. Census 2020 ZIP Code Tabulation Areas (ZCTAs)',
  'tx-oag-colonias-2020': 'Texas OAG / TWDB Colonias Boundaries',
  'census-acs5-cameron-2024': 'U.S. Census ACS 5-Year Demographics & Income (2024)',
  'cdc-places-cameron-2025': 'CDC PLACES 2025 Tract Health Outcomes',
  'usa-structures-buildings': 'FEMA / ORNL USA Structures Building Footprints',
  'hud-safmr-cameron-2026': 'HUD FY2026 Small Area Fair Market Rents',
  'fcc-bdc-cameron-h3': 'FCC Broadband Data Collection (H3-8)',
  'tea-cameron-schools': 'TEA Public & Charter Campuses with 2025 A–F Ratings',
  'usgs-cameron-lidar-dem': 'USGS 3DEP Coastal LiDAR Bare-Earth DEM (5m)',
  'naip-cameron-2024': 'USDA 2024 NAIP Aerial Imagery Mosaic',
  'naip-starbase-boca-chica-2024': 'USDA 2024 60cm Starbase & SPI Aerial Mosaic',
  'usda-cropland-2024': 'USDA 2024 Cropland Data Layer (30m)',
  'usace-nld-levees': 'USACE National Levee Database — Lower Rio Grande Levees',
  'usgs-geologic-atlas': 'USGS Geologic Atlas of Texas (1:250K)',
  'nhdplus-waterbodies': 'USGS NHDPlus Waterbodies & Resacas',
  'usgs-wbd-watersheds': 'USGS WBD HUC-12 Subwatersheds',
  'usfws-nwi-wetlands': 'USFWS National Wetlands Inventory (NWI)',
  'usfws-critical-habitat': 'USFWS Endangered Species Critical Habitat',
  'usfws-wildlife-refuges': 'USFWS National Wildlife Refuges (Laguna Atascosa & LRGV)',
  'tceq-lpst-sites': 'TCEQ Leaking Petroleum Storage Tank (LPST) Sites',
  'rrc-oil-gas-wells': 'Texas RRC Oil & Gas Wells',
  'usda-snap-cameron-retailers': 'USDA SNAP-Authorized Food Retailers',
  'cameron-municipal-crime-rates-2025': 'Cameron County Municipal & County Crime Rates (2025)',
  'fbi-nibrs-cameron-incidents': 'FBI NIBRS Reported Crime Incidents (31 Agencies)',
  'tcole-cameron-traffic-stops': 'TCOLE Motor Vehicle Traffic Stops',
  'tx-oag-cameron-officer-shootings': 'Texas OAG Officer-Involved Shootings',
  'tx-oag-cameron-custodial-deaths': 'Texas OAG Custodial Deaths Report',
  'rgvmpo-collisions-severity': 'RGVMPO / TxDOT Traffic Collisions by Severity',
  'cameron-fire-ems-stations': 'Cameron County Fire & EMS Stations',
  'cameron-hospitals': 'Cameron County Hospitals & Acute Care Centers',
  'cameron-police-stations': 'Cameron County Police & Law Enforcement Facilities'
};

export function slugifyPlace(label) {
  const slug = String(label || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/, '');
  return slug || 'cameron-county';
}

export function buildReportFilename(label, format, templateId = DEFAULT_REPORT_TEMPLATE) {
  const ext = format === 'pdf' ? 'pdf' : 'pptx';
  const slug = slugifyPlace(label);
  const tpl = getReportTemplate(templateId);
  if (tpl.id === DEFAULT_REPORT_TEMPLATE) {
    return `956maps-${slug}.${ext}`;
  }
  return `956maps-${slug}-${tpl.id}.${ext}`;
}

export function pdfSafeText(input) {
  return String(input ?? '')
    .replace(/\u2014/g, ' - ')
    .replace(/\u2013/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u00BC/g, '1/4')
    .replace(/\u00BD/g, '1/2')
    .replace(/\u00BE/g, '3/4')
    .replace(/\u2192/g, '->')
    .replace(/\u2197/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\u00B0\u00B7]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatCurrency(amount, compact = false) {
  if (!Number.isFinite(amount) || amount <= 0) return '';
  if (compact) {
    if (amount >= 1e9) return `$${(amount / 1e9).toFixed(1)}B`;
    if (amount >= 1e6) return `$${(amount / 1e6).toFixed(1)}M`;
    if (amount >= 1e3) return `$${Math.round(amount / 1e3).toLocaleString('en-US')}K`;
  }
  return `$${Math.round(amount).toLocaleString('en-US')}`;
}

function formatDateLabel(date) {
  const d = date instanceof Date ? date : new Date(date || Date.now());
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

function formatCoords(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return '';
  return `${lat.toFixed(4)}° N, ${Math.abs(lon).toFixed(4)}° W`;
}

function formatActivityBlock(raw, fallbackWindow, includeValuation = false) {
  if (!raw || !raw.total) return null;
  const items = (raw.items || [])
    .filter(it => it && it.n > 0)
    .slice(0, 4)
    .map(it => ({
      label: callTypePlain(it.label),
      n: Number(it.n)
    }));
  const other = Number(raw.other || 0);
  const valuationLabel = includeValuation && Number(raw.valuation) > 0
    ? `${formatCurrency(Number(raw.valuation), true)} valuation`
    : '';
  return {
    total: Number(raw.total),
    windowLabel: raw.windowLabel || fallbackWindow,
    valuationLabel,
    items,
    other
  };
}

function buildCivicDirectory(briefing) {
  const b = briefing || {};
  const muniVal = b.municipality
    ? humanCase(b.municipality)
    : 'Unincorporated Cameron County';
  const pct = b.commissionerPrecinct || b.councilDistrict;
  const precinctVal = pct
    ? `Precinct ${pct.number}${pct.name ? ` (${humanCase(pct.name)})` : ''}`
    : 'Cameron County Commissioners Court';
  const schoolVal = b.schoolDistrict?.name ? humanCase(b.schoolDistrict.name) : 'Not mapped';
  const coloniaVal = b.colonia?.name
    ? `${humanCase(b.colonia.name)}${b.colonia.classification ? ` (${b.colonia.classification})` : ''}`
    : (b.neighborhoods?.length > 0 ? humanCase(b.neighborhoods[0].name) : 'Not inside a designated colonia');
  const zipParts = [];
  if (b.zip) zipParts.push(String(b.zip));
  if (b.zipPop > 0) zipParts.push(`Pop. ${Number(b.zipPop).toLocaleString('en-US')}`);
  const zipVal = zipParts.length > 0 ? zipParts.join(' · ') : 'Not mapped';

  let tractVal = 'Not mapped';
  if (b.equityTract?.name) {
    const tractNum = b.equityTract.name.replace(/^census\s+tract\s+/i, '');
    const inc = Number(b.equityTract.medianIncome);
    tractVal = Number.isFinite(inc) && inc > 0
      ? `Tract ${tractNum} · $${Math.round(inc).toLocaleString('en-US')} median income`
      : `Tract ${tractNum}`;
  }

  const lawVal = b.municipality
    ? `${humanCase(b.municipality)} PD / Cameron County Sheriff`
    : 'Cameron County Sheriff’s Office (CCSO)';
  const fireVal = b.nearestFireStation?.name
    ? `${stationPlain(b.nearestFireStation.name)} (${b.nearestFireStation.miles} mi)`
    : 'Not mapped';
  const hospVal = b.nearestHospital?.name
    ? `${humanCase(b.nearestHospital.name)} (${b.nearestHospital.miles} mi)`
    : 'Not mapped';
  const evacVal = b.stormSurge?.category
    ? `Surge ${b.stormSurge.category} · US 77 / I-69E, I-2, or SH 100`
    : 'US 77 / I-69E & I-2 corridors';

  return [
    { label: 'Municipality / Jurisdiction', value: muniVal },
    { label: 'Commissioner Precinct', value: precinctVal },
    { label: 'School District (ISD)', value: schoolVal },
    { label: 'Colonia / Community', value: coloniaVal },
    { label: 'ZIP Code (ZCTA)', value: zipVal },
    { label: 'Census Tract & Income', value: tractVal },
    { label: 'Law Enforcement Agency', value: lawVal },
    { label: 'Nearest Fire Station', value: fireVal },
    { label: 'Nearest Hospital / EMS', value: hospVal },
    { label: 'Hurricane Evacuation', value: evacVal }
  ];
}

function buildSourcesList(templateId, entries = []) {
  const ids = TEMPLATE_SOURCE_IDS[templateId] || TEMPLATE_SOURCE_IDS.overview;
  const byId = new Map((entries || []).filter(e => e?.id).map(e => [e.id, e]));
  return ids.map(id => {
    const entry = byId.get(id);
    let updated = '';
    if (entry?.updated) {
      const d = new Date(entry.updated);
      if (!Number.isNaN(d.getTime())) {
        updated = d.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          timeZone: 'UTC'
        });
      }
    }
    return {
      id,
      title: entry?.title || FALLBACK_SOURCE_TITLES[id] || humanCase(id.replace(/-/g, ' ')),
      updated
    };
  });
}

export function buildReportModel({
  location,
  briefing = null,
  nb3dReady = null,
  entries = [],
  shareUrl = '',
  lens = 'neighborhood',
  templateId = DEFAULT_REPORT_TEMPLATE,
  extras = {},
  generatedAt = new Date()
} = {}) {
  const template = getReportTemplate(templateId);
  const lat = Number(location?.lat);
  const lon = Number(location?.lon);
  const placeLabel = String(location?.label || 'Cameron County Location').trim();
  const b = briefing || {};

  const metaParts = [];
  if (b.municipality) metaParts.push(humanCase(b.municipality));
  else if (b.neighborhoods?.[0]?.name) metaParts.push(humanCase(b.neighborhoods[0].name));
  if (b.zip) metaParts.push(`ZIP ${b.zip}`);
  const pct = b.commissionerPrecinct || b.councilDistrict;
  if (pct) {
    const rep = pct.name ? ` (${humanCase(pct.name)})` : '';
    metaParts.push(`Precinct ${pct.number}${rep}`);
  }
  if (b.schoolDistrict?.name) metaParts.push(humanCase(b.schoolDistrict.name));
  const metaSubtitle = metaParts.length > 0
    ? metaParts.join(' · ')
    : (location?.subtitle || 'Cameron County & South Texas');

  const rawTakeaway = (b.stage || 0) >= 1 ? buildTakeaway(b, nb3dReady) : '';
  const takeaway = rawTakeaway
    || `Civic snapshot and spatial risk briefing for ${placeLabel}, queried from Cameron County & South Texas open data.`;

  const flood = b.floodZone
    ? floodPlain(b.floodZone.zone, b.floodZone.subtype, b.floodZone.highRisk ? 'T' : '')
    : floodPlain('');
  const stormSurge = stormSurgePlain(b.stormSurge || b.aquiferZone || '');
  const aquifer = stormSurge;
  const soil = b.soilType
    ? soilPlain({
        name: b.soilType.name,
        hydroGroup: b.soilType.hydroGroup,
        drainage: b.soilType.drainage,
        lep: b.soilType.lep
      })
    : soilPlain(null);

  const parsedZoning = b.zoning?.zoning
    ? zoningPlain(b.zoning.zoning, {
        baseDescription: b.zoning.baseDescription || '',
        specDistrict: b.zoning.specDistrict || '',
        municipality: b.zoning.municipality || ''
      })
    : null;
  const zoning = parsedZoning
    ? {
        code: parsedZoning.base?.code || b.zoning.zoning,
        name: parsedZoning.base?.name || b.zoning.zoning,
        meaning: parsedZoning.base?.meaning || b.zoning.baseDescription || '',
        overlays: (parsedZoning.overlays || []).filter(o => o && o.code !== 'AHOD')
      }
    : {
        code: 'N/A',
        name: 'Unincorporated / unmapped zoning',
        meaning: 'No municipal zoning polygon covers this spot; Cameron County subdivision and coastal rules apply.',
        overlays: []
      };

  const calls311 = formatActivityBlock(b.nearby311, 'last 12 months', false);
  const permits = formatActivityBlock(b.nearbyPermits, 'last 12 months', true);
  const police = formatActivityBlock(b.recentPoliceCalls, 'last 7 days', false);
  const isSuburban = (nb3dReady?.coverage || b.coverage) === 'suburban';
  const subRaw = location?.subtitle || '';
  const suburbanCity = b.municipality || (subRaw && !/brownsville/i.test(subRaw)
    ? subRaw.split(',')[0].trim()
    : placeLabel);

  const fallbackOrigin = `${String(homeConfig.siteUrl || 'https://956maps.com').replace(/\/+$/, '')}/`;
  const canonicalUrl = shareUrl
    && !/github\.com/i.test(shareUrl)
    && !/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?/i.test(shareUrl)
    ? shareUrl
    : buildShareUrl(fallbackOrigin, { lat, lon, label: placeLabel }, lens);

  return {
    template,
    templateId: template.id,
    placeLabel,
    lat,
    lon,
    coordsText: formatCoords(lat, lon),
    generatedDate: formatDateLabel(generatedAt),
    shareUrl: canonicalUrl,
    metaSubtitle,
    takeaway,
    risks: { flood, stormSurge, aquifer, soil },
    zoning,
    civicDirectory: buildCivicDirectory(b),
    activity: {
      isSuburban,
      suburbanCity,
      calls311,
      permits,
      police,
      hasAny: Boolean(calls311 || permits || police)
    },
    extras: extras || {},
    sources: buildSourcesList(template.id, entries)
  };
}

// ------------------------------------------------------------------ 2D Context Map Plot

export function lonLatToWorldPx(lon, lat, zoom) {
  const scale = 256 * 2 ** zoom;
  const x = ((lon + 180) / 360) * scale;
  const clamped = Math.max(-85.0511, Math.min(85.0511, lat));
  const rad = (clamped * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * scale;
  return { x, y };
}

export function metersPerPixelAt(lat, zoom) {
  return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
}

export function computeScaleBar(lat, zoom, maxPx = 150) {
  const mpp = metersPerPixelAt(lat, zoom);
  const candidates = [
    { meters: 400, label: '¼ mi · 400 m' },
    { meters: 200, label: '200 m · 656 ft' },
    { meters: 100, label: '100 m · 328 ft' },
    { meters: 500, label: '500 m' }
  ];
  for (const c of candidates) {
    const px = c.meters / mpp;
    if (px >= 56 && px <= maxPx) {
      return { px: Math.round(px), label: c.label, meters: c.meters };
    }
  }
  const meters = 400;
  return { px: Math.max(48, Math.min(maxPx, Math.round(meters / mpp))), label: '¼ mi · 400 m', meters };
}

function defaultLoadTileImage(url, timeoutMs = 3000) {
  return new Promise(resolve => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let done = false;
    const finish = val => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(val);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = url;
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawFallbackSurveyGrid(ctx, width, height, lat, lon) {
  ctx.fillStyle = '#F4EFE6';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#E4DDD0';
  ctx.lineWidth = 1;
  const step = 48;
  for (let x = (width / 2) % step; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = (height / 2) % step; y < height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  ctx.strokeStyle = '#D5CCBC';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, height / 2);
  ctx.lineTo(width, height / 2);
  ctx.moveTo(width / 2, 0);
  ctx.lineTo(width / 2, height);
  ctx.stroke();

  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    ctx.fillStyle = '#8C8474';
    ctx.font = '600 11px "Public Sans", -apple-system, sans-serif';
    ctx.fillText(formatCoords(lat, lon), 14, 24);
  }
}

export async function renderContextMapPlot({
  lat,
  lon,
  label = 'Selected location',
  radiusM = 400,
  width = 800,
  height = 520,
  zoom = 15,
  loadTile = defaultLoadTileImage
} = {}) {
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const safeLat = Number.isFinite(Number(lat)) ? Number(lat) : 29.426;
  const safeLon = Number.isFinite(Number(lon)) ? Number(lon) : -98.4861;
  const center = lonLatToWorldPx(safeLon, safeLat, zoom);
  const topLeftX = center.x - width / 2;
  const topLeftY = center.y - height / 2;

  const minTx = Math.floor(topLeftX / 256);
  const maxTx = Math.floor((topLeftX + width) / 256);
  const minTy = Math.floor(topLeftY / 256);
  const maxTy = Math.floor((topLeftY + height) / 256);
  const maxTileIdx = 2 ** zoom;

  const tileJobs = [];
  for (let ty = minTy; ty <= maxTy; ty++) {
    if (ty < 0 || ty >= maxTileIdx) continue;
    for (let tx = minTx; tx <= maxTx; tx++) {
      const wrappedTx = ((tx % maxTileIdx) + maxTileIdx) % maxTileIdx;
      const dx = Math.round(tx * 256 - topLeftX);
      const dy = Math.round(ty * 256 - topLeftY);
      const baseUrl = ESRI_BASE_TILE_URL
        .replace('{z}', String(zoom))
        .replace('{y}', String(ty))
        .replace('{x}', String(wrappedTx));
      const refUrl = ESRI_REF_TILE_URL
        .replace('{z}', String(zoom))
        .replace('{y}', String(ty))
        .replace('{x}', String(wrappedTx));
      tileJobs.push(
        Promise.all([loadTile(baseUrl), loadTile(refUrl)]).then(([baseImg, refImg]) => ({
          dx,
          dy,
          baseImg,
          refImg
        }))
      );
    }
  }

  const loaded = await Promise.all(tileJobs);
  const baseTiles = loaded.filter(t => Boolean(t.baseImg));
  let usedFallback = baseTiles.length === 0;

  if (usedFallback) {
    drawFallbackSurveyGrid(ctx, width, height, safeLat, safeLon);
  }
  else {
    ctx.fillStyle = '#F2EFEA';
    ctx.fillRect(0, 0, width, height);
    for (const tile of loaded) {
      if (tile.baseImg) {
        try {
          ctx.drawImage(tile.baseImg, tile.dx, tile.dy, 256, 256);
        }
        catch {
          // Skip tainted or invalid tile cleanly
        }
      }
    }
    for (const tile of loaded) {
      if (tile.refImg) {
        try {
          ctx.drawImage(tile.refImg, tile.dx, tile.dy, 256, 256);
        }
        catch {
          // Skip invalid reference tile
        }
      }
    }
  }

function drawContextMapOverlays(ctx, { width, height, safeLat, zoom, radiusM, label, usedFallback }) {
  const cx = width / 2;
  const cy = height / 2;
  const mpp = metersPerPixelAt(safeLat, zoom);
  const radiusPx = Math.max(36, Math.min(Math.min(width, height) * 0.42, radiusM / mpp));

  // 1/4-mile dashed terracotta radius ring
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(168, 66, 32, 0.09)';
  ctx.fill();
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = BRAND.clay;
  ctx.stroke();
  ctx.restore();

  // Radius badge on bottom edge of ring
  const ringText = radiusM === 400 ? '¼ mi (400 m)' : `${radiusM} m radius`;
  ctx.save();
  ctx.font = '600 11px "Public Sans", -apple-system, sans-serif';
  const ringTw = ctx.measureText(ringText).width;
  const ringBx = cx - (ringTw + 14) / 2;
  const ringBy = cy + radiusPx - 10;
  drawRoundedRect(ctx, ringBx, ringBy, ringTw + 14, 20, 10);
  ctx.fillStyle = 'rgba(247, 244, 238, 0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(168, 66, 32, 0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = BRAND.clayDark;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ringText, cx, ringBy + 10.5);
  ctx.restore();

  // Center terracotta address pin
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 13, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(168, 66, 32, 0.22)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
  ctx.fillStyle = BRAND.clay;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 2.3, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  // Place name callout pill above pin
  const shortLabel = label.length > 38 ? `${label.slice(0, 35)}…` : label;
  ctx.save();
  ctx.font = '700 13px "Public Sans", -apple-system, sans-serif';
  const lblW = Math.min(width - 40, ctx.measureText(shortLabel).width + 22);
  const lblH = 26;
  const lblX = Math.max(12, Math.min(width - lblW - 12, cx - lblW / 2));
  const lblY = Math.max(12, cy - 42);
  drawRoundedRect(ctx, lblX, lblY, lblW, lblH, 7);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.shadowColor = 'rgba(30, 36, 38, 0.14)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = BRAND.line;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = BRAND.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(shortLabel, lblX + lblW / 2, lblY + lblH / 2 + 0.5, lblW - 14);
  ctx.restore();

  // North arrow (top-right)
  ctx.save();
  const nx = width - 34;
  const ny = 34;
  drawRoundedRect(ctx, nx - 18, ny - 18, 36, 36, 8);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fill();
  ctx.strokeStyle = BRAND.line;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = BRAND.clay;
  ctx.beginPath();
  ctx.moveTo(nx, ny - 11);
  ctx.lineTo(nx + 5, ny + 1);
  ctx.lineTo(nx, ny - 2);
  ctx.lineTo(nx - 5, ny + 1);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = BRAND.ink;
  ctx.font = '700 10px "Public Sans", -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', nx, ny + 9);
  ctx.restore();

  // Scale bar (bottom-left)
  const scale = computeScaleBar(safeLat, zoom, 150);
  ctx.save();
  const sbPad = 10;
  const sbW = Math.max(scale.px + sbPad * 2, 118);
  const sbH = 30;
  const sbX = 14;
  const sbY = height - sbH - 14;
  drawRoundedRect(ctx, sbX, sbY, sbW, sbH, 6);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fill();
  ctx.strokeStyle = BRAND.line;
  ctx.lineWidth = 1;
  ctx.stroke();

  const barX = sbX + sbPad;
  const barY = sbY + 21;
  ctx.strokeStyle = BRAND.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(barX, barY - 4);
  ctx.lineTo(barX, barY);
  ctx.lineTo(barX + scale.px, barY);
  ctx.lineTo(barX + scale.px, barY - 4);
  ctx.stroke();

  ctx.fillStyle = BRAND.inkSoft;
  ctx.font = '600 10.5px "Public Sans", -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(scale.label, barX, sbY + 13);
  ctx.restore();

  // Subtle © Esri map credit (bottom-right)
  ctx.save();
  const creditText = usedFallback ? '956maps · Survey grid' : '© Esri · World Light Gray';
  ctx.font = '500 10.5px "Public Sans", -apple-system, sans-serif';
  const cw = ctx.measureText(creditText).width + 14;
  const ch = 20;
  const cxPos = width - cw - 12;
  const cyPos = height - ch - 12;
  drawRoundedRect(ctx, cxPos, cyPos, cw, ch, 5);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.fill();
  ctx.fillStyle = BRAND.muted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(creditText, cxPos + cw / 2, cyPos + ch / 2 + 0.5);
  ctx.restore();

  // Crisp outer border
  ctx.strokeStyle = BRAND.line;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);
}

  drawContextMapOverlays(ctx, { width, height, safeLat, zoom, radiusM, label, usedFallback });

  let dataUrl = '';
  try {
    dataUrl = canvas.toDataURL('image/png');
  }
  catch {
    // Canvas origin-clean flag is sticky once tainted; allocate a brand-new canvas for fallback.
    usedFallback = true;
    const clean = document.createElement('canvas');
    clean.width = width;
    clean.height = height;
    const cleanCtx = clean.getContext('2d');
    if (cleanCtx) {
      drawFallbackSurveyGrid(cleanCtx, width, height, safeLat, safeLon);
      drawContextMapOverlays(cleanCtx, { width, height, safeLat, zoom, radiusM, label, usedFallback: true });
      dataUrl = clean.toDataURL('image/png');
    }
  }

  return {
    dataUrl,
    width,
    height,
    tilesLoaded: baseTiles.length,
    usedFallback
  };
}

// ------------------------------------------------------------------ 3D Canvas Capture

export function renderFallback3dPlaceholder({ label = 'Cameron County', coordsText = '' } = {}) {
  if (typeof document === 'undefined') return null;
  const width = 800;
  const height = 520;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = BRAND.canvas;
  ctx.fillRect(0, 0, width, height);

  // Subtle isometric diamond motif
  ctx.strokeStyle = '#DFD7C8';
  ctx.lineWidth = 1.2;
  const cx = width / 2;
  const cy = height / 2 - 14;
  for (let i = -4; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * 36 - 160, cy + i * 18 + 80);
    ctx.lineTo(cx + i * 36 + 160, cy + i * 18 - 80);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx + i * 36 - 160, cy - i * 18 - 80);
    ctx.lineTo(cx + i * 36 + 160, cy - i * 18 + 80);
    ctx.stroke();
  }

  // Center terracotta plinth icon
  ctx.fillStyle = BRAND.clay;
  ctx.beginPath();
  ctx.arc(cx, cy, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  ctx.fillStyle = BRAND.ink;
  ctx.font = '700 18px "Public Sans", -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('1 km 3D Neighborhood Model', cx, cy + 96);

  ctx.fillStyle = BRAND.muted;
  ctx.font = '500 13px "Public Sans", -apple-system, sans-serif';
  ctx.fillText(`${label}${coordsText ? ` · ${coordsText}` : ''}`, cx, cy + 120);
  ctx.fillText('Interactive 3D view available live on 956maps', cx, cy + 142);

  ctx.strokeStyle = BRAND.line;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  return {
    dataUrl: canvas.toDataURL('image/png'),
    width,
    height,
    isLive: false,
    isFallback: true,
    lens: 'neighborhood',
    summary: ''
  };
}

export function captureNeighborhood3dCanvas(source, {
  preferredLens = null,
  label = '',
  coordsText = ''
} = {}) {
  // Already-captured snapshot object
  if (source && typeof source.dataUrl === 'string' && source.dataUrl.startsWith('data:image/')) {
    return source;
  }
  // SaNeighborhood3d Vue component ref
  if (source && typeof source.captureSnapshot === 'function') {
    const snap = source.captureSnapshot({ preferredLens });
    if (snap?.dataUrl) return snap;
  }
  // DOM container or HTMLCanvasElement
  const canvas = source?.tagName === 'CANVAS'
    ? source
    : source?.querySelector?.('canvas.sa-voxel-canvas') || source?.querySelector?.('canvas');
  if (canvas && canvas.width > 0 && canvas.height > 0 && typeof document !== 'undefined') {
    try {
      const out = document.createElement('canvas');
      out.width = canvas.width;
      out.height = canvas.height;
      const octx = out.getContext('2d');
      let dataUrl = '';
      if (octx) {
        octx.fillStyle = BRAND.canvas;
        octx.fillRect(0, 0, out.width, out.height);
        octx.imageSmoothingEnabled = false;
        octx.drawImage(canvas, 0, 0);
        dataUrl = out.toDataURL('image/png');
      }
      else {
        dataUrl = canvas.toDataURL('image/png');
      }
      if (dataUrl.startsWith('data:image/png')) {
        return {
          dataUrl,
          width: canvas.width,
          height: canvas.height,
          isLive: true,
          isFallback: false,
          lens: preferredLens || 'neighborhood',
          summary: ''
        };
      }
    }
    catch {
      // Fall through to clean placeholder
    }
  }
  return renderFallback3dPlaceholder({ label, coordsText });
}

// ------------------------------------------------------------------ Download Helper

function triggerBrowserDownload(blob, filename) {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 30000);
}

// ------------------------------------------------------------------ Lazy PPTX & PDF Entry Points

export async function buildPptxReport(model, visuals) {
  const { buildPptxBlob } = await import('./saReportPptx');
  return buildPptxBlob(model, visuals);
}

export async function buildPdfReport(model, visuals) {
  const { buildPdfBlob } = await import('./saReportPdf');
  return buildPdfBlob(model, visuals);
}

async function prepareReportAssets({
  location,
  briefing,
  nb3dReady,
  nb3dSource,
  entries,
  shareUrl,
  lens,
  templateId = DEFAULT_REPORT_TEMPLATE,
  catalogBaseUrl = DEFAULT_CATALOG_BASE,
  timeoutMs = 4000,
  skipEnrich = false,
  loadTile
} = {}) {
  const tpl = getReportTemplate(templateId);
  const preferredLens = tpl.id === 'land-survey' ? 'flood' : null;
  const coordsText = formatCoords(Number(location?.lat), Number(location?.lon));

  const [enrichment, mapVisual] = await Promise.all([
    skipEnrich
      ? Promise.resolve({ templateId: tpl.id, extras: {}, errors: {} })
      : enrichReportData(tpl.id, {
          location,
          briefing,
          catalogBaseUrl,
          entries,
          timeoutMs
        }),
    renderContextMapPlot({
      lat: Number(location?.lat),
      lon: Number(location?.lon),
      label: location?.label || 'Selected location',
      radiusM: 400,
      width: 800,
      height: 520,
      loadTile
    })
  ]);

  const neighborhood3d = captureNeighborhood3dCanvas(nb3dSource, {
    preferredLens,
    label: location?.label || '',
    coordsText
  });

  const model = buildReportModel({
    location,
    briefing,
    nb3dReady,
    entries,
    shareUrl,
    lens: preferredLens || lens,
    templateId: tpl.id,
    extras: enrichment.extras
  });

  return {
    model,
    visuals: {
      neighborhood3d,
      contextMap: mapVisual
    }
  };
}

export async function exportBriefingPptx(options = {}) {
  const { model, visuals } = await prepareReportAssets(options);
  const blob = await buildPptxReport(model, visuals);
  const filename = buildReportFilename(model.placeLabel, 'pptx', model.templateId);
  if (options.download !== false) {
    triggerBrowserDownload(blob, filename);
  }
  return { filename, blob, bytes: blob.size, templateId: model.templateId, format: 'pptx', model };
}

export async function exportBriefingPdf(options = {}) {
  const { model, visuals } = await prepareReportAssets(options);
  const blob = await buildPdfReport(model, visuals);
  const filename = buildReportFilename(model.placeLabel, 'pdf', model.templateId);
  if (options.download !== false) {
    triggerBrowserDownload(blob, filename);
  }
  return { filename, blob, bytes: blob.size, templateId: model.templateId, format: 'pdf', model };
}
