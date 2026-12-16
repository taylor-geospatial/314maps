import { describe, expect, it } from 'vitest';
import homeConfig from '../../config/home.config';
import {
  bboxDistanceMiles4326,
  enrichReportData,
  formatStreetAddress,
  getReportTemplate,
  haversineMiles,
  normalizeBroadbandHit,
  normalizeCityCrime,
  normalizePoliceDistrict,
  normalizeTractEquity,
  queryBroadband,
  queryPoliceDistrict,
  REPORT_TEMPLATES,
  summarizeFoodRetailRows,
  withTimeout
} from '../../src/utils/saReportEnrich';
import {
  BRAND,
  buildPdfReport,
  buildPptxReport,
  buildReportFilename,
  buildReportModel,
  buildRiskMeterRows,
  buildSchoolRows,
  computeScaleBar,
  formatCurrency,
  lonLatToWorldPx,
  pdfSafeText,
  slugifyPlace
} from '../../src/utils/saReportExport';

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const SAMPLE_LOCATION = {
  label: 'Old Courthouse',
  subtitle: 'Downtown, St. Louis, MO',
  lat: 38.627,
  lon: -90.1994
};

const SAMPLE_BRIEFING = {
  stage: 2,
  coverage: 'city',
  municipality: 'City of St. Louis',
  zip: '63103',
  ward: { number: '14', name: 'Ward 14', population: 20647 },
  councilDistrict: { number: '14', name: 'Ward 14' },
  neighborhoods: [{ name: 'Downtown West', type: 'Neighborhood' }],
  electionPrecinct: { name: 'W 14 P 2', resultsKey: 'Ward 14 Precinct 02' },
  historicDistrict: { name: 'LAFAYETTE SQUARE', classification: 'National' },
  equityTract: {
    geoid: '295101255002',
    name: '29510125500',
    medianIncome: 39505,
    povertyPct: 14.76,
    medianRent: 846
  },
  nearestSchool: { name: 'Confluence Preparatory Academy', system: 'Charter', miles: 0.28 },
  schoolsByLevel: {
    elementary: { name: 'Confluence Preparatory Academy', type: 'public', level: 'elementary', miles: 0.28 },
    middle: { name: 'Gateway Middle School', type: 'public', level: 'middle', miles: 0.55 },
    high: { name: 'Vashon High School', type: 'public', level: 'high', miles: 1.12 }
  },
  incentiveDistricts: [{ kind: 'CID', name: 'Downtown St Louis CID', detail: '' }],
  election2024: {
    precinct: 'Ward 14 Precinct 02',
    winner: 'KAMALA D. HARRIS  /  TIM WALZ',
    marginPct: 69.7,
    totalVotes: 1135,
    turnoutPct: 52.9
  },
  holcGrade: { grade: 'D', category: 'Hazardous', label: 'D10' },
  floodZone: { zone: 'AE', subtype: 'FLOODWAY 100 Year', highRisk: true },
  vacancy: { count: 19, vacantBuildings: 5, condemned: 1, lraOwned: 3, radiusM: 150 },
  landBank: { count: 5, radiusM: 150, nearestAddress: '1440 E COLLEGE AV', sideLotEligible: 2 },
  zoning: { zoning: 'I TIF CID PA', baseDescription: 'Central Business District' },
  nearby311: {
    total: 71,
    open: 13,
    radiusM: 150,
    windowMonths: 12,
    items: [
      { label: 'Grass in park needs cutting', n: 9 },
      { label: 'Graffiti on public property', n: 3 }
    ],
    other: 50
  },
  recentCrime: {
    total: 86,
    radiusM: 150,
    windowMonths: 12,
    items: [
      { label: 'All Other Offenses', n: 20 },
      { label: 'Simple Assault', n: 16 }
    ],
    other: 50
  },
  permits: {
    count: 14,
    radiusM: 150,
    fromYear: 2024,
    toYear: 2025,
    recentKind: 'electrical',
    recentYear: 2025
  }
};

