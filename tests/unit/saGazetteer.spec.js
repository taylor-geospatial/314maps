import { describe, expect, it } from 'vitest';
import {
  buildRangeHit,
  buildRangeLabel,
  buildRangeNote,
  directionalVariants,
  expandAddressVariants,
  extractPostalCode,
  foldHonorific,
  findMatchingRowGroups,
  findRangeProbeGroups,
  normalizeGazetteerQuery,
  parseRangeRow,
  POSTAL_CODE_RE,
  rangeContains,
  rangeParityMatch,
  rangeProbePrefixes,
  scanRangeRows,
  searchSortedRows,
  splitLeadingNumber,
  streetPartMatches,
  suffixRelaxedPrefix,
  utf8Compare
} from '../../src/utils/saGazetteer';

describe('saGazetteer cloud-native STAC Gazetteer helpers', () => {
  it('implements stac-gazetteer nfd-strip-marks-lower/1 normalization', () => {
    expect(normalizeGazetteerQuery('1001 E. Elízabeth St., Brownsville, TX 78520')).toBe('1001 e elizabeth st brownsville tx 78520');
    expect(normalizeGazetteerQuery('  1 Rocket   Rd  ')).toBe('1 rocket rd');
    expect(normalizeGazetteerQuery('')).toBe('');
  });

  it('expands USPS street suffixes and directionals cleanly', () => {
    expect(expandAddressVariants('1040 mexico boulevard')).toEqual([
      '1040 mexico boulevard',
      '1040 mexico blvd'
    ]);
    expect(expandAddressVariants('1001 east elizabeth street')).toEqual([
      '1001 east elizabeth street',
      '1001 e elizabeth st'
    ]);
    expect(expandAddressVariants('1 rocket rd')).toEqual(['1 rocket rd']);
  });

  // "St" is both the honorific *Saint* and the USPS abbreviation for *Street*,
  // and the published index spells the honorific both ways ("St Louis Ave",
  // "Saint Louis Zoo"). Folding it is therefore position-aware, or the two
  // meanings collide.
  it('folds a leading-word Saint/St honorific in both directions', () => {
    expect(foldHonorific('4608 saint louis ave')).toBe('4608 st louis ave');
    expect(foldHonorific('4009 st ferdinand ave')).toBe('4009 saint ferdinand ave');
    expect(foldHonorific('saint louis zoo')).toBe('st louis zoo');
  });

  it('never folds a trailing or bare "st", where it means Street', () => {
    expect(foldHonorific('826 pine st')).toBeNull();
    expect(foldHonorific('market st')).toBeNull();
    expect(foldHonorific('st')).toBeNull();
    expect(foldHonorific('1520 st')).toBeNull();
    expect(foldHonorific('')).toBeNull();
  });

  // Many St. Louis streets are published only as a directional pair, so a bare
  // "Skinker Blvd" matches nothing at all.
  it('builds directional retries at the head of the street name', () => {
    expect(directionalVariants('skinker blvd')).toEqual([
      'n skinker blvd',
      's skinker blvd',
      'e skinker blvd',
      'w skinker blvd'
    ]);
    // With a house number the directional goes after the number, where the
    // published rows carry it ("2903 N Spring Ave").
    expect(directionalVariants('2903 spring ave')[0]).toBe('2903 n spring ave');
  });

  it('never re-qualifies a street that already carries a directional', () => {
    expect(directionalVariants('n skinker blvd')).toEqual([]);
    expect(directionalVariants('south grand blvd')).toEqual([]);
    expect(directionalVariants('1900 s 12th st')).toEqual([]);
    expect(directionalVariants('')).toEqual([]);
  });

  // "Page Ave" is not a St. Louis street; Page Blvd is. Relaxing the suffix
  // lets the prefix search find the street under its published suffix, which is
  // then offered as a suggestion rather than resolved to.
  it('relaxes a trailing street-type suffix for a did-you-mean retry', () => {
    expect(suffixRelaxedPrefix('page ave')).toBe('page');
    expect(suffixRelaxedPrefix('4100 delmar boulevard')).toBe('4100 delmar');
    expect(suffixRelaxedPrefix('manchester rd')).toBe('manchester');
  });

  it('refuses to relax what is not a trailing suffix', () => {
    // A directional is not a suffix and must never be dropped.
    expect(suffixRelaxedPrefix('grand blvd south')).toBeNull();
    // Nothing but a house number would be left.
    expect(suffixRelaxedPrefix('1520 st')).toBeNull();
    expect(suffixRelaxedPrefix('page')).toBeNull();
    expect(suffixRelaxedPrefix('forest park')).toBeNull();
    expect(suffixRelaxedPrefix('')).toBeNull();
  });

  it('adds honorific variants to the search order without disturbing the first', () => {
    expect(expandAddressVariants('4608 saint louis avenue')).toEqual([
      '4608 saint louis avenue',
      '4608 saint louis ave',
      '4608 st louis avenue',
      '4608 st louis ave'
    ]);
    // The abbreviated variant is never re-folded: a spelled "Street" has
    // already become "st" there, and folding it back out would invent "Saint".
    expect(expandAddressVariants('street car row')).toEqual([
      'street car row',
      'st car row'
    ]);
  });

  it('binary-searches ascending row groups without scanning unrelated groups', () => {
    const rgs = [
      { index: 0, rowStart: 0, rowEnd: 4096, min: '1 a st', max: '1 z st' },
      { index: 1, rowStart: 4096, rowEnd: 8192, min: '100 a st', max: '199 z st' },
      { index: 2, rowStart: 8192, rowEnd: 12288, min: '200 a st', max: '299 z st' }
    ];
    expect(findMatchingRowGroups(rgs, '1 rocket').map(r => r.index)).toEqual([0]);
    expect(findMatchingRowGroups(rgs, '104 mexico').map(r => r.index)).toEqual([1]);
    expect(findMatchingRowGroups(rgs, '999 unknown')).toEqual([]);
  });

  it('binary-searches sorted rows within a row group and applies multi-token filtering', () => {
    const rows = [
      { name: '1 Rocket Rd, Brownsville, TX 78521', name_norm: '1 rocket rd brownsville tx 78521', level: 3, parent_name: 'Brownsville, TX 78521' },
      { name: '1 Rocket Rd Unit 02, Brownsville, TX 78521', name_norm: '1 rocket rd unit 02 brownsville tx 78521', level: 3, parent_name: 'Brownsville, TX 78521' },
      { name: '2 Rocket Rd, Brownsville, TX 78521', name_norm: '2 rocket rd brownsville tx 78521', level: 3, parent_name: 'Brownsville, TX 78521' }
    ];
    expect(searchSortedRows(rows, '1 rocket', ['1', 'rocket']).length).toBe(2);
    expect(searchSortedRows(rows, '1 rocket', ['1', 'rocket', 'unit']).map(r => r.name)).toEqual([
      '1 Rocket Rd Unit 02, Brownsville, TX 78521'
    ]);
  });

  // The postal pattern arrived from the 956maps/210maps lineage as 78xxx
  // (Cameron County, TX) and so matched nothing in St. Louis: every gazetteer
  // hit shipped with postal: null.
  it('extracts St. Louis 63xxx postal codes, not the inherited Texas 78xxx', () => {
    expect(POSTAL_CODE_RE.source).toContain('63');
    expect(extractPostalCode('4043 Fairview Ave, St. Louis, MO 63116')).toBe('63116');
    expect(extractPostalCode('St. Louis, MO 63103')).toBe('63103');
    expect(extractPostalCode('1001 E Elizabeth St, Brownsville, TX 78520')).toBeNull();
    expect(extractPostalCode('Forest Park')).toBeNull();
    expect(extractPostalCode(null)).toBeNull();
  });

  it('compares strings in strict UTF-8 byte order', () => {
    expect(utf8Compare('1 rocket rd', '1040 mexico blvd')).toBeLessThan(0);
    expect(utf8Compare('starbase', 'starbase')).toBe(0);
    expect(utf8Compare('south padre', 'brownsville')).toBeGreaterThan(0);
  });
});

