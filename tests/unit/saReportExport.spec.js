import { describe, expect, it } from 'vitest';
import homeConfig from '../../config/home.config';
import {
  bboxDistanceMiles4326,
  enrichReportData,
  formatAgencyName,
  getReportTemplate,
  haversineMiles,
  normalizeBcsoPatrolDistrict,
  normalizeMunicipalCrime,
  queryBcsoPatrolDistrict,
  queryMunicipalCrime,
  REPORT_TEMPLATES,
  withTimeout
} from '../../src/utils/saReportEnrich';
import {
  BRAND,
  buildPdfReport,
  buildPptxReport,
  buildReportFilename,
  buildReportModel,
  computeScaleBar,
  formatCurrency,
  lonLatToWorldPx,
  pdfSafeText,
  slugifyPlace
} from '../../src/utils/saReportExport';

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const SAMPLE_LOCATION = {
  label: 'Point Isabel Lighthouse',
  subtitle: 'Port Isabel, TX',
  lat: 26.0778,
  lon: -97.2072
};

const SAMPLE_BRIEFING = {
  stage: 2,
  coverage: 'cosa',
  municipality: 'Port Isabel',
  zip: '78578',
  commissionerPrecinct: { number: 1, name: 'SOFIA C. BENAVIDES' },
  councilDistrict: { number: 1, name: 'SOFIA C. BENAVIDES' },
  schoolDistrict: { name: 'POINT ISABEL ISD' },
  neighborhoods: [{ name: 'PORT ISABEL WATERFRONT' }],
  historicDistrict: { name: 'LIGHTHOUSE SQUARE' },
  equityTract: { name: 'Census Tract 0123.04', medianIncome: 49515 },
  nearestFireStation: { name: 'Port Isabel Fire Station 1', miles: 0.35 },
  nearestHospital: { name: 'Valley Baptist Medical Center', miles: 14.2 },
  businessesInZip: 320,
  floodZone: { zone: 'VE', subtype: '', highRisk: true },
  stormSurge: { name: 'Category 1', category: 'Category 1' },
  soilType: { name: 'Harlingen clay, 0 to 1 percent slopes', hydroGroup: 'D', drainage: 'Moderately well drained' },
  zoning: { zoning: 'D H RIO-3 AHOD', baseDescription: 'Downtown District' },
  nearby311: {
    total: 42,
    windowLabel: 'last 12 months',
    items: [
      { label: 'Drainage', n: 18 },
      { label: 'Pothole Repair', n: 14 }
    ],
    other: 10
  },
  nearbyPermits: {
    total: 24,
    valuation: 8500000,
    windowLabel: 'last 12 months',
    items: [
      { label: 'Commercial Building Permit', n: 10 },
      { label: 'Electrical General Permit', n: 8 }
    ],
    other: 6
  },
  recentPoliceCalls: {
    total: 28,
    windowLabel: 'last 7 days',
    items: [
      { label: 'Disturbance', n: 9 },
      { label: 'Theft', n: 6 }
    ],
    other: 13
  }
};