const SAMPLE_EXTRAS = {
  parcel: {
    parcelId: '10207000011',
    handle: '10207000011',
    siteAddr: '1200 Market St',
    zoningCode: 'I',
    owner: 'City of St Louis',
    ownerOccupied: false,
    assessedTotal: 4500000,
    appraisedLand: 900000,
    landAreaSqft: 54450,
    yearBuilt: 1898,
    vacantLot: false,
    ward: 14,
    neighborhoodNum: 36
  },
  rentMarket: {
    geoid: '295101255002',
    medianRent: 846,
    medianHomeValue: 453300,
    pctRentBurdened: 48.2,
    pctSeverelyRentBurdened: 25.1,
    pctOwnerOccupied: 20.4,
    pctVacantUnits: 25.57,
    housingUnits: 540,
    pctBuiltPre1940: 62.3,
    pctSingleFamily: 8.1
  },
  broadband: {
    geoid: '295101255002',
    pctNoInternet: 21.4,
    pctNoComputer: 12.2,
    pctNoVehicle: 31.5,
    pctWorkFromHome: 14.8,
    tier: 'High share offline'
  },
  schools: [
    { name: 'Confluence Preparatory Academy', system: 'Charter', address: '310 N 15th Street', zip: '63103', miles: 0.28 },
    { name: 'Jefferson Elementary', system: 'Public', address: '1301 Hickory Street', zip: '63104', miles: 1.1 }
  ],
  landUse: {
    code: 'SMUA',
    name: 'Specialty Mixed-Use Area',
    status: 'Original',
    geography: 'Downtown',
    acres: 42.6,
    boundary: ''
  },
  cityBlock: {
    block: '207',
    handle: '1020700',
    onFloodBlock: false,
    ward: 14,
    precinct: 2,
    censusTract: '1255',
    policeDistrict: 4,
    transDevDist: 0
  },
  leadLines: {
    radiusMiles: 0.25,
    total: 348,
    lead: 2,
    galvanized: 1,
    unknown: 318,
    nearest: {
      address: '1200 Market St',
      citySide: 'Copper',
      ownerSide: 'Unknown',
      cityStatus: 'Non-Lead',
      ownerStatus: 'Unknown',
      miles: 0.02
    }
  },
  floodControls: {
    nearest: [
      { name: 'Rail Road Tracks, South End of Wall', reach: '3', type: 'Closure', control: 'Gate', floodStageFt: 38, closingSequence: '4', miles: 1.2 }
    ],
    within1MiCount: 0
  },
  holcArea: { grade: 'D', category: 'Hazardous', areaLabel: 'D10', residential: true, commercial: false, industrial: false },
  vacancyArea: {
    radiusMiles: 0.25,
    total: 19,
    vacantBuildings: 5,
    condemned: 1,
    lraOwned: 3,
    items: [{ label: 'Vacant Building', n: 5 }, { label: 'Vacant Lot', n: 9 }],
    other: 5,
    worst: { address: '1440 E College Av', classification: 'Vacant Building', propertyType: 'Residential', blightScore: 88.4, yearBuilt: 1908, miles: 0.08 }
  },
  landBank: {
    radiusMiles: 0.25,
    total: 5,
    sideLotEligible: 2,
    nearest: [{ address: '1440 E College Av', status: 'Available', usage: 'Residential', propertyType: 'Vacant Lot', sideLotEligible: true, acres: 0.08, price: 1200, miles: 0.08 }]
  },
  mva: {
    cluster: 'D',
    meaning: 'Transitional market, mixed owner and rental',
    geoid: '295101255002',
    medianSalePrice: 128000,
    pctOwnerOccupied: 20,
    pctVacantBuildings: 0,
    pctDistressedSales: 0,
    pctVacantResLand: 4,
    permitsPer10k: 180
  },
  tractEquity: {
    geoid: '295101255002',
    tract: '29510125500',
    category: 'Elevated-poverty block group',
    lowIncome: false,
    povertyRate: 14.76,
    pctSnap: 18.3,
    medianHouseholdIncome: 39505,
    pctPeopleOfColor: 62.4,
    pctNoVehicle: 31.5,
    population: 779
  },
  foodRetail: {
    groceryWithinHalfMi: 4,
    groceries: [{ name: 'Culinaria', type: 'Grocery Store', isFullGrocery: true, miles: 0.3 }],
    nearestRetailers: [{ name: 'Culinaria', type: 'Grocery Store', isFullGrocery: true, miles: 0.3 }]
  },
  historic: {
    district: { name: 'Lafayette Square', designation: 'National', number: '19', designatedYear: 1972 },
    landmarksWithinQuarterMi: 3
  },
  incentives: {
    districts: [
      { kind: 'TIF', name: 'Downtown Tif', detail: 'Active' },
      { kind: 'CID', name: 'Downtown St Louis CID', detail: 'Active' }
    ],
    abatedWithinQuarterMi: 12
  },
  cityCrime: normalizeCityCrime({
    scope: 'Downtown West, St. Louis',
    radiusMiles: 0.5,
    windowMonths: 12,
    total: 386,
    violent: 92,
    property: 214,
    society: 80,
    firearmInvolved: 31,
    district: '4',
    neighborhood: 'Downtown West',
    items: [
      { label: 'Simple assault', n: 96 },
      { label: 'Vandalism', n: 74 }
    ],
    other: 216
  }),
  policeDistrict: { district: '4', agency: 'SLMPD', patrolRole: 'SLMPD District 4', isPrimary: true },
  crimeOffenses: {
    scope: '½ mi radius',
    total: 1183,
    windowLabel: '2023–2026 · ½ mi radius',
    items: [
      { label: 'Theft from vehicle', n: 240 },
      { label: 'Vandalism', n: 188 }
    ],
    other: 755,
    byAgainst: { Property: 720, Person: 310, Society: 153 }
  },
  csb311: {
    radiusMiles: 0.25,
    windowMonths: 12,
    total: 268,
    open: 31,
    medianDaysToClose: 12.4,
    windowLabel: 'last 12 months · ¼ mi',
    items: [{ label: 'Illegal dumping', n: 44 }, { label: 'Pothole (arterial)', n: 31 }],
    other: 193
  },
  tornado2025: {
    radiusMiles: 0.5,
    total: 4,
    worstEfScale: 'EF1',
    maxWindMph: 95,
    items: [{ label: 'EF0', n: 3 }, { label: 'EF1', n: 1 }],
    other: 0,
    nearest: { efScale: 'EF1', damage: 'Free-Standing Light Poles, Luminary Poles, Flag Poles', degreeOfDamage: 'Snapped', windMph: 95, miles: 0.21 }
  },
  nearestSiren: {
    name: 'WPS-2800-9',
    address: 'South Poplar Street',
    model: 'WPS-2800-9',
    working: true,
    lastTested: '2026-10-01',
    miles: 0.8
  }
};

