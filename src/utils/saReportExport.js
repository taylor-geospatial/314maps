// 100% client-side Address/Neighborhood Report Exporter (5 templates × PPTX & PDF).
// Dynamically imports pptxgenjs and jspdf ONLY when the user clicks Export (0 initial bundle bloat).

import homeConfig from '../../config/home.config.js';
import {
  approximateLocationNote,
  buildTakeaway,
  callTypePlain,
  floodPlain,
  floodReadingFor,
  formatDistance,
  holcPlain,
  humanCase,
  leadPlain,
  marketPlain,
  medianIncomePlain,
  vacancyPlain,
  zoningPlain
} from './saPlainLanguage';
import {
  DEFAULT_REPORT_TEMPLATE,
  enrichReportData,
  getReportTemplate,
  IMAGERY_CATALOG_LINKS,
  REPORT_TEMPLATES,
  SEX_OFFENDER_REGISTRY_URL,
  TEMPLATE_SOURCE_IDS
} from './saReportEnrich';
// buildRiskMeterRows lives in the lightweight saReportMeta module so the
// briefing page can render the one shared row list without pulling the whole
// report-enrichment engine into the entry bundle. Re-exported here because the
// renderers and the specs have always imported it from this module. The
// meter tier-color map lives there too, for the same reason, and so the PDF
// and PPTX renderers (which only ever import from this module) share one
// mapping instead of forking it.
import {
  buildRiskMeterRows,
  buildSchoolRows,
  CITY_ONLY_COVERAGES,
  METER_FILL_GOOD_TINT_HEX,
  meterFillHex,
  meterWordHex
} from './saReportMeta';
import { buildShareUrl } from './saShareUrl';

export {
  buildRiskMeterRows,
  buildSchoolRows,
  CITY_ONLY_COVERAGES,
  DEFAULT_REPORT_TEMPLATE,
  IMAGERY_CATALOG_LINKS,
  METER_FILL_GOOD_TINT_HEX,
  meterFillHex,
  meterWordHex,
  REPORT_TEMPLATES,
  SEX_OFFENDER_REGISTRY_URL,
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
  // Risk-meter pill fills -- NOT RISK_COLORS (that scale only ever fed the
  // same "good looks pale/grey" bug via the vestigial, otherwise-unused
  // `.color` field on floodPlain()/vacancyPlain()/etc.). See meterFillHex()
  // in saReportMeta.js for the shared tier -> color mapping both renderers use.
  risk: [meterFillHex(0), meterFillHex(1), meterFillHex(2), meterFillHex(3)],
  riskUnknown: meterFillHex(null),
  footer: 'research.taylorgeospatial.org/314maps · Taylor Geospatial Engine',
  contact: 'Taylor Geospatial Engine · taylorgeospatial.org'
};

export const ESRI_BASE_TILE_URL =
  'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}';
export const ESRI_REF_TILE_URL =
  'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}';

