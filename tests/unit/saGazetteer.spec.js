import { describe, expect, it } from 'vitest';
import {
  expandAddressVariants,
  findMatchingRowGroups,
  normalizeGazetteerQuery,
  searchSortedRows,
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

  it('compares strings in strict UTF-8 byte order', () => {
    expect(utf8Compare('1 rocket rd', '1040 mexico blvd')).toBeLessThan(0);
    expect(utf8Compare('starbase', 'starbase')).toBe(0);
    expect(utf8Compare('south padre', 'brownsville')).toBeGreaterThan(0);
  });
});
