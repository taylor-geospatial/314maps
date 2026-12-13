import { describe, expect, it } from 'vitest';
import {
  RISK_COLORS,
  approximateLocationNote,
  buildTakeaway,
  callTypePlain,
  floodPlain,
  formatDistance,
  formatFieldValue,
  holcPlain,
  humanCase,
  isIdField,
  LEAD_BREAKS,
  leadPlain,
  marketPlain,
  medianIncomePlain,
  MEDIAN_INCOME_TOP_CODE,
  MVA_VINTAGE,
  schoolPlain,
  takeaway,
  takeawayLateNotes,
  vacancyPlain,
  zoningPlain
} from '../../src/utils/saPlainLanguage';

describe('saPlainLanguage', () => {
  describe('formatDistance', () => {
    it('shows feet under ~1000 ft, rounded to the nearest 25', () => {
      expect(formatDistance(150)).toBe('~500 ft');
      expect(formatDistance(0)).toBe('0 ft');
      expect(formatDistance(10)).toBe('~25 ft');
    });

    it('switches to miles at the ~1000 ft threshold, snapping to eighth-mile fractions', () => {
      expect(formatDistance(400)).toBe('~1/4 mi');
      expect(formatDistance(1000, { approx: false })).toBe('5/8 mi');
      expect(formatDistance(1609.344)).toBe('~1 mi');
      expect(formatDistance(1700)).toBe('~1.1 mi');
    });

    it('never emits a bare metric unit', () => {
      for (const m of [10, 150, 250, 400, 600, 1000, 1200, 1700, 5000]) {
        expect(formatDistance(m)).not.toMatch(/\d\s*m\b/);
        expect(formatDistance(m)).not.toMatch(/km\b/);
      }
    });

    it('handles invalid input gracefully', () => {
      expect(formatDistance(null)).toBe('');
      expect(formatDistance(-5)).toBe('');
      expect(formatDistance(Number.NaN)).toBe('');
    });
  });

  describe('approximateLocationNote', () => {
    it('builds the block-range qualifier for an interpolated address hit', () => {
      const note = approximateLocationNote({ approximate: true, rangeLow: 1500, rangeHigh: 1598 });
      expect(note).toBe('Approximate — within the 1500-1598 block');
    });

    it('falls back to a generic note when the range is missing', () => {
      expect(approximateLocationNote({ approximate: true })).toBe('Approximate location');
    });

    it('returns empty for an exact match or no location at all', () => {
      expect(approximateLocationNote({ approximate: false, rangeLow: 1500, rangeHigh: 1598 })).toBe('');
      expect(approximateLocationNote({ kind: 'address' })).toBe('');
      expect(approximateLocationNote(null)).toBe('');
    });
  });

  describe('floodPlain', () => {
    it('classifies unshaded Zone X as minimal risk (level 0)', () => {
      const f = floodPlain('X', 'AREA OF MINIMAL FLOOD HAZARD', 'F');
      expect(f.level).toBe(0);
      expect(f.word).toBe('Minimal');
      expect(f.code).toBe('FEMA Zone X');
      expect(f.color).toBe(RISK_COLORS[0]);
      expect(f.meaning).not.toContain('AREA OF MINIMAL');
    });

    it('classifies the city layer 0.2% / 500-year values as moderate risk (level 1)', () => {
      // The city floodplain layer carries the hazard label in FLD_ZONE and the
      // 100/500-year label in FLOOD_TYPE -- both real value combinations here.
      const f1 = floodPlain('0.2 PCT ANNUAL CHANCE FLOOD HAZARD', '500 Year', 'F');
      expect(f1.level).toBe(1);
      expect(f1.word).toBe('Moderate');
      expect(f1.short).toBe('500-year floodplain');
      expect(f1.color).toBe('#e6c27a');
      expect(f1.code).not.toContain('ANNUAL CHANCE');

      const f2 = floodPlain('X PROTECTED BY LEVEE', '500 Year', 'F');
      expect(f2.level).toBe(1);
      expect(f2.short).toBe('Behind a levee');
      expect(f2.meaning).toContain('overtopped');

      // Shorthand national-style values still read correctly.
      expect(floodPlain('X', '0.2 PCT ANNUAL CHANCE FLOOD HAZARD', 'F').short).toBe('500-year floodplain');
    });

    it('classifies A/AE/AH/AO/AR and SFHA=T as high risk (level 2)', () => {
      for (const z of ['A', 'AE', 'AH', 'AO', 'AR']) {
        const f = floodPlain(z, '', 'T');
        expect(f.level).toBe(2);
        expect(f.word).toBe('High');
        expect(f.color).toBe('#cf7440');
        expect(f.meaning).toContain('26%');
      }
      // The city layer's own combination: AE + "100 Year" + SFHA_TF = T
      expect(floodPlain('AE', '100 Year', 'T').short).toBe('100-year floodplain');
      // FLOOD_TYPE alone is enough even when SFHA is blank.
      expect(floodPlain('AE', '100 Year', '').level).toBe(2);
    });

    it('classifies the regulatory floodway as very high risk (level 3)', () => {
      const fw = floodPlain('AE', 'FLOODWAY 100 Year', 'T');
      expect(fw.level).toBe(3);
      expect(fw.word).toBe('Very high');
      expect(fw.short).toBe('Floodway');
      expect(fw.color).toBe('#a84220');
      expect(fw.meaning).toContain('Mississippi');
    });

    it('returns null level for Zone D or missing zone', () => {
      expect(floodPlain('D').level).toBeNull();
      expect(floodPlain('').level).toBeNull();
      expect(floodPlain(null).word).toBe('Not mapped');
      expect(floodPlain('D').insurance).toContain('Metropolitan Sewer District');
    });
  });

  describe('holcPlain', () => {
    it('maps the four 1930s HOLC residential security grades to levels 0-3', () => {
      expect(holcPlain({ grade: 'A', category: 'Best' })).toMatchObject({ level: 0, grade: 'A' });
      expect(holcPlain({ grade: 'B', category: 'Still Desirable', label: 'B13' })).toMatchObject({
        level: 1,
        short: 'Grade B — Still Desirable',
        areaLabel: 'B13'
      });
      expect(holcPlain({ grade: 'C' }).level).toBe(2);

      const d = holcPlain({ grade: 'D', category: 'Hazardous', label: 'D10' });
      expect(d).toMatchObject({ level: 3, word: 'Graded D', color: RISK_COLORS[3] });
      expect(d.meaning).toContain('redlined');
      expect(d.meaning).toContain('vacancy');
    });

    it('handles the one ungraded St. Louis polygon and points outside the HOLC map', () => {
      const biz = holcPlain({ grade: '', category: 'Business & Industrial Sections', label: 'Business & Industrial Sections' });
      expect(biz.level).toBeNull();
      expect(biz.word).toBe('Ungraded');
      expect(biz.short).toBe('Business & Industrial Sections');

      expect(holcPlain(null)).toMatchObject({ level: null, word: 'Not mapped' });
      expect(holcPlain('d').grade).toBe('D');
    });
  });

  describe('vacancyPlain', () => {
    it('scales from no flags to concentrated vacancy', () => {
      expect(vacancyPlain({ count: 0, radiusM: 150 })).toMatchObject({
        level: 0,
        // The radius reads in the value itself, so the row is self-explanatory
        // without opening the "i" panel. Imperial: 150 m rounds to ~500 ft.
        word: 'Checked — none within ~500 ft',
        short: ''
      });
      expect(vacancyPlain({ count: 4, radiusM: 150 }).short).toBe('4 flagged parcels within ~500 ft');
      expect(vacancyPlain({ count: 1, radiusM: 150 }).short).toBe('1 flagged parcel within ~500 ft');
      expect(vacancyPlain({ count: 3, radiusM: 150 }).level).toBe(1);
      expect(vacancyPlain({ count: 9, radiusM: 150 }).level).toBe(2);

      const heavy = vacancyPlain({ count: 19, vacantBuildings: 5, landBankCount: 5, radiusM: 150 });
      expect(heavy.level).toBe(3);
      expect(heavy.word).toBe('Concentrated');
      expect(heavy.meaning).toContain('5 vacant buildings');
      expect(heavy.meaning).toContain('5 in the LRA land bank');
      expect(heavy.color).toBe(RISK_COLORS[3]);
    });

    it('returns a not-checked reading when the composite has not been read', () => {
      expect(vacancyPlain(null)).toMatchObject({ level: null, word: "Couldn't load this just now", count: null });
    });
  });

  describe('zoningPlain', () => {
    it('names every City of St. Louis district letter A through L', () => {
      expect(zoningPlain('A').base).toMatchObject({
        code: 'A',
        name: 'Single-family dwelling',
        family: 'Residential',
        official: 'Single-Family Dwelling District'
      });
      expect(zoningPlain('B').base.name).toBe('Two-family dwelling');
      expect(zoningPlain('B').base.meaning).toContain('two-family flats');
      for (const letter of ['C', 'D', 'E']) {
        expect(zoningPlain(letter).base.name).toBe('Multiple-family dwelling');
        expect(zoningPlain(letter).base.family).toBe('Residential');
      }
      expect(zoningPlain('C').base.meaning).toContain('least dense');
      expect(zoningPlain('F').base.name).toBe('Neighborhood commercial');
      expect(zoningPlain('G').base.name).toBe('Local commercial & office');
      expect(zoningPlain('H').base.name).toBe('Area commercial');
      expect(zoningPlain('I').base).toMatchObject({ name: 'Central business', family: 'Downtown' });
      expect(zoningPlain('J').base).toMatchObject({ name: 'Industrial', family: 'Industrial' });
      expect(zoningPlain('K').base.name).toBe('Unrestricted');
      expect(zoningPlain('L').base.meaning).toContain('Gateway Arch');
    });

    it('labels undocumented and split parcel zoning codes honestly', () => {
      // 45 parcel records carry 'EH', which is absent from the city's published legend.
      const eh = zoningPlain('EH');
      expect(eh.base.name).toBe('Unknown (EH)');
      expect(eh.base.meaning).toContain('does not appear in the city');
      expect(eh.base.meaning).toContain('unverified');

      // Parcel records concatenate letters for split-zoned parcels.
      const split = zoningPlain('AB');
      expect(split.base.name).toBe('Split zoning (A + B)');
      expect(split.base.family).toBe('Split');
      expect(zoningPlain('JK').base.meaning).toContain('unrestricted');

      // 'X' and '2' appear in the published zoning layer with no legend entry.
      expect(zoningPlain('X').base.name).toBe('Not classified (X)');
      expect(zoningPlain('2').base.name).toBe('Not classified (2)');
    });

    it('reads designation overlays and county municipal codes', () => {
      const z = zoningPlain('I TIF CID PA');
      expect(z.base.code).toBe('I');
      expect(z.overlays.map(o => o.code)).toEqual(['TIF', 'CID', 'PA']);
      expect(z.visibleOverlays.map(o => o.code)).toEqual(['TIF', 'CID']);
      expect(z.hiddenOverlays.map(o => o.code)).toEqual(['PA']);

      const merged = zoningPlain('A HD', { specDistrict: 'HD OZ' });
      expect(merged.visibleOverlays.map(o => o.code)).toEqual(['HD', 'OZ']);

      const county = zoningPlain('R-3', { municipality: 'CLAYTON', baseDescription: 'Single Family' });
      expect(county.base.family).toBe('Clayton');
      expect(county.base.meaning).toContain('Clayton zoning');
    });

    it('explains an unzoned point', () => {
      const z = zoningPlain('');
      expect(z.base.name).toBe('Unzoned');
      expect(z.base.meaning).toContain('street right-of-way');
    });
  });

  describe('callTypePlain, schoolPlain, humanCase, and ID formatting', () => {
    it('shortens long CSB problem codes, permit types and NIBRS categories', () => {
      expect(callTypePlain('Derelict, vandalized, inoperable, or abandoned vehicle')).toBe('Abandoned vehicle');
      expect(callTypePlain('Trash container not emptied on scheduled day')).toBe('Missed trash pickup');
      expect(callTypePlain('Pothole in a major/arterial street')).toBe('Pothole (arterial)');
      expect(callTypePlain('Inspect city tree')).toBe('City tree inspection');
      expect(callTypePlain('Electrical Permit')).toBe('Electrical');
      expect(callTypePlain('Destruction/Damage/Vandalism of Property')).toBe('Vandalism');
      expect(callTypePlain('Theft From Motor Vehicle')).toBe('Theft from vehicle');
      expect(callTypePlain('Public Nuisance')).toBe('Public nuisance');
    });

    it('trims unmapped long CSB sentences to their first clause', () => {
      expect(callTypePlain('Report of discriminating public accomodations, and other matters'))
        .toBe('Report of discriminating public accomodations');
      expect(callTypePlain('Missed pickup').length).toBeLessThanOrEqual(42);
    });

    it('formats a school with its system', () => {
      expect(schoolPlain('KIPP Triumph Academy', 'Charter')).toBe('KIPP Triumph Academy (Charter)');
      expect(schoolPlain('BUDER ELEMENTARY SCHOOL', 'Public')).toBe('Buder Elementary School (Public)');
      expect(schoolPlain('')).toBe('');
    });

    it('normalizes ALL-CAPS while preserving St. Louis acronyms and never adding commas to IDs', () => {
      expect(humanCase('SLMPD NORTH PATROL')).toBe('SLMPD North Patrol');
      expect(humanCase('LRA OWNED PARCEL')).toBe('LRA Owned Parcel');
      expect(humanCase('CSB SERVICE REQUEST')).toBe('CSB Service Request');
      expect(humanCase('HOLC GRADE D')).toBe('HOLC Grade D');
      expect(humanCase('TIF DISTRICT')).toBe('TIF District');
      expect(humanCase('10207000011')).toBe('10207000011');
      expect(isIdField('Case Number')).toBe(true);
      expect(isIdField('CASEID')).toBe(true);
      expect(isIdField('HANDLE')).toBe(true);
      expect(isIdField('OBJECTID')).toBe(true);
      expect(isIdField('ZIP')).toBe(true);
      expect(formatFieldValue('Case ID', 102002412700)).toBe('102002412700');
      expect(formatFieldValue('POPULATION', 20647)).toBe('20,647');
    });
  });

  describe('buildTakeaway / takeaway', () => {
    it('produces a concise editorial summary for a downtown address', () => {
      const text = buildTakeaway(
        {
          coverage: 'city',
          neighborhoods: [{ name: 'Downtown West', type: 'Neighborhood' }],
          zoning: { base: 'I', zoning: 'I' },
          floodZone: null,
          holcGrade: { grade: '', category: 'Business & Industrial Sections' },
          vacancy: { count: 0, vacantBuildings: 0, condemned: 0, radiusM: 150 },
          landBank: { count: 0 },
          nearby311: { open: 13, radiusM: 150 }
        },
        { coverage: 'city', floodHighBuildings: 0 }
      );
      expect(text).toBe('In Downtown West, zoned for dense downtown mixed use. 13 open 311 requests within ~500 ft.');
      expect(takeaway).toBe(buildTakeaway);
    });

    it('leads with the historic district and calls out redlining plus concentrated vacancy', () => {
      const text = buildTakeaway(
        {
          coverage: 'city',
          neighborhoods: [{ name: 'JEFFVANDERLOU', type: 'Neighborhood' }],
          historicDistrict: { name: 'LAFAYETTE SQUARE', classification: 'National' },
          zoning: { base: 'B', zoning: 'B' },
          floodZone: { zone: 'X', subtype: '', highRisk: false },
          holcGrade: { grade: 'D', category: 'Hazardous' },
          vacancy: { count: 19, vacantBuildings: 5, condemned: 0, radiusM: 150 },
          landBank: { count: 5 },
          nearby311: { open: 11, radiusM: 150 }
        },
        { coverage: 'city', floodHighBuildings: 0 }
      );
      expect(text).toContain('In the Lafayette Square historic district, zoned for two-family dwelling.');
      expect(text).toContain('inside a 1930s redlined (HOLC grade D) area');
      expect(text).toContain('19 nearby parcels are flagged for vacancy or abandonment (5 vacant buildings)');
      expect(text).toContain('11 open 311 requests within ~500 ft');
    });

    it('adds the block floodplain clause when nearby buildings touch the 100-year floodplain', () => {
      const text = buildTakeaway(
        {
          coverage: 'city',
          neighborhoods: [{ name: 'Near North Riverfront', type: 'Neighborhood' }],
          zoning: { base: 'J', zoning: 'J' },
          floodZone: { zone: 'X', subtype: '', highRisk: false },
          vacancy: { count: 0, radiusM: 150 },
          nearby311: { open: 0, radiusM: 150 }
        },
        { coverage: 'city', floodHighBuildings: 5 }
      );
      expect(text).toContain('In Near North Riverfront, zoned for industrial.');
      expect(text).toContain('5 buildings on this block sit in the 100-year floodplain');
    });

    // The page paints the takeaway at stage 1 and the vacancy / 311 / diorama
    // numbers arrive seconds later. They are badges on the page (so a sentence
    // already read never grows a clause) and clauses in the PDF/PPTX, which are
    // rendered once from a finished briefing.
    it('keeps late-arriving numbers out of the sentence but still reports them', () => {
      const briefing = {
        coverage: 'city',
        neighborhoods: [{ name: 'JEFFVANDERLOU', type: 'Neighborhood' }],
        zoning: { base: 'B', zoning: 'B' },
        floodZone: { zone: 'X', subtype: '', highRisk: false },
        holcGrade: { grade: 'D', category: 'Hazardous' },
        vacancy: { count: 19, vacantBuildings: 5, condemned: 0, radiusM: 150 },
        landBank: { count: 5 },
        nearby311: { open: 11, radiusM: 150 }
      };
      const ready = { coverage: 'city', floodHighBuildings: 4 };

      const stable = buildTakeaway(briefing, ready, { includeLate: false });
      expect(stable).toContain('inside a 1930s redlined (HOLC grade D) area');
      expect(stable).not.toContain('open 311');
      expect(stable).not.toContain('flagged for vacancy');
      expect(stable).not.toContain('100-year floodplain');

      // Adding the slow data must not change the sentence the reader already has.
      expect(buildTakeaway({ ...briefing, vacancy: null, nearby311: null }, null, { includeLate: false }))
        .toBe(stable);

      const notes = takeawayLateNotes(briefing, ready).map(n => n.id);
      expect(notes).toEqual(['vacancy', 'open311', 'flood-buildings']);

      const texts = takeawayLateNotes(briefing, ready).map(n => n.text);
      expect(texts[0]).toBe('19 nearby parcels are flagged for vacancy or abandonment (5 vacant buildings)');
      expect(texts[1]).toBe('11 open 311 requests within ~500 ft');
      expect(texts[2]).toBe('4 buildings on this block sit in the 100-year floodplain');

      // Stage 1, before any of it has landed: no badges at all.
      expect(takeawayLateNotes({ coverage: 'city' }, null)).toEqual([]);
      expect(takeawayLateNotes(null)).toEqual([]);
    });

    it('leads with the 100-year floodplain exception before anything else', () => {
      const text = buildTakeaway({
        coverage: 'city',
        neighborhoods: [{ name: 'Near North Riverfront', type: 'Neighborhood' }],
        zoning: { base: 'K', zoning: 'K' },
        floodZone: { zone: 'AE', subtype: '100 Year', highRisk: true }
      });
      expect(text).toMatch(/^Part of the city's 100-year floodplain\./);
    });

    it('omits city-only 311 counts outside the city limits', () => {
      const text = buildTakeaway(
        {
          coverage: 'municipal',
          municipality: 'CLAYTON',
          zoning: { base: 'R-3', zoning: 'R-3', municipality: 'CLAYTON' },
          floodZone: { zone: 'X', subtype: '', highRisk: false },
          nearby311: null
        },
        { coverage: 'suburban', floodHighBuildings: 0 }
      );
      expect(text).not.toContain('311');
    });
  });

  describe('leadPlain', () => {
    // Breakpoints are the quartiles of the measured citywide 400 m distribution
    // (p25 32.5%, p50 60.0%, p75 76.0%); a 40%-is-high scale would have painted
    // roughly three-quarters of the city the same colour.
    it('uses quartile breakpoints of the measured citywide distribution', () => {
      expect(LEAD_BREAKS).toEqual([25, 50, 75]);
    });

    it('reads a mostly-resolved block as level 0', () => {
      // Soulard measured 38 service points, 1 flagged (2.6%).
      const l = leadPlain({ total: 38, flagged: 1, lead: 0, unknown: 1, radiusM: 400 });
      expect(l.level).toBe(0);
      expect(l.short).toBe('2.6% unknown or lead within ~1/4 mi');
      expect(l.word).toBe('Mostly resolved');
    });

    it('reads a mostly-unverified block as level 2', () => {
      // Delmar Loop measured 88 points, 69.3% flagged.
      const l = leadPlain({ total: 88, flagged: 61, lead: 18, unknown: 47, radiusM: 400 });
      expect(l.level).toBe(2);
      expect(l.short).toBe('69.3% unknown or lead within ~1/4 mi');
      expect(l.meaning).toContain('confirmed lead');
    });

    it('promotes the most unresolved quarter of blocks to level 3', () => {
      const l = leadPlain({ total: 100, flagged: 80, lead: 10, unknown: 70, radiusM: 400 });
      expect(l.level).toBe(3);
      expect(l.word).toBe('Nearly all unverified');
    });

    it('does not invent a reading where the inventory has no coverage', () => {
      const l = leadPlain({ total: 0, flagged: 0, radiusM: 400 });
      expect(l.level).toBeNull();
      expect(l.word).toBe('Checked — no service points within ~1/4 mi');
      expect(l.color).toBe(RISK_COLORS.unknown);
    });

    it('distinguishes a failed fetch from a checked-and-empty reading', () => {
      const unavailable = leadPlain(null);
      expect(unavailable.level).toBeNull();
      expect(unavailable.word).toBe("Couldn't load this just now");
      expect(unavailable.total).toBeNull();

      const checkedEmpty = leadPlain({ total: 0, flagged: 0, radiusM: 400 });
      expect(checkedEmpty.word).not.toBe(unavailable.word);
      expect(checkedEmpty.total).toBe(0);
    });
  });

  describe('marketPlain', () => {
    it('maps A-C to a strong market at the low end of the meter', () => {
      // Soulard sits in MVA cluster B.
      const m = marketPlain('B');
      expect(m.level).toBe(0);
      expect(m.word).toBe('Strong market');
      expect(m.short).toBe(`Cluster B · MVA ${MVA_VINTAGE}`);
    });

    it('maps D-F to the middle band', () => {
      expect(marketPlain('D').level).toBe(1);
      expect(marketPlain('F').word).toBe('Middle market');
    });

    it('maps G-I to a weak market, with I filling the meter', () => {
      expect(marketPlain('G').word).toBe('Weak market');
      expect(marketPlain('G').level).toBe(2);
      // North City measured cluster I, the weakest band.
      expect(marketPlain('I').level).toBe(3);
      expect(marketPlain('I').word).toBe('Weak market');
    });

    it('keeps "Insufficient Data" honest rather than scoring it', () => {
      const m = marketPlain('Insufficient Data');
      expect(m.level).toBeNull();
      expect(m.word).toBe('Too few sales');
      expect(m.meaning).toContain('thin market');
    });

    it('returns an unscored reading outside the city', () => {
      expect(marketPlain('').level).toBeNull();
      expect(marketPlain('').word).toBe('Not analysed');
    });

    it('distinguishes a failed fetch (null) from a checked-and-empty cluster (undefined/empty string)', () => {
      const unavailable = marketPlain(null);
      expect(unavailable.word).toBe("Couldn't load this just now");

      // Every real caller passes exactly `null` for "never fetched"; a
      // genuinely-evaluated point with no cluster passes undefined/'' and
      // must read as "Not analysed", not "Couldn't load this just now".
      expect(marketPlain(undefined).word).toBe('Not analysed');
      expect(marketPlain('').word).toBe('Not analysed');
      expect(marketPlain(undefined).word).not.toBe(unavailable.word);
    });
  });

  describe('medianIncomePlain', () => {
    it('formats a real tract value as a dollar figure', () => {
      // The Kirkwood tract (29189221900) probe value.
      const r = medianIncomePlain(110804);
      expect(r.text).toBe('$110,804');
      expect(r.value).toBe(110804);
      expect(r.topCoded).toBe(false);
      expect(r.suppressed).toBe(false);
    });

    it('renders the ACS top-code as "$250k+" rather than a literal number', () => {
      expect(MEDIAN_INCOME_TOP_CODE).toBe(250001);
      const r = medianIncomePlain(MEDIAN_INCOME_TOP_CODE);
      expect(r.text).toBe('$250k+');
      expect(r.topCoded).toBe(true);
      expect(r.suppressed).toBe(false);
    });

    it('treats NULL as a suppressed tract, not a zero', () => {
      const r = medianIncomePlain(null);
      expect(r.text).toBe('');
      expect(r.value).toBeNull();
      expect(r.suppressed).toBe(true);
      expect(r.topCoded).toBe(false);

      expect(medianIncomePlain(undefined).suppressed).toBe(true);
      expect(medianIncomePlain(0).suppressed).toBe(true);
      expect(medianIncomePlain(Number.NaN).suppressed).toBe(true);
      expect(medianIncomePlain('').suppressed).toBe(true);
    });
  });
});