const FALLBACK_SOURCE_TITLES = {
  parcels: 'City of St. Louis Assessor Parcels',
  'parcels-history': 'City of St. Louis Historic Parcel Records',
  zoning: 'City of St. Louis Zoning Districts (A–L)',
  'stlouis-county-zoning': 'St. Louis County Zoning (Unincorporated Areas)',
  'land-use': 'City of St. Louis Strategic Land Use Plan (SLUP)',
  'city-blocks': 'City of St. Louis City Blocks',
  'city-boundary': 'City of St. Louis City Limits',
  'municipal-boundaries': 'St. Louis County Municipal Boundaries (126 Municipalities)',
  neighborhoods: 'City of St. Louis Neighborhood Boundaries (88)',
  'neighborhood-organizations': 'St. Louis Neighborhood Organizations',
  wards: 'City of St. Louis Ward Boundaries (2020, 14 Wards)',
  'wards-2010': 'City of St. Louis Ward Boundaries (2010, 28 Wards)',
  'election-precincts': 'City of St. Louis Election Precincts',
  'election-results-nov-2024': 'City of St. Louis November 2024 Election Results',
  'polling-places': 'City of St. Louis Polling Places',
  'zip-codes': 'City of St. Louis ZIP Code Areas',
  schools: 'City of St. Louis Schools (Public, Charter & Private)',
  parks: 'City of St. Louis Parks',
  floodplain: 'City of St. Louis Floodplain (FEMA fields)',
  'flood-controls': 'City of St. Louis Flood Control Structures',
  'acs-block-groups': 'U.S. Census ACS 5-Year Block-Group Profile',
  'acs-tracts': 'U.S. Census ACS 5-Year Tract Profile',
  'cdc-places': 'CDC PLACES Tract Health Outcomes',
  'holc-redlining': "1930s HOLC Redlining Grades (Mapping Inequality, Univ. of Richmond)",
  'lodes-jobs': 'LEHD LODES Workplace Jobs',
  'lodes-commutes': 'LEHD LODES Commute Flows',
  'lra-property': 'Land Reutilization Authority (LRA) Land Bank Holdings',
  'vacancy-composite': 'City of St. Louis Parcel Vacancy Composite (Tolemi)',
  'market-value-analysis': 'City of St. Louis Market Value Analysis (MVA)',
  'property-sales': 'City of St. Louis Property Sales',
  'property-taxes': 'City of St. Louis Property Tax Records',
  'occupancy-permits': 'City of St. Louis Occupancy Permits',
  'csb-311-requests': "Citizens' Service Bureau (CSB) 311 Service Requests",
  crime: 'SLMPD NIBRS Crime Incidents',
  'police-districts': 'SLMPD Police Districts',
  'siren-locations': 'City of St. Louis Outdoor Warning Sirens',
  'tornado-damage-2025': 'NWS 2025 Tornado Damage Survey (St. Louis)',
  'lead-service-lines': 'City of St. Louis Lead Service Line Inventory',
  'city-trees': 'City of St. Louis Street Tree Planting Sites',
  'forest-park-trees': 'Forest Park Tree Inventory',
  'historic-districts': 'City of St. Louis Historic Districts',
  'historic-landmarks': 'City of St. Louis Historic Landmarks',
  'tif-districts': 'City of St. Louis Tax Increment Financing (TIF) Districts',
  'community-improvement-districts': 'St. Louis Community Improvement Districts (CIDs)',
  'special-business-districts': 'City of St. Louis Special Business Districts',
  'opportunity-zones': 'Federal Opportunity Zones (St. Louis)',
  'tax-abated-parcels': 'City of St. Louis Tax-Abated Parcels',
  streets: 'City of St. Louis Street Centerlines',
  'bike-infrastructure': 'City of St. Louis Bike Infrastructure',
  'overture-buildings': 'Overture Maps Building Footprints (St. Louis extract)',
  'overture-addresses': 'Overture Maps Addresses (St. Louis extract)',
  'overture-places': 'Overture Maps Places (St. Louis extract)',
  'overture-water': 'Overture Maps Water (St. Louis extract)',
  'overture-land-cover': 'Overture Maps Land Cover (St. Louis extract)'
};

export function slugifyPlace(label) {
  const slug = String(label || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/, '');
  return slug || 'st-louis';
}

export function buildReportFilename(label, format, templateId = DEFAULT_REPORT_TEMPLATE) {
  const ext = format === 'pdf' ? 'pdf' : 'pptx';
  const slug = slugifyPlace(label);
  const tpl = getReportTemplate(templateId);
  if (tpl.id === DEFAULT_REPORT_TEMPLATE) {
    return `314maps-${slug}.${ext}`;
  }
  return `314maps-${slug}-${tpl.id}.${ext}`;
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

// `raw === null` and `raw.total === 0` must never render the same way: null
// means the fetch for this section never landed (failed, aborted, or the
// network blip net::ERR_ABORTED that motivated this guard), while total: 0
// means the query ran and genuinely found nothing. Collapsing them was the
// export silent-zeros bug -- a real PDF for a busy corridor printed
// 311/permits/police = 0 because the Activity panel's fetch had been
// aborted, not because the corridor was quiet. Every caller of this (and of
// formatPermitsBlock below) must check `.unavailable` before trusting
// `.total`, and every renderer must print "Data unavailable at export time"
// rather than a bar chart reading zero.
function formatActivityBlock(raw, fallbackWindow, includeValuation = false) {
  if (!raw) {
    return { unavailable: true, total: 0, windowLabel: fallbackWindow, valuationLabel: '', items: [], other: 0 };
  }
  const windowLabel = raw.windowLabel
    || (raw.windowMonths ? `last ${raw.windowMonths} months${raw.radiusM ? ` · ${formatDistance(raw.radiusM)}` : ''}` : fallbackWindow);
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
    unavailable: false,
    total: Number(raw.total) || 0,
    windowLabel,
    valuationLabel,
    items,
    other
  };
}

