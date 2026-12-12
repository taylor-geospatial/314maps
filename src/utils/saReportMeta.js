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
