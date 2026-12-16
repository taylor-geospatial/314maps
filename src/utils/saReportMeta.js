// Lightweight report template metadata (separated from saReportEnrich.js so
// SaLocationBriefing does not eagerly bundle the full report enrichment engine).

import { METER_UNAVAILABLE_WORD, meterPendingInfo, schoolPlain } from './saPlainLanguage';

export const DEFAULT_REPORT_TEMPLATE = 'overview';

export const REPORT_TEMPLATES = [
  {
    id: 'overview',
    title: 'Executive Brief',
    shortTitle: 'Executive Brief',
    badge: 'EXECUTIVE BRIEF',
    description: '3D neighborhood, flood & vacancy risk, civic directory, and nearby activity'
  },
  {
    id: 'real-estate',
    title: 'Real Estate & Property',
    shortTitle: 'Real Estate',
    badge: 'REAL ESTATE & PROPERTY',
    description: 'Parcel record, zoning, floodplain, Market Value Analysis, rents, historic districts & schools'
  },
  {
    id: 'land-survey',
    title: 'Land & Parcel Survey',
    shortTitle: 'Land Survey',
    badge: 'LAND & PARCEL SURVEY',
    description: 'Parcels, city blocks, Strategic Land Use Plan, floodplain & controls, lead lines, incentive districts'
  },
  {
    id: 'environment',
    title: 'Environment & Equity',
    shortTitle: 'Environment',
    badge: 'ENVIRONMENT & EQUITY',
    description: 'Land use, floodplain & flood controls, 1930s redlining, block-group equity, food access & lead lines'
  },
  {
    id: 'crime-safety',
    title: 'Public Safety & Civic',
    shortTitle: 'Public Safety',
    badge: 'PUBLIC SAFETY & CIVIC',
    description: 'SLMPD crime & districts, CSB 311 requests, 2025 tornado damage, warning sirens, vacancy & land bank'
  }
];

export function getReportTemplate(id) {
  return REPORT_TEMPLATES.find(t => t.id === id) || REPORT_TEMPLATES[0];
}

// Risk-meter tier colors (good -> moderate -> elevated -> high), mirroring
// $sa-risk-good / $sa-warning / $sa-elevated-text / $sa-danger in
// src/theme/variables.scss (keep both in sync, same convention the BRAND
// object below follows for every other color). Shared by the live page's
// SaRiskMeter.vue CSS *and* saReportPdf.js / saReportPptx.js's drawRiskMeter
// so the tier -> color mapping can no longer fork the way a per-renderer
// ternary (`level >= 2 ? BRAND.clayDark : ...`) used to -- and so a good
// reading ("Mostly resolved", "None within 150 m") draws as a positive
// result instead of the same muted grey as "Not mapped". Each ratio below is
// measured against white (#FFFFFF, "paper") and the stage canvas (#F2F4F5),
// the same way variables.scss annotates its own pairs.
export const METER_WORD_HEX = [
  '#157040', // 0 good     — 6.13:1 paper / 5.56:1 canvas (mirrors $sa-success / $sa-risk-good)
  '#8A5A0F', // 1 moderate — 5.92:1 paper / 5.36:1 canvas (mirrors $sa-warning / $sa-ochre)
  '#A64A1E', // 2 elevated — 5.80:1 paper / 5.26:1 canvas (mirrors $sa-elevated-text)
  '#A62F26'  // 3 high     — 6.87:1 paper / 6.23:1 canvas (mirrors $sa-danger)
];
export const METER_WORD_HEX_NONE = '#48545A'; // no reading at all — mirrors $sa-muted

/** Word-text color for a risk-meter tier (0-3), or the no-data color for null/NaN. */
export function meterWordHex(level) {
  return Number.isFinite(level) ? METER_WORD_HEX[Math.max(0, Math.min(3, level))] : METER_WORD_HEX_NONE;
}

// Pill-fill colors for the same four tiers, mirroring $sa-risk-good /
// $sa-risk-1 / $sa-risk-2 / $sa-risk-3. Level 0 is a vivid green, not the
// pale "minimal" stone a severity ramp would use (saVoxelRenderer.js's flood
// drape keeps that pale ramp unchanged -- it is a different surface with a
// different job) and not the even paler RISK_COLORS[0] map-chip tint in
// saPlainLanguage.js, which only ever fed this same bug.
export const METER_FILL_HEX = ['#157040', '#E3BD63', '#C96A3C', '#8F2E22'];
export const METER_FILL_HEX_NONE = '#EDE7DC'; // mirrors RISK_COLORS.unknown

// Good tier only: tint the three unfilled pills faint green instead of flat
// grey, mirroring $sa-risk-good-tint in variables.scss and the
// `.sa-meter-track.is-good` CSS rule in SaRiskMeter.vue. Decorative, not text.
export const METER_FILL_GOOD_TINT_HEX = '#DCF0E3';

/** Pill-fill color for a risk-meter tier (0-3), or the no-data fill for null/NaN. */
export function meterFillHex(level) {
  return Number.isFinite(level) ? METER_FILL_HEX[Math.max(0, Math.min(3, level))] : METER_FILL_HEX_NONE;
}
// `briefing.coverage` values that mean "the pin is outside the City of St. Louis".
// 'region' is the pre-resolution default and also what a point outside every
// mirrored municipal boundary keeps, so it counts as outside too.
export const CITY_ONLY_COVERAGES = new Set(['municipal', 'suburban', 'region']);

