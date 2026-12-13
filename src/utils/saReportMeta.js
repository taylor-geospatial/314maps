// Lightweight report template metadata (separated from saReportEnrich.js so
// SaLocationBriefing does not eagerly bundle the full report enrichment engine).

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
  coverage = 'city'
} = {}) {
  const outsideCity = CITY_ONLY_COVERAGES.has(String(coverage || 'city'));
  const rows = [];
  const push = (key, label, info, cityOnlyNote) => {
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