const MOCK_VISUALS = {
  neighborhood3d: { dataUrl: TINY_PNG, width: 800, height: 520, isLive: true, lens: 'neighborhood', summary: '1 km model · 245 buildings' },
  contextMap: { dataUrl: TINY_PNG, width: 800, height: 520, tilesLoaded: 12, usedFallback: false }
};

function findZipFilenames(bytes) {
  const names = [];
  const decoder = new TextDecoder();
  for (let i = 0; i < bytes.length - 30; i++) {
    if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x03 && bytes[i + 3] === 0x04) {
      const nameLen = bytes[i + 26] | (bytes[i + 27] << 8);
      if (nameLen > 0 && i + 30 + nameLen <= bytes.length) {
        names.push(decoder.decode(bytes.subarray(i + 30, i + 30 + nameLen)));
      }
    }
  }
  return names;
}

describe('saReportExport & saReportEnrich helpers', () => {
  it('sizes the PDF meter label column so no label can reach the pills', async () => {
    const { jsPDF } = await import('jspdf');
    const { meterLabelColW, METER_LABEL_PT } = await import('../../src/utils/saReportPdf');
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });

    // Every label the shared builder can emit, including the conditional flood row.
    const rows = buildRiskMeterRows({
      lead: { level: 0 },
      vacancy: { level: 0 },
      holc: { level: 0 },
      market: { level: 0 },
      flood: { level: 0 },
      floodRelevant: true
    });
    const labelW = meterLabelColW(doc, rows);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(METER_LABEL_PT);
    // The regression: the pills used to start at a hard-coded x + 64 while
    // "Vacancy & Blight" measures ~80 pt, so the pill rectangles painted over the
    // label glyphs. The column is now measured, so every label ends before them.
    for (const r of rows) {
      const w = doc.getTextWidth(r.label);
      expect(w, `"${r.label}" must fit inside the measured label column`).toBeLessThan(labelW);
      expect(w).toBeGreaterThan(0);
    }
    expect(labelW).toBeGreaterThan(64);
    expect(labelW).toBeLessThanOrEqual(118);
  });

  it('orders the shared meter rows and drops flood unless the address is near a floodplain', () => {
    const info = level => ({ level, word: 'w', meaning: 'm' });
    const all = {
      lead: info(2),
      vacancy: info(1),
      holc: info(3),
      market: info(0),
      flood: info(3)
    };

    // Inland: four rows, no flood filler.
    expect(buildRiskMeterRows({ ...all, floodRelevant: false }).map(r => r.key))
      .toEqual(['lead', 'vacancy', 'holc', 'market']);

    // Riverside: flood earns the fifth slot, last.
    const riverside = buildRiskMeterRows({ ...all, floodRelevant: true });
    expect(riverside.map(r => r.key)).toEqual(['lead', 'vacancy', 'holc', 'market', 'flood']);
    expect(riverside.map(r => r.label)).toEqual([
      'Lead pipes',
      'Vacancy & blight',
      'Redlining legacy',
      'Market strength',
      'Flood'
    ]);

    // Outside the city the MVA has no cluster at all, so the row is absent rather
    // than rendered empty.
    expect(buildRiskMeterRows({ ...all, market: null, floodRelevant: false }).map(r => r.key))
      .toEqual(['lead', 'vacancy', 'holc']);
    expect(buildRiskMeterRows()).toEqual([]);
  });

  it('reads "Checking…" while the stage-2 wave is in flight, never "Couldn\'t load"', async () => {
    const { METER_UNAVAILABLE_WORD, leadPlain, vacancyPlain } = await import('../../src/utils/saPlainLanguage');
    // A null input to the plain functions is ambiguous: mid-flight OR failed.
    // Only the briefing knows which (its `loading` flag), so while loading the
    // builder must swap the failure reading for the pending one -- the failure
    // copy used to show from the card's first paint on a slow connection.
    const args = {
      lead: leadPlain(null),
      vacancy: vacancyPlain(null),
      holc: { level: null, word: 'Ungraded', meaning: 'm' },
      market: { level: 2, word: 'w', meaning: 'm' },
      flood: null,
      floodRelevant: false
    };

    const pendingRows = buildRiskMeterRows({ ...args, loading: true });
    const lead = pendingRows.find(r => r.key === 'lead');
    const vacancy = pendingRows.find(r => r.key === 'vacancy');
    expect(lead.info.word).toBe('Checking…');
    expect(lead.info.pending).toBe(true);
    expect(vacancy.info.word).toBe('Checking…');
    // Settled readings and other no-data words pass through untouched.
    expect(pendingRows.find(r => r.key === 'holc').info.word).toBe('Ungraded');
    expect(pendingRows.find(r => r.key === 'market').info.word).toBe('w');

    // Post-settle (loading false) the same null input is a real failure.
    const settledRows = buildRiskMeterRows({ ...args, loading: false });
    expect(settledRows.find(r => r.key === 'lead').info.word).toBe(METER_UNAVAILABLE_WORD);
    expect(settledRows.find(r => r.key === 'lead').info.pending).toBeUndefined();

    // School rows make the same split.
    expect(buildSchoolRows(null, { loading: true })[0].value).toBe('Checking…');
    expect(buildSchoolRows(null)[0].value).toBe(METER_UNAVAILABLE_WORD);
  });

  it('builds the three nearest-school-by-band rows shared by the page and both exporters', () => {
    const rows = buildSchoolRows({
      elementary: { name: 'LIFT FOR LIFE ACADEMY', type: 'public', level: 'combined', miles: 0.37 },
      middle: { name: 'LIFT FOR LIFE ACADEMY', type: 'public', level: 'combined', miles: 0.37 },
      high: { name: 'Vashon High School', type: 'public', level: 'high', miles: 1.12 }
    });
    expect(rows.map(r => r.key)).toEqual(['school-elementary', 'school-middle', 'school-high']);
    expect(rows.map(r => r.label)).toEqual(['Nearest elementary', 'Nearest middle', 'Nearest high']);
    expect(rows[0].value).toBe('Lift for Life Academy (Public)');
    expect(rows[0].detail).toBe('0.37 mi');
    expect(rows[0].muted).toBe(false);
    // Band membership and vintage both land in the tooltip.
    expect(rows[0].tooltip).toMatch(/elementary K-5/);
    expect(rows[0].tooltip).toMatch(/2024-25/);

    // A combined K-8 school is the nearest candidate for BOTH elementary and
    // middle here -- the point of grade-span overlap rather than filtering
    // on `level` alone.
    expect(rows[0].value).toBe(rows[1].value);

    // A null schoolsByLevel (the fetch never came back, or the collection
    // isn't in this index) still returns exactly three rows, muted with
    // copy that says the lookup failed -- never the raw collection id, and
    // never conflated with "checked and genuinely found nothing".
    const empty = buildSchoolRows(null);
    expect(empty).toHaveLength(3);
    expect(empty.every(r => r.muted)).toBe(true);
    expect(empty[0].value).toBe("Couldn't load this just now");

    // The fetch succeeded (a real object came back) but this one band had no
    // overlapping candidate -- a genuine finding, worded differently from the
    // unavailable case above, and never the old debug-sounding collection name.
    const noMiddleMatch = buildSchoolRows({
      elementary: { name: 'LIFT FOR LIFE ACADEMY', type: 'public', level: 'combined', miles: 0.37 },
      high: { name: 'Vashon High School', type: 'public', level: 'high', miles: 1.12 }
    });
    expect(noMiddleMatch[1].muted).toBe(true);
    expect(noMiddleMatch[1].value).toBe('No school found nearby in the NCES directory');
    expect(noMiddleMatch[1].value).not.toMatch(/area-schools collection/i);
  });

  it('builds the lead and market meters from a live briefing shape', () => {
    const model = buildReportModel({
      location: { label: 'Soulard', lat: 38.6031, lon: -90.1994 },
      briefing: {
        coverage: 'city',
        // Measured at Soulard: 38 service points, 1 flagged; MVA cluster B; inside
        // a mapped floodplain polygon.
        leadService: { total: 38, flagged: 1, lead: 0, unknown: 1, radiusM: 400 },
        marketValue: { cluster: 'B', geoid: '295101276003', snappedM: 0 },
        floodNearby: { within: true, inside: true, distM: 0, radiusM: 250 },
        floodZone: { zone: 'AE', subtype: '100 Year', highRisk: true }
      }
    });
    expect(model.risks.lead.level).toBe(0);
    expect(model.risks.lead.short).toBe('2.6% unknown or lead within ~1/4 mi');
    expect(model.risks.market.word).toBe('Strong market');
    expect(model.riskMeters.map(r => r.key)).toEqual(['lead', 'vacancy', 'holc', 'market', 'flood']);
  });

  it('slugifies place names and builds 314maps filenames with optional template slugs', () => {
    expect(slugifyPlace('1200 Market St, St. Louis!')).toBe('1200-market-st-st-louis');
    expect(slugifyPlace('')).toBe('st-louis');
    expect(buildReportFilename('Old Courthouse', 'pptx', 'overview')).toBe('314maps-old-courthouse.pptx');
    expect(buildReportFilename('Old Courthouse', 'pdf', 'overview')).toBe('314maps-old-courthouse.pdf');
    expect(buildReportFilename('Old Courthouse', 'pptx', 'real-estate')).toBe('314maps-old-courthouse-real-estate.pptx');
    expect(buildReportFilename('Old Courthouse', 'pdf', 'crime-safety')).toBe('314maps-old-courthouse-crime-safety.pdf');
  });

  it('exposes all 5 St. Louis report templates and falls back safely', () => {
    expect(REPORT_TEMPLATES.map(t => t.id)).toEqual([
      'overview',
      'real-estate',
      'land-survey',
      'environment',
      'crime-safety'
    ]);
    expect(getReportTemplate('land-survey').title).toContain('Land & Parcel Survey');
    expect(getReportTemplate('environment').title).toContain('Environment & Equity');
    expect(getReportTemplate('nonexistent').id).toBe('overview');
  });

  it('sanitizes text for WinAnsi PDF fonts and formats currency & geospatial math', () => {
    expect(pdfSafeText('¼-mile — “Old Courthouse”… 38.6270° N · 90.1994° W')).toBe(
      '1/4-mile - "Old Courthouse"... 38.6270° N · 90.1994° W'
    );
    expect(formatCurrency(200000000, true)).toBe('$200.0M');
    expect(formatCurrency(1440)).toBe('$1,440');

    const px = lonLatToWorldPx(-90.1994, 38.627, 15);
    expect(px.x).toBeGreaterThan(1000000);
    expect(px.y).toBeGreaterThan(1000000);

    const scale = computeScaleBar(38.627, 15);
    expect(scale.px).toBeGreaterThanOrEqual(48);
    expect(scale.label).toContain('mi');
    expect(scale.label).not.toMatch(/\d\s*m\b/);

    expect(haversineMiles(38.627, -90.1994, 38.627, -90.1994)).toBe(0);
    expect(bboxDistanceMiles4326({ xmin: -90.3, xmax: -90.1, ymin: 38.5, ymax: 38.7 }, -90.1994, 38.627)).toBe(0);
  });

  it('collapses the padded addresses the city publishes', () => {
    expect(formatStreetAddress('1200   MARKET ST ')).toBe('1200 Market St');
    expect(formatStreetAddress('5700   SUTHERLAND AV ')).toBe('5700 Sutherland Av');
    expect(formatStreetAddress('')).toBe('');
  });

  it('skips enrichment network calls for overview template and enforces withTimeout', async () => {
    const res = await enrichReportData('overview', { location: SAMPLE_LOCATION });
    expect(res).toEqual({ templateId: 'overview', extras: {}, errors: {} });

    await expect(
      withTimeout(new Promise(resolve => setTimeout(resolve, 200)), 15, 'slow-layer')
    ).rejects.toThrow(/timed out/);
  });

  it('builds the canonical St. Louis report model with 13 civic rows, vacancy & redlining risk, and zero github.com links', () => {
    const model = buildReportModel({
      location: SAMPLE_LOCATION,
      briefing: SAMPLE_BRIEFING,
      templateId: 'overview',
      extras: SAMPLE_EXTRAS
    });
    expect(model.civicDirectory).toHaveLength(13);
    expect(model.civicDirectory.map(r => r.label)).toEqual([
      'Municipality / Jurisdiction',
      'Ward (Board of Aldermen)',
      'Neighborhood',
      'Nearest elementary',
      'Nearest middle',
      'Nearest high',
      'Election Precinct',
      'ZIP Code',
      'Census Tract & Income',
      'Historic District',
      'Incentive Districts',
      'Law Enforcement Agency',
      'Nov 2024 President'
    ]);
    // The three nearest-school-by-band rows, built from schoolsByLevel via
    // the shared buildSchoolRows -- not hand-formatted here.
    expect(model.civicDirectory.find(r => r.label === 'Nearest elementary')?.value)
      .toBe('Confluence Preparatory Academy (Public) · 0.28 mi');
    expect(model.civicDirectory.find(r => r.label === 'Nearest high')?.value)
      .toBe('Vashon High School (Public) · 1.12 mi');
    // AE + FLOODWAY is the city layer's most severe combination.
    expect(model.risks.flood.level).toBe(3);
    expect(model.risks.vacancy.level).toBe(3);
    expect(model.risks.holc.level).toBe(3);
    expect(model.risks.holc.grade).toBe('D');
    // The fixture briefing carries no floodNearby signal, so the exported meter set
    // is the unconditional rows only -- flood does not ride along on floodZone alone.
    // It also carries no marketValue at all (the MVA fetch never landed in this
    // fixture); the row now shows up labeled unavailable rather than silently
    // vanishing -- that silent drop was itself a silent-zero-shaped bug.
    expect(model.riskMeters.map(r => r.key)).toEqual(['lead', 'vacancy', 'holc', 'market']);
    expect(model.riskMeters.find(r => r.key === 'market').info.word).toBe("Couldn't load this just now");
    expect(model.zoning.code).toBe('I');
    expect(model.zoning.name).toBe('Central business');
    // The Port Authority overlay is suppressed as a chip; TIF and CID are not.
    expect(model.zoning.overlays.some(o => o.code === 'PA')).toBe(true);
    expect(model.zoning.overlays.some(o => o.code === 'TIF')).toBe(true);
    // The activity band carries 311 requests, crime incidents, and permits
    // (via the trade collections' -joined parquet siblings). None of the
    // three is unavailable here -- the briefing fetched all of them.
    expect(model.activity.calls311.total).toBe(71);
    expect(model.activity.calls311.unavailable).toBe(false);
    expect(model.activity.police.total).toBe(86);
    expect(model.activity.police.unavailable).toBe(false);
    expect(model.activity.permits.total).toBe(14);
    expect(model.activity.permits.unavailable).toBe(false);
    expect(model.activity.permits.totalDetail).toBe('most recent: electrical 2025');
    const expectedSite = `${String(homeConfig.siteUrl).replace(/\/+$/, '')}/`;
    expect(model.shareUrl).toContain(`${expectedSite}#/?at=38.6270,-90.1994`);
    expect(model.shareUrl).not.toContain('github.com');
    expect(BRAND.footer).toContain('314maps');
    expect(BRAND.footer).toContain('Taylor Geospatial');
    expect(BRAND.footer).not.toContain('github.com');
  });

  it('marks a failed Activity fetch as unavailable, never a false zero', () => {
    // This is the exact shape lookupCityInsights/lookupLocation leave behind
    // when a section's fetch rejects post-retry inside the city: the key is
    // present and null, not merely absent. A PDF built from this must say
    // "Data unavailable at export time", not print 0.
    const model = buildReportModel({
      location: { label: '4100 Delmar', subtitle: 'St. Louis, MO 63108', lat: 38.6361, lon: -90.2412 },
      briefing: { ...SAMPLE_BRIEFING, nearby311: null, recentCrime: null, permits: null },
      templateId: 'overview'
    });
    expect(model.activity.calls311.unavailable).toBe(true);
    expect(model.activity.calls311.total).toBe(0);
    expect(model.activity.police.unavailable).toBe(true);
    expect(model.activity.permits.unavailable).toBe(true);
    // A failed fetch must not read the same as a confirmed-quiet corridor.
    expect(model.activity.hasAny).toBe(false);
  });

  it('handles coverage outside the city limits cleanly', () => {
    const subModel = buildReportModel({
      location: { label: 'Clayton', subtitle: 'Clayton, MO', lat: 38.6426, lon: -90.324 },
      briefing: { stage: 1, coverage: 'municipal', municipality: 'CLAYTON', zip: '63105' },
      templateId: 'overview'
    });
    expect(subModel.activity.isSuburban).toBe(true);
    expect(subModel.activity.suburbanCity).toBe('CLAYTON');
    expect(subModel.activity.hasAny).toBe(false);
    expect(subModel.civicDirectory[0].value).toBe('Clayton');
  });

  it('carries the approximate/interpolated-address qualifier into the shared PDF+PPTX header subtitle', () => {
    const approxModel = buildReportModel({
      location: {
        label: '1520 Market St',
        kind: 'address',
        approximate: true,
        rangeLow: 1500,
        rangeHigh: 1598,
        lat: 38.6273,
        lon: -90.1979
      },
      briefing: { stage: 1, coverage: 'city', neighborhoods: [{ name: 'DOWNTOWN', type: 'Neighborhood' }] },
      templateId: 'overview'
    });
    expect(approxModel.approximateNote).toBe('Approximate — within the 1500-1598 block');
    // metaSubtitle is the one field both saReportPdf.js and saReportPptx.js
    // read for the header's second line -- the qualifier must ride along
    // even when a real neighborhood name is also present.
    expect(approxModel.metaSubtitle).toContain('Downtown');
    expect(approxModel.metaSubtitle).toContain('Approximate — within the 1500-1598 block');

    const exactModel = buildReportModel({
      location: { label: '1520 Market St', kind: 'address', lat: 38.6273, lon: -90.1979 },
      briefing: { stage: 1, coverage: 'city', neighborhoods: [{ name: 'DOWNTOWN', type: 'Neighborhood' }] },
      templateId: 'overview'
    });
    expect(exactModel.approximateNote).toBe('');
    expect(exactModel.metaSubtitle).not.toContain('Approximate');
  });

  it('generates valid 4-slide OOXML .pptx blobs with 2 embedded PNGs across all 5 templates', async () => {
    for (const tpl of REPORT_TEMPLATES) {
      const model = buildReportModel({
        location: SAMPLE_LOCATION,
        briefing: SAMPLE_BRIEFING,
        templateId: tpl.id,
        extras: SAMPLE_EXTRAS
      });
      const blob = await buildPptxReport(model, MOCK_VISUALS);
      expect(blob.size).toBeGreaterThan(25000);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      expect(bytes[0]).toBe(0x50);
      expect(bytes[1]).toBe(0x4b);
      const names = findZipFilenames(bytes);
      expect(names).toContain('ppt/slides/slide1.xml');
      expect(names).toContain('ppt/slides/slide2.xml');
      expect(names).toContain('ppt/slides/slide3.xml');
      expect(names).toContain('ppt/slides/slide4.xml');
      const pngs = names.filter(n => /^ppt\/media\/.*\.png$/i.test(n));
      expect(pngs.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('generates valid 2-page .pdf blobs across all 5 templates with zero github.com', async () => {
    for (const tpl of REPORT_TEMPLATES) {
      const model = buildReportModel({
        location: SAMPLE_LOCATION,
        briefing: SAMPLE_BRIEFING,
        templateId: tpl.id,
        extras: SAMPLE_EXTRAS
      });
      const blob = await buildPdfReport(model, MOCK_VISUALS);
      expect(blob.size).toBeGreaterThan(5000);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const header = new TextDecoder().decode(bytes.subarray(0, 8));
      expect(header).toMatch(/^%PDF-1\./);
      const rawText = new TextDecoder('latin1').decode(bytes);
      expect(rawText).toContain('/Count 2');
      expect(rawText.toLowerCase()).not.toContain('github.com');
    }
  });

  it('normalizes SLMPD crime, police districts, ACS connectivity, equity and food retail', async () => {
    const crime = normalizeCityCrime({
      scope: 'College Hill, St. Louis',
      radiusMiles: 0.5,
      windowMonths: 12,
      total: 39,
      violent: 12,
      property: 18,
      society: 9,
      firearmInvolved: 5,
      district: '6',
      neighborhood: 'College Hill',
      items: [{ label: 'Weapons violation', n: 11 }],
      other: 28
    });
    expect(crime.agencyLabel).toContain('SLMPD');
    expect(crime.total).toBe(39);
    expect(crime.offenseItems[0]).toEqual({ label: 'Weapons violation', n: 11 });
    expect(normalizeCityCrime(null)).toBeNull();
    expect(normalizeCityCrime({ total: 0 })).toBeNull();

    const entriesById = new Map();
    const base = 'https://data.source.coop/tge-labs/st-louis-open-data-mirror';

    const pd = await queryPoliceDistrict(base, entriesById, -90.1994, 38.627, async () => [{ DISTNUM: 4, DISTNO: '4' }]);
    expect(pd).toEqual({ district: '4', agency: 'SLMPD', patrolRole: 'SLMPD District 4', isPrimary: true });
    expect(await queryPoliceDistrict(base, entriesById, -90.324, 38.6426, async () => [])).toBeNull();
    expect(normalizePoliceDistrict(null)).toBeNull();
    expect(normalizePoliceDistrict({ DISTNUM: null, DISTNO: null })).toBeNull();

    // Connectivity comes from ACS demand-side fields; the FCC BDC is not mirrored here.
    const bb = await queryBroadband(base, entriesById, -90.211, 38.6774, async () => [{
      geoid: '295101097002',
      pct_no_internet: 31.2,
      pct_no_computer: 18.4,
      pct_hh_no_vehicle: 29.9,
      pct_work_from_home: 3.2
    }]);
    expect(bb.tier).toBe('Severe digital divide');
    expect(bb.pctNoInternet).toBe(31.2);
    expect(normalizeBroadbandHit({ pct_no_internet: 8 }).tier).toBe('Broadly connected');
    expect(normalizeBroadbandHit({ pct_no_internet: 14 }).tier).toBe('Moderate share offline');
    expect(normalizeBroadbandHit(null)).toBeNull();
    expect(normalizeBroadbandHit({ geoid: 'x' })).toBeNull();

    const eq = normalizeTractEquity({ geoid: '295101097002', tract: '29510109700', pct_below_poverty: 34.1, pct_snap: 40 });
    expect(eq.category).toBe('High-poverty block group');
    expect(eq.lowIncome).toBe(true);
    expect(normalizeTractEquity({ geoid: 'x', pct_below_poverty: 5 }).category).toBe('City of St. Louis block group');
    expect(normalizeTractEquity(null)).toBeNull();
  });

  it('classifies Overture food retail and only counts full groceries within half a mile', () => {
    const rows = [
      {
        names: { primary: 'Culinaria' },
        basic_category: 'grocery_store',
        bbox: { xmin: -90.1996, xmax: -90.1996, ymin: 38.6274, ymax: 38.6274 }
      },
      {
        names: { primary: 'Soulard Farmers Market' },
        basic_category: 'farmers_market',
        bbox: { xmin: -90.2024, xmax: -90.2024, ymin: 38.6098, ymax: 38.6098 }
      },
      {
        names: { primary: 'Corner Mart' },
        basic_category: 'convenience_store',
        bbox: { xmin: -90.2, xmax: -90.2, ymin: 38.628, ymax: 38.628 }
      },
      {
        names: { primary: 'Pappy’s Smokehouse' },
        basic_category: 'barbecue_restaurant',
        bbox: { xmin: -90.2101, xmax: -90.2101, ymin: 38.6342, ymax: 38.6342 }
      }
    ];
    const res = summarizeFoodRetailRows(rows, -90.1994, 38.627);
    // The barbecue restaurant is not food retail; the convenience store is food
    // retail but not a full grocery, and the farmers market is over half a mile away.
    expect(res.groceryWithinHalfMi).toBe(1);
    expect(res.groceries.map(g => g.name)).toEqual(['Culinaria', 'Soulard Farmers Market']);
    expect(res.nearestRetailers[0].name).toBe('Culinaria');
    expect(res.nearestRetailers.some(r => /Pappy/.test(r.name))).toBe(false);
  });

  it('generates crime-safety PDF and PPTX reports cleanly inside and outside the city', async () => {
    const scenarios = [
      {
        location: SAMPLE_LOCATION,
        briefing: SAMPLE_BRIEFING,
        extras: SAMPLE_EXTRAS
      },
      {
        location: { label: 'College Hill', subtitle: 'North City, St. Louis, MO', lat: 38.6774, lon: -90.211 },
        briefing: {
          stage: 1,
          coverage: 'city',
          municipality: 'City of St. Louis',
          zip: '63107',
          ward: { number: '14', name: 'Ward 14' },
          neighborhoods: [{ name: 'College Hill', type: 'Neighborhood' }]
        },
        extras: {
          cityCrime: null,
          policeDistrict: null,
          crimeOffenses: SAMPLE_EXTRAS.crimeOffenses,
          csb311: SAMPLE_EXTRAS.csb311,
          tornado2025: SAMPLE_EXTRAS.tornado2025,
          nearestSiren: SAMPLE_EXTRAS.nearestSiren,
          vacancyArea: SAMPLE_EXTRAS.vacancyArea,
          landBank: SAMPLE_EXTRAS.landBank
        }
      },
      {
        location: { label: 'Clayton', subtitle: 'Clayton, MO', lat: 38.6426, lon: -90.324 },
        briefing: { stage: 1, coverage: 'municipal', municipality: 'CLAYTON' },
        extras: { cityCrime: null, policeDistrict: null }
      }
    ];

    for (const sc of scenarios) {
      const model = buildReportModel({
        location: sc.location,
        briefing: sc.briefing,
        templateId: 'crime-safety',
        extras: sc.extras
      });
      expect(model.sources.some(s => s.id === 'crime')).toBe(true);
      expect(model.sources.some(s => s.id === 'csb-311-requests')).toBe(true);
      expect(model.sources.some(s => s.id === 'tornado-damage-2025')).toBe(true);

      const pptxBlob = await buildPptxReport(model, MOCK_VISUALS);
      expect(pptxBlob.size).toBeGreaterThan(25000);
      const pptxNames = findZipFilenames(new Uint8Array(await pptxBlob.arrayBuffer()));
      expect(pptxNames).toContain('ppt/slides/slide3.xml');
      expect(pptxNames).toContain('ppt/slides/slide4.xml');

      const pdfBlob = await buildPdfReport(model, MOCK_VISUALS);
      expect(pdfBlob.size).toBeGreaterThan(5000);
      const rawPdf = new TextDecoder('latin1').decode(new Uint8Array(await pdfBlob.arrayBuffer()));
      expect(rawPdf).toContain('/Count 2');
      expect(rawPdf.toLowerCase()).not.toContain('github.com');
    }
  });
});