/**
 * The briefing's property-and-housing meter rows, in display order, shared by the
 * page and both export renderers so the three can no longer drift apart the way
 * the hand-written triads did.
 *
 * Flood is last and conditional: the City of St. Louis floodplain layer is 329
 * polygons hugging the rivers, so for most addresses a "Not mapped" flood row was
 * filler. Where the address really is in or beside a floodplain the row is the
 * most important one on the card, which is why it is kept rather than dropped.
 */
export function buildRiskMeterRows({
  flood,
  vacancy,
  holc,
  lead,
  market,
  floodRelevant,
  coverage = 'city',
  // True while the briefing's stage-2 wave is still in flight. The plain-
  // language functions return METER_UNAVAILABLE_WORD for a null input whether
  // the query failed OR simply hasn't settled yet; only the caller knows
  // which, so while loading that reading is swapped for the pending one.
  // Export renderers never pass this -- they only run after settle.
  loading = false
} = {}) {
  const outsideCity = CITY_ONLY_COVERAGES.has(String(coverage || 'city'));
  const rows = [];
  const push = (key, label, rawInfo, cityOnlyNote) => {
    const info = loading && rawInfo && rawInfo.word === METER_UNAVAILABLE_WORD
      ? meterPendingInfo()
      : rawInfo;
    if (!info) {
      return;
    }
    rows.push(
      outsideCity && cityOnlyNote
        ? { key, label, info, cityOnly: true, cityOnlyNote }
        : { key, label, info, cityOnly: false, cityOnlyNote: '' }
    );
  };

  // Every one of these four layers stops at the city line. Outside it they are
  // labelled, not measured -- "No service points" and "None nearby" told a county
  // reader their block was clean when in truth it was never surveyed.
  push('lead', 'Lead pipes', lead, 'City Water Division inventory — city addresses only');
  push('vacancy', 'Vacancy & blight', vacancy, 'City vacancy composite — city parcels only');
  push('holc', 'Redlining legacy', holc, '1930s HOLC map — city only');
  push('market', 'Market strength', market, 'City Market Value Analysis — city block groups only');
  // Flood is the one meter that survives the city line: the FEMA NFHL county
  // delivery (29189C) covers every county point, so the row is real either way.
  if (floodRelevant && flood) {
    rows.push({ key: 'flood', label: 'Flood', info: flood, cityOnly: false, cityOnlyNote: '' });
  }
  return rows;
}

const SCHOOL_BAND_LABELS = {
  elementary: 'Nearest elementary',
  middle: 'Nearest middle',
  high: 'Nearest high'
};
const SCHOOL_BAND_ORDER = ['elementary', 'middle', 'high'];

// The band-overlap rule, condensed for a hover tooltip: this is what makes a
// K-8 parochial school (69% of the area-schools collection's private rows
// are 'combined') show up as the nearest elementary AND the nearest middle
// school, rather than only level === 'elementary' rows being candidates.
const SCHOOL_BAND_TOOLTIP = 'Nearest school whose grade span overlaps this band (elementary K-5, '
  + 'middle 6-8, high 9-12) -- includes combined/K-8 schools, not just this level alone. '
  + 'NCES: public 2024-25, private 2023-24.';

/**
 * Nearest-elementary/middle/high rows, built from the area-schools
 * nearest-by-band lookup (`nearestSchoolsByBand` in saDuckdb.js) and shared
 * by the page's civic list and both export renderers so the three formats
 * cannot drift apart the way the single hand-written "Nearest school" row
 * used to risk.
 */
export function buildSchoolRows(schoolsByLevel, { loading = false } = {}) {
  // `schoolsByLevel` is null either because the area-schools fetch for this
  // point never came back, or because the collection isn't in this index at
  // all -- both read as "couldn't load/find this", never as debug output
  // naming the collection by its internal id. A present-but-band-missing
  // result (the fetch ran, this particular band just had no overlapping
  // school) is a different, real finding and gets its own copy.
  const unavailable = !schoolsByLevel;
  const by = schoolsByLevel || {};
  return SCHOOL_BAND_ORDER.map(band => {
    const key = `school-${band}`;
    const label = SCHOOL_BAND_LABELS[band];
    const s = by[band];
    if (!s?.name) {
      return {
        key,
        label,
        // While the stage-2 wave is still in flight, a missing result is
        // "still looking", not a failure -- same split as buildRiskMeterRows.
        value: unavailable
          ? (loading ? 'Checking…' : METER_UNAVAILABLE_WORD)
          : 'No school found nearby in the NCES directory',
        detail: '',
        muted: true,
        tooltip: SCHOOL_BAND_TOOLTIP
      };
    }
    return {
      key,
      label,
      value: schoolPlain(s.name, s.type),
      detail: Number.isFinite(s.miles) ? `${s.miles} mi` : '',
      muted: false,
      tooltip: SCHOOL_BAND_TOOLTIP
    };
  });
}

