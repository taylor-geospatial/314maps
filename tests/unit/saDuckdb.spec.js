import { describe, expect, it } from 'vitest';
import { nearestSchoolsByBand, schoolBandsForRow } from '../../src/utils/saDuckdb';

describe('saDuckdb area-schools band membership', () => {
  it('derives band membership from grade_low/grade_high overlap, not the level column alone', () => {
    // A K-8 "combined" school -- 69% of the area-schools collection's private
    // rows carry this label (mostly parochial K-8s) -- must be a candidate
    // for BOTH elementary (K-5) and middle (6-8), not just one band.
    expect(schoolBandsForRow({ level: 'combined', grade_low: 'K', grade_high: '8' }))
      .toEqual(['elementary', 'middle']);

    // A PK-12 combined school spans all three bands.
    expect(schoolBandsForRow({ level: 'combined', grade_low: 'PK', grade_high: '12' }))
      .toEqual(['elementary', 'middle', 'high']);

    // Grade spans that sit entirely inside one band only match that band.
    expect(schoolBandsForRow({ level: 'elementary', grade_low: 'K', grade_high: '5' }))
      .toEqual(['elementary']);
    expect(schoolBandsForRow({ level: 'middle', grade_low: '6', grade_high: '8' }))
      .toEqual(['middle']);
    expect(schoolBandsForRow({ level: 'high', grade_low: '9', grade_high: '12' }))
      .toEqual(['high']);

    // Prekindergarten-only schools serve PK alone, which does not overlap the
    // K-5 elementary band.
    expect(schoolBandsForRow({ level: 'prekindergarten', grade_low: 'PK', grade_high: 'PK' }))
      .toEqual([]);

    // The ~3 ungraded private rows (no grade_low/grade_high at all) fall back
    // to the collection's own derived level column.
    expect(schoolBandsForRow({ level: 'elementary', grade_low: null, grade_high: null }))
      .toEqual(['elementary']);
    expect(schoolBandsForRow({ level: 'other', grade_low: null, grade_high: null }))
      .toEqual([]);
  });

  it('picks the nearest school per band, letting a combined K-8 school win more than one band', () => {
    const coords = { lon: -90.2075, lat: 38.6095 }; // Soulard
    const rows = [
      {
        name: 'Closer Elementary',
        type: 'public',
        level: 'elementary',
        grade_low: 'K',
        grade_high: '5',
        bbox: { xmin: -90.2074, ymin: 38.6094, xmax: -90.2074, ymax: 38.6094 }
      },
      {
        name: 'LIFT FOR LIFE ACADEMY',
        type: 'public',
        level: 'combined',
        grade_low: 'K',
        grade_high: '8',
        bbox: { xmin: -90.207, ymin: 38.609, xmax: -90.207, ymax: 38.609 }
      },
      {
        name: 'Vashon High School',
        type: 'public',
        level: 'high',
        grade_low: '9',
        grade_high: '12',
        bbox: { xmin: -90.0, ymin: 38.5, xmax: -90.0, ymax: 38.5 }
      }
    ];

    const best = nearestSchoolsByBand(rows, 'EPSG:4326', coords);

    // Elementary: the dedicated elementary school is closer than the combined
    // K-8, so it wins despite the combined school also being a candidate.
    expect(best.elementary.name).toBe('Closer Elementary');
    // Middle: the combined K-8 school is the only elementary-band-adjacent
    // candidate that also overlaps middle, so it wins by default.
    expect(best.middle.name).toBe('LIFT FOR LIFE ACADEMY');
    // High: only one candidate at all.
    expect(best.high.name).toBe('Vashon High School');

    for (const band of ['elementary', 'middle', 'high']) {
      expect(best[band].type).toBe('public');
      expect(Number.isFinite(best[band].miles)).toBe(true);
      expect(best[band].miles).toBeGreaterThan(0);
    }

    // A school with no name or bbox is skipped rather than crashing the scan.
    const withJunkRow = nearestSchoolsByBand([...rows, { level: 'high' }, { name: 'No bbox', level: 'high', grade_low: '9', grade_high: '12' }], 'EPSG:4326', coords);
    expect(withJunkRow.high.name).toBe('Vashon High School');

    // Empty input degrades to all-null rather than throwing.
    expect(nearestSchoolsByBand([], 'EPSG:4326', coords)).toEqual({ elementary: null, middle: null, high: null });
    expect(nearestSchoolsByBand(null, 'EPSG:4326', coords)).toEqual({ elementary: null, middle: null, high: null });
  });
});