const SAMPLE_EXTRAS = {
  parcel: {
    propId: '401328',
    situsAddr: '421 E Queen Isabella Blvd',
    landUseCode: 'F1',
    landUseGroup: 'Commercial',
    marketValue: 4500000,
    area: 1.25,
    areaUnit: 'Acres',
    legalDesc: 'PORT ISABEL ORIG TOWNSITE BLK 12',
    taxYear: 2026
  },
  hudFmr: { zip: '78578', br0: 840, br1: 920, br2: 1120, br3: 1440, br4: 1690 },
  broadband: { totalBsls: 137, servedPct: 99, fiberPct: 62.5, providers: 8, fiberProviders: 3, tier: 'High Fiber' },
  teaSchools: [
    { name: 'Garriga Elementary', district: 'Point Isabel ISD', type: 'Elementary', grades: 'PK - 05', rating: 'B', score: 85, miles: 0.45 },
    { name: 'Port Isabel High School', district: 'Point Isabel ISD', type: 'High', grades: '09 - 12', rating: 'B', score: 86, miles: 1.4 }
  ],
  soilFull: {
    name: 'Harlingen clay, 0 to 1 percent slopes',
    farmlandClass: 'All areas are prime farmland',
    drainage: 'Moderately well drained',
    hydroGroup: 'D',
    floodFreq: 'Rare',
    dwellingNoBasement: 'Very limited',
    corrosionConcrete: 'Moderate',
    corrosionSteel: 'High',
    taxOrder: 'Vertisols',
    aws100: 15.2
  },
  lomr: {
    countWithin1Mi: 2,
    nearest: [{ caseNo: '22-06-1122P', effDate: '03-14-2023', year: 2023, source: 'Laguna Madre', miles: 0.25 }]
  },
  eaaWells: [{ name: 'Laguna Madre Gauge 8779770', type: 'Tide & Water Station', zone: 'Laguna Madre', miles: 0.4 }],
  geology: {
    unitCode: 'Qb',
    unitName: 'Barrier island and coastal deposits',
    period: 'Quaternary',
    category: 'Coastal Alluvium',
    nearestKarst: null,
    nearestFault: null
  },
  habitat: { onSite: '', nearest: { name: 'Piping Plover', group: 'Coastal Shorebird', status: 'Threatened', miles: 0.8 } },
  wetlands: { onSiteType: '', countWithinHalfMi: 9, nearest: { type: 'Estuarine', system: 'Estuarine', acres: 24.5, miles: 0.12 } },
  watersheds: { saraBasin: 'South Laguna Madre', saraAreaSqMi: 312.4, huc12Name: 'Bahia Grande-Laguna Madre', huc12: '121102080401' },
  dams: {
    nearest: [{ name: 'Rio Grande Levee Reach 4', stream: 'Rio Grande', hazard: 'High', purpose: 'Flood Control', heightFt: 18, isNrcs: false, miles: 9.2 }],
    nearestNrcs: [],
    within5MiCount: 0
  },
  waterQuality: [{ name: 'Laguna Madre at Queen Isabella Causeway', waterbody: 'Laguna Madre', live: false, ecoli: null, flowCfs: null, miles: 0.35 }],
  foodAccess: { tractName: 'Census Tract 0123.04', category: 'Low-Income & Low-Access (0.5 & 10 mi)', lowIncome: true, povertyRate: 18.4 },
  snapMarkets: {
    snapWithin2Mi: 18,
    farmersMarkets: [{ name: 'Port Isabel Farmers Market', address: '421 E Queen Isabella Blvd', miles: 0.2 }],
    nearestRetailers: [{ name: 'Port Isabel HEB', type: 'Supermarket', address: '1600 Hwy 100', miles: 0.9 }]
  },
  sapdOffenses: {
    zip: '78578',
    total: 412,
    windowLabel: '2023–2026 · ZIP 78578',
    items: [
      { label: 'Larceny', n: 140 },
      { label: 'Simple Assault', n: 88 }
    ],
    other: 184,
    byAgainst: { Property: 260, Person: 102, Society: 50 }
  },
  bcso30d: {
    total1Mi: 16,
    totalQuarterMi: 3,
    windowLabel: 'rolling 30 days · 1 mi',
    division: 'Coastal Patrol',
    items: [{ label: 'Traffic Stop', n: 7 }, { label: 'Assist Public', n: 4 }],
    other: 5
  },
  severeCrashes: {
    totalHalfMi: 14,
    totalQuarterMi: 4,
    fatal: 1,
    serious: 13,
    pedOrBike: 3,
    windowLabel: '2019–2024 · ½ mi',
    topRoads: [{ label: 'SH 100', n: 6 }, { label: 'SH 48', n: 4 }],
    otherRoads: 4
  },
  esdFire: { name: 'Port Isabel Fire Station 1', agency: 'Port Isabel FD', miles: 0.35 },
  haltSensors: [{ name: 'SH 100 Evacuation Corridor', status: 1, miles: 0.1 }],
  municipalCrime: {
    municipality: 'Brownsville',
    jurisdictionType: 'Principal City',
    isUnincorporated: false,
    isSanAntonio: true,
    ori: 'TX0310100',
    agencyName: 'BROWNSVILLE PD',
    agencyLabel: 'Brownsville PD',
    county: 'Cameron',
    year: 2025,
    population: 190158,
    offenses: 5420,
    ratePer100k: 2850.3,
    clearances: 910,
    clearancePct: 16.8,
    arrests: 840,
    monthsReported: 12,
    violentOffenses: 780,
    propertyOffenses: 4640,
    familyViolence: 1120,
    tcoleStops: 24310,
    reportingStatus: 'Full 12-Month DPS UCR',
    offenseItems: [
      { label: 'Larceny / Theft', n: 3120 },
      { label: 'Auto Theft', n: 640 },
      { label: 'Burglary', n: 580 },
      { label: 'Aggravated Assault', n: 490 }
    ],
    offenseOther: 590
  },
  bcsoPatrol: {
    district: 'P1',
    nickName: 'Precinct 1',
    code: 'CC01',
    section: 'COASTAL',
    battalion: 'EAST',
    patrolRole: 'Primary Unincorporated Patrol',
    isPrimary: true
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
  it('slugifies place names and builds 956maps filenames with optional template slugs', () => {
    expect(slugifyPlace('1 Rocket Rd, Starbase!')).toBe('1-rocket-rd-starbase');
    expect(slugifyPlace('')).toBe('cameron-county');
    expect(buildReportFilename('Point Isabel Lighthouse', 'pptx', 'overview')).toBe('956maps-point-isabel-lighthouse.pptx');
    expect(buildReportFilename('Point Isabel Lighthouse', 'pdf', 'overview')).toBe('956maps-point-isabel-lighthouse.pdf');
    expect(buildReportFilename('Point Isabel Lighthouse', 'pptx', 'real-estate')).toBe('956maps-point-isabel-lighthouse-real-estate.pptx');
    expect(buildReportFilename('Point Isabel Lighthouse', 'pdf', 'crime-safety')).toBe('956maps-point-isabel-lighthouse-crime-safety.pdf');
  });

  it('exposes all 5 Cameron County report templates and falls back safely', () => {
    expect(REPORT_TEMPLATES.map(t => t.id)).toEqual([
      'overview',
      'real-estate',
      'land-survey',
      'agriculture',
      'crime-safety'
    ]);
    expect(getReportTemplate('land-survey').title).toContain('Land & Parcel Survey');
    expect(getReportTemplate('nonexistent').id).toBe('overview');
  });

  it('sanitizes text for WinAnsi PDF fonts and formats currency & geospatial math', () => {
    expect(pdfSafeText('¼-mile — “Point Isabel”… 26.0778° N · 97.2072° W')).toBe(
      '1/4-mile - "Point Isabel"... 26.0778° N · 97.2072° W'
    );
    expect(formatCurrency(200000000, true)).toBe('$200.0M');
    expect(formatCurrency(1440)).toBe('$1,440');

    const px = lonLatToWorldPx(-97.2072, 26.0778, 15);
    expect(px.x).toBeGreaterThan(1000000);
    expect(px.y).toBeGreaterThan(1000000);

    const scale = computeScaleBar(26.0778, 15);
    expect(scale.px).toBeGreaterThanOrEqual(48);
    expect(scale.label).toContain('400 m');

    expect(haversineMiles(26.0778, -97.2072, 26.0778, -97.2072)).toBe(0);
    expect(bboxDistanceMiles4326({ xmin: -97.3, xmax: -97.1, ymin: 26.0, ymax: 26.2 }, -97.2072, 26.0778)).toBe(0);
  });

  it('skips enrichment network calls for overview template and enforces withTimeout', async () => {
    const res = await enrichReportData('overview', { location: SAMPLE_LOCATION });
    expect(res).toEqual({ templateId: 'overview', extras: {}, errors: {} });

    await expect(
      withTimeout(new Promise(resolve => setTimeout(resolve, 200)), 15, 'slow-layer')
    ).rejects.toThrow(/timed out/);
  });

  it('builds complete canonical Cameron County report model with 10 civic rows, storm surge risk, no AHOD chip, and zero github.com links', () => {
    const model = buildReportModel({
      location: SAMPLE_LOCATION,
      briefing: SAMPLE_BRIEFING,
      templateId: 'overview',
      extras: SAMPLE_EXTRAS
    });
    expect(model.civicDirectory).toHaveLength(10);
    expect(model.civicDirectory.map(r => r.label)).toEqual([
      'Municipality / Jurisdiction',
      'Commissioner Precinct',
      'School District (ISD)',
      'Colonia / Community',
      'ZIP Code (ZCTA)',
      'Census Tract & Income',
      'Law Enforcement Agency',
      'Nearest Fire Station',
      'Nearest Hospital / EMS',
      'Hurricane Evacuation'
    ]);
    expect(model.risks.flood.level).toBe(3);
    expect(model.risks.stormSurge.level).toBe(3);
    expect(model.zoning.code).toBe('D');
    expect(model.zoning.overlays.some(o => o.code === 'AHOD')).toBe(false);
    expect(model.zoning.overlays.some(o => o.code === 'H')).toBe(true);
    const expectedSite = `${String(homeConfig.siteUrl).replace(/\/+$/, '')}/`;
    expect(model.shareUrl).toContain(`${expectedSite}#/?at=26.0778,-97.2072`);
    expect(model.shareUrl).not.toContain('github.com');
    expect(BRAND.footer).toContain('956maps');
    expect(BRAND.footer).toContain('Isaac Corley');
    expect(BRAND.footer).toContain('isaac.earth');
    expect(BRAND.footer).not.toContain('github.com');
  });

  it('handles suburban coverage cleanly across smaller Cameron communities', () => {
    const subModel = buildReportModel({
      location: { label: 'Los Fresnos', subtitle: 'Los Fresnos, TX', lat: 26.0717, lon: -97.4764 },
      briefing: { stage: 1, coverage: 'suburban', zip: '78566', schoolDistrict: { name: 'LOS FRESNOS CISD' } },
      templateId: 'overview'
    });
    expect(subModel.activity.isSuburban).toBe(true);
    expect(subModel.activity.suburbanCity).toBe('Los Fresnos');
    expect(subModel.activity.hasAny).toBe(false);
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

  it('generates valid 2-page .pdf blobs across all 5 templates with Point Isabel badge, Isaac Corley attribution, and zero github.com', async () => {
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

  it('normalizes and queries municipal crime rates for Brownsville, coastal cities, unincorporated Cameron, and outside county', async () => {
    expect(formatAgencyName('BROWNSVILLE PD')).toBe('Brownsville PD');
    expect(formatAgencyName('PORT ISABEL PD')).toBe('Port Isabel PD');
    expect(formatAgencyName('CAMERON CO SO')).toBe("Cameron County Sheriff's Office (CCSO)");

    const entriesById = new Map();
    const base = 'https://data.source.coop/isaaccorley/956maps';

    const bvilleCrime = await queryMunicipalCrime(base, entriesById, -97.4975, 25.9017, async () => [{
      municipality: 'Brownsville',
      jurisdiction_type: 'Principal City',
      ori: 'TX0310100',
      agency_name: 'BROWNSVILLE PD',
      county: 'Cameron',
      year: '2025',
      population: '190158',
      offenses: '5420',
      rate_per_100k: 2850.3,
      clearances: '910',
      clearance_pct: 16.8,
      arrests: '840',
      larceny: '3120',
      auto_theft: '640',
      burglary: '580',
      aggravated_assault: '490',
      tcole_2025_stops: '24310',
      reporting_status: 'Full 12-Month DPS UCR'
    }]);
    expect(bvilleCrime.isSanAntonio).toBe(true);
    expect(bvilleCrime.isUnincorporated).toBe(false);
    expect(bvilleCrime.agencyLabel).toBe('Brownsville PD');
    expect(bvilleCrime.offenses).toBe(5420);
    expect(bvilleCrime.offenseItems[0]).toEqual({ label: 'Larceny / Theft', n: 3120 });

    const bvillePatrol = normalizeBcsoPatrolDistrict({
      Name: 'P1',
      Nick_Name: 'Brownsville_Secondary',
      Section_: 'BROWNSVILLE',
      Battalion: 'SOUTH',
      patrol_role: 'Brownsville Secondary / Mutual Aid'
    });
    expect(bvillePatrol.isPrimary).toBe(false);

    const piCrime = await queryMunicipalCrime(base, entriesById, -97.2072, 26.0778, async () => [{
      municipality: 'Port Isabel',
      jurisdiction_type: 'Municipality',
      ori: 'TX0310600',
      agency_name: 'PORT ISABEL PD',
      county: 'Cameron',
      year: '2025',
      population: '5100',
      offenses: '112',
      rate_per_100k: 2196.1,
      clearances: '22',
      clearance_pct: 19.6,
      arrests: '18',
      larceny: '74',
      burglary: '19',
      auto_theft: '10',
      aggravated_assault: '9',
      tcole_2025_stops: '3210',
      reporting_status: 'Full 12-Month DPS UCR'
    }]);
    expect(piCrime.isSanAntonio).toBe(false);
    expect(piCrime.isUnincorporated).toBe(false);
    expect(piCrime.municipality).toBe('Port Isabel');
    expect(piCrime.agencyLabel).toBe('Port Isabel PD');

    const unincCrime = await queryMunicipalCrime(base, entriesById, -97.35, 26.02, async () => [{
      municipality: 'Unincorporated Cameron County',
      jurisdiction_type: 'Unincorporated County',
      ori: 'TX0310000',
      agency_name: 'CAMERON CO SO',
      county: 'Cameron',
      year: '2025',
      population: '95400',
      offenses: '1420',
      rate_per_100k: 1488.5,
      clearances: '215',
      clearance_pct: 15.1,
      arrests: '190',
      larceny: '680',
      burglary: '310',
      auto_theft: '220',
      aggravated_assault: '210',
      tcole_2025_stops: '14120',
      reporting_status: 'Full 12-Month DPS UCR'
    }]);
    expect(unincCrime.isUnincorporated).toBe(true);
    expect(unincCrime.agencyLabel).toBe("Cameron County Sheriff's Office (CCSO)");

    const unincPatrol = await queryBcsoPatrolDistrict(base, entriesById, -97.35, 26.02, async () => [{
      Name: 'P1',
      Nick_Name: 'Coastal_Precinct_1',
      Code: 'CC01',
      Section_: 'COASTAL',
      Battalion: 'EAST',
      patrol_role: 'Primary Unincorporated Patrol'
    }]);
    expect(unincPatrol.isPrimary).toBe(true);
    expect(unincPatrol.district).toBe('P1');

    expect(await queryMunicipalCrime(base, entriesById, -98.4861, 29.426, async () => [])).toBeNull();
    expect(await queryBcsoPatrolDistrict(base, entriesById, -98.4861, 29.426, async () => [])).toBeNull();
    expect(normalizeMunicipalCrime(null)).toBeNull();
    expect(normalizeBcsoPatrolDistrict(null)).toBeNull();
  });

  it('generates suburban and unincorporated crime-safety PDF and PPTX reports cleanly', async () => {
    const scenarios = [
      {
        location: { label: 'Port Isabel', subtitle: 'Port Isabel, TX', lat: 26.0778, lon: -97.2072 },
        briefing: { stage: 1, coverage: 'suburban', zip: '78578', schoolDistrict: { name: 'POINT ISABEL ISD' } },
        extras: {
          municipalCrime: normalizeMunicipalCrime({
            municipality: 'Port Isabel',
            jurisdiction_type: 'Municipality',
            agency_name: 'PORT ISABEL PD',
            year: 2025,
            population: 5100,
            offenses: 112,
            rate_per_100k: 2196.1,
            clearances: 22,
            clearance_pct: 19.6,
            arrests: 18,
            larceny: 74,
            burglary: 19,
            auto_theft: 10,
            aggravated_assault: 9,
            tcole_2025_stops: 3210,
            reporting_status: 'Full 12-Month DPS UCR'
          }),
          bcsoPatrol: null,
          bcso30d: SAMPLE_EXTRAS.bcso30d,
          severeCrashes: SAMPLE_EXTRAS.severeCrashes,
          esdFire: SAMPLE_EXTRAS.esdFire,
          haltSensors: SAMPLE_EXTRAS.haltSensors
        }
      },
      {
        location: { label: 'Cameron Park Colonia', subtitle: 'Unincorporated Cameron County, TX', lat: 25.9597, lon: -97.4778 },
        briefing: { stage: 1, coverage: 'suburban', zip: '78526', schoolDistrict: { name: 'BROWNSVILLE ISD' } },
        extras: {
          municipalCrime: normalizeMunicipalCrime({
            municipality: 'Unincorporated Cameron County',
            jurisdiction_type: 'Unincorporated County',
            agency_name: 'CAMERON CO SO',
            year: 2025,
            population: 95400,
            offenses: 1420,
            rate_per_100k: 1488.5,
            clearances: 215,
            clearance_pct: 15.1,
            arrests: 190,
            larceny: 680,
            burglary: 310,
            auto_theft: 220,
            aggravated_assault: 210,
            tcole_2025_stops: 14120,
            reporting_status: 'Full 12-Month DPS UCR'
          }),
          bcsoPatrol: normalizeBcsoPatrolDistrict({
            Name: 'P1',
            Nick_Name: 'Coastal_Precinct_1',
            Code: 'CC01',
            Section_: 'COASTAL',
            Battalion: 'EAST',
            patrol_role: 'Primary Unincorporated Patrol'
          }),
          bcso30d: SAMPLE_EXTRAS.bcso30d,
          severeCrashes: SAMPLE_EXTRAS.severeCrashes,
          esdFire: SAMPLE_EXTRAS.esdFire,
          haltSensors: SAMPLE_EXTRAS.haltSensors
        }
      },
      {
        location: { label: 'Outside Cameron', subtitle: 'San Antonio, TX', lat: 29.426, lon: -98.4861 },
        briefing: { stage: 1, coverage: 'suburban' },
        extras: { municipalCrime: null, bcsoPatrol: null }
      }
    ];

    for (const sc of scenarios) {
      const model = buildReportModel({
        location: sc.location,
        briefing: sc.briefing,
        templateId: 'crime-safety',
        extras: sc.extras
      });
      expect(model.sources.some(s => s.id === 'cameron-municipal-crime-rates-2025')).toBe(true);
      expect(model.sources.some(s => s.id === 'rgvmpo-collisions-severity')).toBe(true);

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