// Address-range interpolation. Most St. Louis city parcels are published as a
// single range row per block ("3801-3869 Park Ave") rather than one row per
// house number, so a visitor who types a real address inside such a block used
// to get a flat not-found: the 2026-12 geocoder audit measured 3.0% on 300
// mid-range queries. These are the matching rules that answer them.
describe('saGazetteer address-range interpolation', () => {
  describe('parseRangeRow', () => {
    it('parses a block row into normalized bounds plus the street remainder', () => {
      expect(parseRangeRow('3801-3869 park ave st louis mo 63110')).toEqual({
        low: 3801,
        high: 3869,
        rest: 'park ave st louis mo 63110'
      });
    });

    it('normalizes the handful of rows published high-first', () => {
      // e.g. "1298-1096 ..." exists in the published city index.
      expect(parseRangeRow('1298-1096 hamilton blvd st louis mo 63112')).toMatchObject({
        low: 1096,
        high: 1298
      });
    });

    it('is not fooled by ordinary single-number rows or by street-only rows', () => {
      expect(parseRangeRow('3835 park ave st louis mo 63110')).toBeNull();
      expect(parseRangeRow('park ave st louis mo')).toBeNull();
      expect(parseRangeRow('')).toBeNull();
      expect(parseRangeRow(null)).toBeNull();
    });
  });

  describe('rangeContains', () => {
    it('accepts the bounds themselves and everything between', () => {
      const range = parseRangeRow('3801-3869 park ave');
      expect(rangeContains(range, 3801)).toBe(true);
      expect(rangeContains(range, 3835)).toBe(true);
      expect(rangeContains(range, 3869)).toBe(true);
      expect(rangeContains(range, 3800)).toBe(false);
      expect(rangeContains(range, 3871)).toBe(false);
      expect(rangeContains(null, 3835)).toBe(false);
    });
  });

  describe('rangeParityMatch', () => {
    it('matches an odd number to an odd block and an even number to an even block', () => {
      expect(rangeParityMatch(parseRangeRow('3801-3869 park ave'), 3835)).toBe(true);
      expect(rangeParityMatch(parseRangeRow('3750-3756 laclede ave'), 3752)).toBe(true);
    });

    it('flags a number that crosses its block parity (kept, but at lower confidence)', () => {
      // 3836 is inside 3801-3869 numerically, but that is the odd side of Park
      // Ave -- the even side is a different block row. Accepted, downranked.
      expect(rangeParityMatch(parseRangeRow('3801-3869 park ave'), 3836)).toBe(false);
      expect(rangeParityMatch(parseRangeRow('3750-3756 laclede ave'), 3753)).toBe(false);
    });

    it('treats a mixed-parity block as carrying no parity signal at all', () => {
      // 22 of the 16,476 published city range rows span both sides
      // ("2001-2098 Locust St"); for those, parity must not downrank anything.
      const mixed = parseRangeRow('2001-2098 locust st');
      expect(rangeParityMatch(mixed, 2042)).toBe(true);
      expect(rangeParityMatch(mixed, 2043)).toBe(true);
    });

    it('handles a single-number block', () => {
      const single = parseRangeRow('4100-4100 delmar blvd');
      expect(rangeParityMatch(single, 4100)).toBe(true);
      expect(rangeParityMatch(single, 4101)).toBe(false);
    });
  });

  describe('splitLeadingNumber', () => {
    it('splits a house number from its street part', () => {
      expect(splitLeadingNumber('3835 park ave')).toEqual({ number: 3835, digits: '3835', streetPart: 'park ave' });
      expect(splitLeadingNumber('1520 market st st louis mo 63103')).toMatchObject({ number: 1520, streetPart: 'market st st louis mo 63103' });
    });

    it('returns null for queries that do not lead with a number', () => {
      expect(splitLeadingNumber('market st')).toBeNull();
      expect(splitLeadingNumber('63108')).toBeNull();
      expect(splitLeadingNumber('')).toBeNull();
    });
  });

  describe('streetPartMatches', () => {
    it('matches whether or not the query carries the city/ZIP tail', () => {
      expect(streetPartMatches('park ave st louis mo 63110', 'park ave')).toBe(true);
      expect(streetPartMatches('park ave', 'park ave st louis mo 63110')).toBe(true);
      expect(streetPartMatches('market st st louis mo 63103', 'market')).toBe(true);
    });

    it('rejects a different street in the same block', () => {
      expect(streetPartMatches('park ave st louis mo 63110', 'market st')).toBe(false);
      expect(streetPartMatches('n spring ave st louis mo', 'spring ave')).toBe(false);
      expect(streetPartMatches('', 'park ave')).toBe(false);
    });
  });

  describe('rangeProbePrefixes / findRangeProbeGroups', () => {
    it('probes candidate lows downward from the queried number, nearest first', () => {
      const prefixes = rangeProbePrefixes('3835', 4);
      expect(prefixes).toEqual(['3835-', '3834-', '3833-', '3832-', '3831-']);
    });

    it('never probes below 1', () => {
      expect(rangeProbePrefixes('3', 10)).toEqual(['3-', '2-', '1-']);
      expect(rangeProbePrefixes('0')).toEqual([]);
    });

    it('returns the distinct row groups holding those positions, closest first', () => {
      const rgs = [
        { index: 0, rowStart: 0, rowEnd: 4096, min: '3700 a st', max: '3810 z st' },
        { index: 1, rowStart: 4096, rowEnd: 8192, min: '3811 a st', max: '3899 z st' }
      ];
      // 3835 and its nearest lows sit in group 1; only once the probe walks
      // below 3811 does group 0 come into play.
      expect(findRangeProbeGroups(rgs, '3835', 2, 4).map(r => r.index)).toEqual([1]);
      expect(findRangeProbeGroups(rgs, '3835', 2, 40).map(r => r.index)).toEqual([1, 0]);
    });
  });

  describe('scanRangeRows', () => {
    const rows = [
      { name: '3750-3756 Laclede Ave, St. Louis, MO 63108', name_norm: '3750-3756 laclede ave st louis mo 63108', level: 3 },
      { name: '3751-3753 Laclede Ave, St. Louis, MO 63108', name_norm: '3751-3753 laclede ave st louis mo 63108', level: 3 },
      { name: '3752 Hickory St, St. Louis, MO 63104', name_norm: '3752 hickory st st louis mo 63104', level: 3 },
      { name: '3801-3869 Park Ave, St. Louis, MO 63110', name_norm: '3801-3869 park ave st louis mo 63110', level: 3 }
    ];

    it('finds the block that contains the queried number on the queried street', () => {
      const hits = scanRangeRows(rows, { number: 3835, streetParts: ['park ave'] });
      expect(hits).toHaveLength(1);
      expect(hits[0].range).toMatchObject({ low: 3801, high: 3869 });
      expect(hits[0].parityMatch).toBe(true);
    });

    it('ranks a parity-matching block above a parity-crossing one', () => {
      const hits = scanRangeRows(rows, { number: 3752, streetParts: ['laclede ave'] });
      expect(hits.map(h => h.range.low)).toEqual([3750, 3751]);
      expect(hits.map(h => h.parityMatch)).toEqual([true, false]);
    });

    it('returns nothing for another street, or with no street to match', () => {
      expect(scanRangeRows(rows, { number: 3835, streetParts: ['laclede ave'] })).toEqual([]);
      expect(scanRangeRows(rows, { number: 3835, streetParts: [] })).toEqual([]);
      expect(scanRangeRows([], { number: 3835, streetParts: ['park ave'] })).toEqual([]);
    });
  });

  describe('buildRangeLabel / buildRangeNote / buildRangeHit', () => {
    it('labels the hit with the number that was typed, not the block', () => {
      expect(buildRangeLabel('3801-3869 Park Ave, St. Louis, MO 63110', '3835'))
        .toBe('3835 Park Ave, St. Louis, MO 63110');
      expect(buildRangeNote({ low: 1500, high: 1598 })).toBe('within the 1500-1598 block');
    });

    it('returns the block centroid, labelled and marked as interpolated', () => {
      const candidate = {
        row: {
          name: '1500-1598 Market St, St. Louis, MO 63103',
          name_norm: '1500-1598 market st st louis mo 63103',
          level: 3,
          feature_id: 'parcel-123-range',
          parent_name: 'St. Louis, MO 63103',
          bbox: { xmin: -90.2, ymin: 38.6, xmax: -90.1, ymax: 38.7 }
        },
        range: { low: 1500, high: 1598, rest: 'market st st louis mo 63103' },
        parityMatch: true
      };
      const hit = buildRangeHit(candidate, '1520', kind => kind.toUpperCase());

      expect(hit.label).toBe('1520 Market St, St. Louis, MO 63103');
      expect(hit.subtitle).toBe('within the 1500-1598 block');
      expect(hit.match).toBe('interpolated');
      expect(hit.approximate).toBe(true);
      expect(hit.rangeLow).toBe(1500);
      expect(hit.rangeHigh).toBe(1598);
      expect(hit.kind).toBe('address');
      expect(hit.kindLabel).toBe('ADDRESS');
      expect(hit.lon).toBeCloseTo(-90.15, 6);
      expect(hit.lat).toBeCloseTo(38.65, 6);
      expect(hit.postal).toBe('63103');
      expect(hit.id).toBe('parcel-123-range');
    });

    it('scores a parity crossing below a parity match', () => {
      const row = {
        name: '3801-3869 Park Ave, St. Louis, MO 63110',
        name_norm: '3801-3869 park ave st louis mo 63110',
        level: 3,
        bbox: { xmin: -90.25, ymin: 38.62, xmax: -90.24, ymax: 38.63 }
      };
      const range = { low: 3801, high: 3869, rest: 'park ave st louis mo 63110' };
      const onParity = buildRangeHit({ row, range, parityMatch: true }, '3835', null);
      const offParity = buildRangeHit({ row, range, parityMatch: false }, '3836', null);
      expect(offParity.confidence).toBeLessThan(onParity.confidence);
      expect(onParity.confidence).toBeLessThan(1);
    });

    it('drops a row with no usable bbox', () => {
      const hit = buildRangeHit(
        { row: { name: '1-11 Mullanphy St', name_norm: '1-11 mullanphy st', bbox: null }, range: { low: 1, high: 11 }, parityMatch: true },
        '5',
        null
      );
      expect(hit).toBeNull();
    });
  });
});