// Building permits carry a single count + "most recent" detail, never a
// category breakdown, so they get their own (much smaller) formatter rather
// than being forced into formatActivityBlock's items/other shape.
function formatPermitsBlock(raw, fallbackWindow) {
  if (!raw) {
    return { unavailable: true, total: 0, windowLabel: fallbackWindow, totalDetail: '', items: [], other: 0 };
  }
  const windowLabel = raw.fromYear && raw.toYear
    ? `${raw.fromYear}–${raw.toYear} · ${formatDistance(raw.radiusM)}`
    : fallbackWindow;
  const totalDetail = raw.recentKind && raw.recentYear ? `most recent: ${raw.recentKind} ${raw.recentYear}` : '';
  return {
    unavailable: false,
    total: Number(raw.count) || 0,
    windowLabel,
    totalDetail,
    items: [],
    other: 0
  };
}

export function buildCivicDirectory(briefing) {
  const b = briefing || {};
  const muniVal = b.municipality
    ? humanCase(b.municipality)
    : 'Outside the City of St. Louis';
  const wardSrc = b.ward || b.councilDistrict;
  const wardVal = wardSrc
    ? `Ward ${wardSrc.number}${wardSrc.population > 0 ? ` · Pop. ${Number(wardSrc.population).toLocaleString('en-US')}` : ''}`
    : 'Board of Aldermen, City of St. Louis';
  const neighborhoodVal = b.neighborhoods?.length > 0
    ? humanCase(b.neighborhoods[0].name)
    : 'Not inside a named city neighborhood';
  // Nearest elementary/middle/high, by grade-span overlap against the
  // area-schools collection (both St. Louis city and St. Louis County) --
  // shared with the page's civic list via buildSchoolRows so the directory
  // and the on-page rows can never hand-roll different formatting.
  const schoolRows = buildSchoolRows(b.schoolsByLevel).map(row => ({
    label: row.label,
    value: row.detail ? `${row.value} · ${row.detail}` : row.value
  }));
  const precinctVal = b.electionPrecinct?.name
    ? `Precinct ${b.electionPrecinct.name}`
    : 'Not mapped';
  const zipVal = b.zip ? String(b.zip) : 'Not mapped';

  let tractVal = 'Not mapped';
  if (b.equityTract?.geoid) {
    const tractNum = String(b.equityTract.name || b.equityTract.geoid).slice(-6);
    const inc = Number(b.equityTract.medianIncome);
    tractVal = Number.isFinite(inc) && inc > 0
      ? `Tract ${tractNum} · $${Math.round(inc).toLocaleString('en-US')} median income`
      : `Tract ${tractNum}`;
  }
  // City points carry `equityTract` (`acs-block-groups`); a county point has
  // no block-group data at all and falls back to the national `nationalTract`
  // (tract-wellbeing GEOID + the tract-income median fetched alongside it) --
  // the only mirrored source that reaches past the city line.
  else if (b.nationalTract?.geoid) {
    const tractNum = String(b.nationalTract.name || b.nationalTract.geoid).match(/Tract\s+([\d.]+)/)?.[1]
      || String(b.nationalTract.geoid).slice(-6);
    const income = medianIncomePlain(b.nationalTract.medianIncome);
    tractVal = income.text
      ? `Tract ${tractNum} · ${income.text} median household income (ACS)`
      : `Tract ${tractNum}`;
  }

  const historicVal = b.historicDistrict?.name
    ? `${humanCase(b.historicDistrict.name)}${b.historicDistrict.classification ? ` (${b.historicDistrict.classification})` : ''}`
    : 'None designated';

  const incentiveVal = b.incentiveDistricts?.length > 0
    ? b.incentiveDistricts.map(d => `${d.kind}: ${humanCase(d.name)}`).join(' · ')
    : 'No TIF, CID or special business district';

  const lawVal = b.coverage === 'city'
    ? 'St. Louis Metropolitan Police Department (SLMPD)'
    : (b.municipality ? `${humanCase(b.municipality)} PD / St. Louis County Police` : 'St. Louis County Police');

  const electionVal = b.election2024?.winner
    ? `${humanCase(b.election2024.winner.split('/')[0].trim())}${Number.isFinite(b.election2024.marginPct) ? ` +${b.election2024.marginPct.toFixed(1)} pts` : ''}${Number.isFinite(b.election2024.turnoutPct) ? ` · ${b.election2024.turnoutPct}% turnout` : ''}`
    : 'Not mapped';

  return [
    { label: 'Municipality / Jurisdiction', value: muniVal },
    { label: 'Ward (Board of Aldermen)', value: wardVal },
    { label: 'Neighborhood', value: neighborhoodVal },
    ...schoolRows,
    { label: 'Election Precinct', value: precinctVal },
    { label: 'ZIP Code', value: zipVal },
    { label: 'Census Tract & Income', value: tractVal },
    { label: 'Historic District', value: historicVal },
    { label: 'Incentive Districts', value: incentiveVal },
    { label: 'Law Enforcement Agency', value: lawVal },
    { label: 'Nov 2024 President', value: electionVal }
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
  const placeLabel = String(location?.label || 'St. Louis Location').trim();
  const b = briefing || {};

  const metaParts = [];
  if (b.neighborhoods?.[0]?.name) metaParts.push(humanCase(b.neighborhoods[0].name));
  else if (b.municipality) metaParts.push(humanCase(b.municipality));
  if (b.zip) metaParts.push(`ZIP ${b.zip}`);
  const ward = b.ward || b.councilDistrict;
  if (ward) {
    metaParts.push(`Ward ${ward.number}`);
  }
  if (b.electionPrecinct?.name) metaParts.push(`Precinct ${b.electionPrecinct.name}`);
  // A block-interpolated address hit must carry the same "approximate"
  // caveat here that the live header shows (SaLocationBriefing.vue's
  // approximateNote) -- this is the one shared place the PDF and PPTX
  // headers both read their subtitle line from, so adding it here is
  // enough for both renderers. `location.subtitle` for such a hit is
  // itself the plain "within the X-Y block" note (saGazetteer.js's
  // buildRangeNote); folding it into this qualifier instead of using it
  // as the raw fallback subtitle below avoids stating it twice.
  const approxNote = approximateLocationNote(location);
  const baseSubtitle = metaParts.length > 0
    ? metaParts.join(' · ')
    : (location?.approximate ? 'City of St. Louis, Missouri' : (location?.subtitle || 'City of St. Louis, Missouri'));
  const metaSubtitle = approxNote ? `${baseSubtitle} · ${approxNote}` : baseSubtitle;

  const rawTakeaway = (b.stage || 0) >= 1 ? buildTakeaway(b, nb3dReady) : '';
  const takeaway = rawTakeaway
    || `Civic snapshot and spatial risk briefing for ${placeLabel}, queried live from City of St. Louis open data.`;

  // Shared with the page: a point just outside a mapped zone reads as "outside
  // it", not "not mapped".
  const flood = floodReadingFor(b);
  const vacancy = vacancyPlain(b.vacancy
    ? {
      count: b.vacancy.count,
      vacantBuildings: b.vacancy.vacantBuildings,
      condemned: b.vacancy.condemned,
      landBankCount: b.landBank?.count,
      radiusM: b.vacancy.radiusM
    }
    : null);
  const holc = holcPlain(b.holcGrade || null);
  const lead = leadPlain(b.leadService || null);
  // Unlike the old `? marketPlain(...) : null`, this always calls marketPlain
  // (passing undefined when there's no marketValue at all) so a failed
  // in-city fetch reads as "Couldn't load this just now" rather than the
  // whole Market strength row silently vanishing -- the same push(){if(!info)
  // return} guard in buildRiskMeterRows (saReportMeta.js) that drops a row
  // with no info at all was quietly eating this one. Outside the city this is
  // harmless: buildRiskMeterRows renders the cityOnlyNote instead of `info`
  // for a cityOnly row regardless of what marketPlain returned.
  const market = marketPlain(b.marketValue ? b.marketValue.cluster : null);
  const floodRelevant = Boolean(b.floodNearby?.within);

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
        name: 'No zoning record at this point',
        meaning: 'No zoning polygon covers this exact coordinate \u2014 usually a street right-of-way, or a point outside the city limits where only St. Louis County zoning applies.',
        overlays: []
      };

  const calls311 = formatActivityBlock(b.nearby311, `last 12 months · ${formatDistance(150)}`, false);
  const police = formatActivityBlock(b.recentCrime, `last 12 months · ${formatDistance(150)}`, false);
  const permits = formatPermitsBlock(b.permits, `last 2 years · ${formatDistance(150)}`);
  const coverage = nb3dReady?.coverage || b.coverage;
  const isSuburban = coverage === 'suburban' || coverage === 'municipal';
  const subRaw = location?.subtitle || '';
  const suburbanCity = b.municipality || (subRaw && !/st\.?\s*louis\s*city/i.test(subRaw)
    ? subRaw.split(',')[0].trim()
    : placeLabel);

  const fallbackOrigin = `${String(homeConfig.siteUrl || 'https://research.taylorgeospatial.org/314maps').replace(/\/+$/, '')}/`;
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
    approximateNote: approxNote,
    takeaway,
    // The 3D model is built from City of St. Louis extracts, so outside the city
    // the export has no model to print -- same verdict the page uses to collapse
    // its 3D panel.
    outsideCity: CITY_ONLY_COVERAGES.has(String(b.coverage || 'city')),
    risks: { flood, vacancy, holc, lead, market, floodRelevant },
    riskMeters: buildRiskMeterRows({
      flood,
      vacancy,
      holc,
      lead,
      market,
      floodRelevant,
      coverage: b.coverage || 'city'
    }),
    zoning,
    civicDirectory: buildCivicDirectory(b),
    activity: {
      isSuburban,
      suburbanCity,
      calls311,
      police,
      permits,
      // Object truthiness is no longer meaningful: formatActivityBlock /
      // formatPermitsBlock always return an object now (unavailable or not).
      // "Is there anything to show" means a confirmed nonzero count.
      hasAny: calls311.total > 0 || police.total > 0 || permits.total > 0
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

// Imperial-primary round ticks (a cartographic scale bar reads in whatever
// one system a resident uses on the ground, never "¼ mi · 400 m" side by
// side) -- the underlying `meters` stay the pixel-math unit, matching the
// radius constants everywhere else in this file.
export function computeScaleBar(lat, zoom, maxPx = 150) {
  const mpp = metersPerPixelAt(lat, zoom);
  const candidates = [
    { meters: 1609.344 / 4, label: '¼ mi' },
    { meters: 152.4, label: '500 ft' },
    { meters: 60.96, label: '200 ft' },
    { meters: 1609.344 / 2, label: '½ mi' }
  ];
  for (const c of candidates) {
    const px = c.meters / mpp;
    if (px >= 56 && px <= maxPx) {
      return { px: Math.round(px), label: c.label, meters: c.meters };
    }
  }
  const meters = 1609.344 / 4;
  return { px: Math.max(48, Math.min(maxPx, Math.round(meters / mpp))), label: '¼ mi', meters };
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
  const ringText = `${formatDistance(radiusM)} radius`;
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
  const creditText = usedFallback ? '314maps · Survey grid' : '© Esri · World Light Gray';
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

export function renderFallback3dPlaceholder({ label = 'St. Louis', coordsText = '' } = {}) {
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
  ctx.fillText(`${formatDistance(1000, { approx: false })} 3D Neighborhood Model`, cx, cy + 96);

  ctx.fillStyle = BRAND.muted;
  ctx.font = '500 13px "Public Sans", -apple-system, sans-serif';
  ctx.fillText(`${label}${coordsText ? ` · ${coordsText}` : ''}`, cx, cy + 120);
  ctx.fillText('Interactive 3D view available live on 314maps', cx, cy + 142);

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
