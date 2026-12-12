import { describe, expect, it } from 'vitest';
import {
  RISK_COLORS,
  aquiferPlain,
  buildTakeaway,
  callTypePlain,
  floodPlain,
  formatFieldValue,
  humanCase,
  isIdField,
  soilPlain,
  stationPlain,
  stormSurgePlain,
  substationPlain,
  takeaway,
  zoningPlain
} from '../../src/utils/saPlainLanguage';

describe('saPlainLanguage', () => {
  describe('floodPlain', () => {
    it('classifies unshaded Zone X as minimal risk (level 0)', () => {
      const f = floodPlain('X', 'AREA OF MINIMAL FLOOD HAZARD', 'F');
      expect(f.level).toBe(0);
      expect(f.word).toBe('Minimal');
      expect(f.code).toBe('FEMA Zone X');
      expect(f.color).toBe(RISK_COLORS[0]);
      expect(f.meaning).not.toContain('AREA OF MINIMAL');
    });

    it('classifies shaded Zone X / 0.2% / 1% future as moderate risk (level 1) with distinct labels', () => {
      const f1 = floodPlain('X', '0.2 PCT ANNUAL CHANCE FLOOD HAZARD', 'F');
      expect(f1.level).toBe(1);
      expect(f1.word).toBe('Moderate');
      expect(f1.short).toBe('500-year floodplain');
      expect(f1.color).toBe('#e6c27a');

      const f2 = floodPlain('X', '1 PCT FUTURE CONDITIONS', 'F');
      expect(f2.level).toBe(1);
      expect(f2.short).toBe('Future 100-year floodplain');
      expect(f2.meaning).toContain('future-conditions 1%');

      const f3 = floodPlain('X', '1 PCT DEPTH LESS THAN 1 FOOT', 'F');
      expect(f3.level).toBe(1);
      expect(f3.short).toContain('<1 ft');
    });

    it('classifies A/AE/AH/AO/AR and SFHA=T as high risk (level 2)', () => {
      for (const z of ['A', 'AE', 'AH', 'AO', 'AR']) {
        const f = floodPlain(z, '', 'T');
        expect(f.level).toBe(2);
        expect(f.word).toBe('High');
        expect(f.color).toBe('#cf7440');
        expect(f.meaning).toContain('26%');
      }
    });

    it('classifies FLOODWAY subtype and coastal V/VE wave zones as very high risk (level 3)', () => {
      const fw = floodPlain('AE', 'FLOODWAY', 'T');
      expect(fw.level).toBe(3);
      expect(fw.word).toBe('Very high');
      expect(fw.short).toBe('Floodway');
      expect(fw.color).toBe('#a84220');

      const ve = floodPlain('VE', '', 'T');
      expect(ve.level).toBe(3);
      expect(ve.short).toBe('Coastal wave hazard');
      expect(ve.meaning).toContain('3+ ft storm waves');
    });

    it('returns null level for Zone D or missing zone', () => {
      expect(floodPlain('D').level).toBeNull();
      expect(floodPlain('').level).toBeNull();
      expect(floodPlain(null).word).toBe('Not mapped');
    });
  });

  describe('stormSurgePlain & aquiferPlain compatibility', () => {
    it('maps NOAA SLOSH hurricane storm-surge categories & evacuation zones to levels 0-3', () => {
      expect(stormSurgePlain('None')).toMatchObject({ level: 0, word: 'Low' });
      expect(stormSurgePlain('Category 5')).toMatchObject({ level: 1, word: 'Moderate' });
      expect(stormSurgePlain('Category 3')).toMatchObject({ level: 2, word: 'High' });
      expect(stormSurgePlain('Category 1')).toMatchObject({ level: 3, word: 'Very high' });
      expect(stormSurgePlain('Evacuation Zone A')).toMatchObject({ level: 3, word: 'Very high' });
      expect(stormSurgePlain('')).toMatchObject({ level: null, word: 'Not mapped' });
      expect(aquiferPlain('Category 1')).toEqual(stormSurgePlain('Category 1'));
    });
  });

  describe('soilPlain', () => {
    it('applies clay heuristic for Rio Grande delta clays and strips slope suffix', () => {
      const s = soilPlain({
        name: 'Harlingen clay, 0 to 1 percent slopes',
        hydroGroup: 'D',
        drainage: 'MODERATELY WELL DRAINED'
      });
      expect(s.level).toBe(2);
      expect(s.word).toBe('Likely high');
      expect(s.likely).toBe(true);
      expect(s.displayName).toBe('Harlingen clay');
      expect(s.slope).toBe('0 to 1 percent slopes');
      expect(s.hydroMeaning).toContain('Dense clay');
      expect(s.meaning).toContain('foundation');
    });

    it('handles dual hydrologic groups (C/D) and silty clay loam as moderate', () => {
      const s = soilPlain({ name: 'Rio Grande silt loam, 0 to 1 percent slopes', hydroGroup: 'C/D' });
      expect(s.level).toBe(1);
      expect(s.word).toBe('Likely moderate');
      expect(s.displayName).toBe('Rio Grande silt loam');
    });

    it('upgrades to exact ratings when SSURGO lep_r is supplied', () => {
      expect(soilPlain({ name: 'Galveston fine sand', hydroGroup: 'A', lep: 1.5 })).toMatchObject({
        level: 0,
        word: 'Low',
        likely: false
      });
      expect(soilPlain({ name: 'Laredo silty clay loam', hydroGroup: 'C', lep: 4.5 })).toMatchObject({
        level: 1,
        word: 'Moderate',
        likely: false
      });
      expect(soilPlain({ name: 'Harlingen clay', hydroGroup: 'D', lep: 7.5 })).toMatchObject({
        level: 2,
        word: 'High',
        likely: false
      });
      expect(soilPlain({ name: 'Benito clay', hydroGroup: 'D', lep: 10.2 })).toMatchObject({
        level: 3,
        word: 'Very high',
        likely: false
      });
    });

    it('returns null level when empty', () => {
      expect(soilPlain({}).level).toBeNull();
    });
  });

  describe('zoningPlain', () => {
    it('translates municipal base zoning codes and overlays, suppressing AHOD chip', () => {
      const z = zoningPlain('C-2 H RIO-3 AHOD');
      expect(z.base.code).toBe('C-2');
      expect(z.base.name).toBe('General commercial');
      expect(z.base.family).toBe('Commercial');
      expect(z.overlays.map(o => o.code)).toEqual(['H', 'RIO-3', 'AHOD']);
      expect(z.visibleOverlays.map(o => o.code)).toEqual(['H', 'RIO-3']);
      expect(z.hiddenOverlays.map(o => o.code)).toEqual(['AHOD']);
    });

    it('handles Downtown, IDZ, R-6, MF-33, C-3NA, C-3R, O-1.5, I-2, UZROW, and OCL', () => {
      expect(zoningPlain('D').base).toMatchObject({ code: 'D', name: 'Downtown', family: 'Mixed & downtown' });
      expect(zoningPlain('IDZ-2').base).toMatchObject({ code: 'IDZ-2', name: 'Infill development' });
      expect(zoningPlain('R-6 CD').base.meaning).toContain('6,000 sq ft');
      expect(zoningPlain('R-6 CD').visibleOverlays[0].code).toBe('CD');
      expect(zoningPlain('MF-33').base.meaning).toContain('33 units per acre');
      expect(zoningPlain('C-3NA').base.modifier).toBe('No alcohol sales');
      expect(zoningPlain('C-3R').base.modifier).toBe('Restricted alcohol sales');
      expect(zoningPlain('O-1.5').base.meaning).toContain('mid-rise');
      expect(zoningPlain('I-2').base.name).toBe('Heavy industrial');
      expect(zoningPlain('UZROW').base.name).toBe('Street right-of-way');
      expect(zoningPlain('OCL').base.name).toBe('Unincorporated county');
    });

    it('merges specDistrict overlays without duplicates', () => {
      const z = zoningPlain('D H', { specDistrict: 'H RIO-2 CD' });
      expect(z.visibleOverlays.map(o => o.code)).toEqual(['H', 'RIO-2', 'CD']);
    });
  });

  describe('callTypePlain, humanCase, and ID formatting', () => {
    it('translates civic request and permit types cleanly', () => {
      expect(callTypePlain('Patrol By')).toBe('Patrol requested');
      expect(callTypePlain('Dockless Vehicle')).toBe('Scooters & dockless vehicles');
      expect(callTypePlain('Electrical General Permit')).toBe('Electrical');
      expect(callTypePlain('Plumbing General Permit')).toBe('Plumbing');
      expect(callTypePlain('DISTURBANCE')).toBe('Disturbance');
      expect(stationPlain('FS01')).toBe('Fire Station 1');
      expect(substationPlain('BROWNSVILLE CENTRAL')).toBe('Brownsville Central substation');
    });

    it('normalizes ALL-CAPS while preserving RGV/Cameron acronyms and never adding commas to IDs', () => {
      expect(humanCase('BPD DOWNTOWN')).toBe('BPD Downtown');
      expect(humanCase('CCSO PORT ISABEL')).toBe('CCSO Port Isabel');
      expect(humanCase('BROWNSVILLE ISD')).toBe('Brownsville ISD');
      expect(humanCase('UTRGV BROWNSVILLE')).toBe('UTRGV Brownsville');
      expect(humanCase('102002412700')).toBe('102002412700');
      expect(isIdField('Case ID')).toBe(true);
      expect(isIdField('CASEID')).toBe(true);
      expect(isIdField('PROP_ID')).toBe(true);
      expect(isIdField('OBJECTID')).toBe(true);
      expect(isIdField('ZIP')).toBe(true);
      expect(formatFieldValue('Case ID', 102002412700)).toBe('102002412700');
      expect(formatFieldValue('SQFEET', 12400)).toBe('12,400');
    });
  });

  describe('buildTakeaway / takeaway', () => {
    it('produces a concise editorial summary for Downtown Brownsville', () => {
      const text = buildTakeaway(
        {
          historicDistrict: { name: 'MITTE CULTURAL DISTRICT' },
          zoning: { base: 'D', zoning: 'D H' },
          floodZone: { zone: 'X', subtype: 'AREA OF MINIMAL FLOOD HAZARD', highRisk: false },
          stormSurge: { name: 'None' },
          soilType: { name: 'Harlingen clay, 0 to 1 percent slopes', hydroGroup: 'D' },
          recentPoliceCalls: { total: 42 }
        },
        { coverage: 'cosa', floodHighBuildings: 0 }
      );
      expect(text).toBe(
        'In the Mitte Cultural District historic district, zoned for dense downtown mixed use. Low flood risk and outside mapped hurricane storm-surge zones, but expansive clay soil; 42 police calls within a 5-minute walk last week.'
      );
      expect(takeaway).toBe(buildTakeaway);
    });

    it('adds block floodplain clause when nearby buildings touch the 100-year floodplain', () => {
      const text = buildTakeaway(
        {
          historicDistrict: { name: 'ELIZABETH STREET' },
          zoning: { base: 'IDZ', zoning: 'IDZ H' },
          floodZone: { zone: 'X', subtype: 'AREA OF MINIMAL FLOOD HAZARD', highRisk: false },
          stormSurge: { name: 'None' },
          soilType: { name: 'Harlingen clay', hydroGroup: 'D' },
          recentPoliceCalls: { total: 18 }
        },
        { coverage: 'cosa', floodHighBuildings: 5 }
      );
      expect(text).toContain('In the Elizabeth Street historic district, zoned for infill development.');
      expect(text).toContain('5 buildings on this block sit in the 100-year floodplain');
      expect(text).toContain('18 police calls within a 5-minute walk last week.');
    });

    it('leads with coastal Zone VE / 100-year floodplain and Cat 1-3 storm-surge exceptions first', () => {
      const text = buildTakeaway({
        zoning: { base: 'R-6', zoning: 'R-6' },
        floodZone: { zone: 'VE', subtype: '', highRisk: true },
        stormSurge: { name: 'Category 1' }
      });
      expect(text).toMatch(/^In FEMA's coastal wave-action zone \(Zone VE\).*exposed to cat 1–2 storm surge/);
    });

    it('omits municipal police call counts for smaller Cameron communities', () => {
      const text = buildTakeaway(
        {
          zoning: { base: 'OCL', zoning: 'OCL' },
          floodZone: { zone: 'X', subtype: 'AREA OF MINIMAL FLOOD HAZARD', highRisk: false },
          stormSurge: { name: 'None' },
          recentPoliceCalls: { total: 0 }
        },
        { coverage: 'suburban', floodHighBuildings: 0 }
      );
      expect(text).not.toContain('police call');
    });
  });
});
