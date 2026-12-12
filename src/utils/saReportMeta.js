// Lightweight report template metadata (separated from saReportEnrich.js so
// SaLocationBriefing does not eagerly bundle the full report enrichment engine).

export const DEFAULT_REPORT_TEMPLATE = 'overview';

export const REPORT_TEMPLATES = [
  {
    id: 'overview',
    title: 'Executive Brief',
    shortTitle: 'Executive Brief',
    badge: 'EXECUTIVE BRIEF',
    description: '3D neighborhood, flood & storm surge risk, civic directory, and nearby activity'
  },
  {
    id: 'real-estate',
    title: 'Real Estate & Coastal Risk',
    shortTitle: 'Real Estate',
    badge: 'REAL ESTATE & COASTAL RISK',
    description: 'Parcel value, zoning, coastal VE flood & storm surge, HUD rents, fiber & TEA schools'
  },
  {
    id: 'land-survey',
    title: 'Land & Parcel Survey',
    shortTitle: 'Land Survey',
    badge: 'LAND & PARCEL SURVEY',
    description: 'Parcels, FEMA floodways & VE zones, LiDAR elevation, IBWC levees, soils & wetlands'
  },
  {
    id: 'agriculture',
    title: 'Agriculture & Coastal Ecology',
    shortTitle: 'Agriculture',
    badge: 'AGRICULTURE & COASTAL ECOLOGY',
    description: 'Prime farmland, soils, resacas, coastal wetlands, wildlife habitat, cropland & imagery'
  },
  {
    id: 'crime-safety',
    title: 'Public Safety & Civic',
    shortTitle: 'Public Safety',
    badge: 'PUBLIC SAFETY & CIVIC',
    description: 'Countywide & municipal crime rates, NIBRS offenses, TCOLE stops, severe crashes & emergency services'
  }
];

export function getReportTemplate(id) {
  return REPORT_TEMPLATES.find(t => t.id === id) || REPORT_TEMPLATES[0];
}
