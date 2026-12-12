import { describe, expect, it } from 'vitest';
import { lonLatToTileFrac, pointInRings } from '../../src/utils/saPmtilesLookup';

describe('saPmtilesLookup', () => {
  it('converts Point Isabel Lighthouse lon/lat to z14 fractional tile coordinates', () => {
    const t = lonLatToTileFrac(-97.2072, 26.0778, 14);
    expect(t.tx).toBe(3767);
    expect(t.ty).toBe(6961);
    expect(t.fx - t.tx).toBeGreaterThan(0);
    expect(t.fx - t.tx).toBeLessThan(1);
    expect(t.fy - t.ty).toBeGreaterThan(0);
    expect(t.fy - t.ty).toBeLessThan(1);
  });

  it('detects point inside simple polygon and outside polygon', () => {
    const square = [
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
        { x: 0, y: 100 },
        { x: 0, y: 0 }
      ]
    ];
    expect(pointInRings(50, 50, square)).toBe(true);
    expect(pointInRings(150, 50, square)).toBe(false);
    expect(pointInRings(-10, 50, square)).toBe(false);
  });

  it('handles polygon with interior hole and island inside hole', () => {
    const outer = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
      { x: 0, y: 0 }
    ];
    const hole = [
      { x: 20, y: 20 },
      { x: 20, y: 80 },
      { x: 80, y: 80 },
      { x: 80, y: 20 },
      { x: 20, y: 20 }
    ];
    const island = [
      { x: 40, y: 40 },
      { x: 60, y: 40 },
      { x: 60, y: 60 },
      { x: 40, y: 60 },
      { x: 40, y: 40 }
    ];
    expect(pointInRings(10, 10, [outer, hole])).toBe(true);
    expect(pointInRings(50, 50, [outer, hole])).toBe(false);
    expect(pointInRings(50, 50, [outer, hole, island])).toBe(true);
    expect(pointInRings(30, 30, [outer, hole, island])).toBe(false);
  });

  it('handles disjoint multipolygon rings', () => {
    const partA = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
      { x: 0, y: 0 }
    ];
    const partB = [
      { x: 50, y: 50 },
      { x: 60, y: 50 },
      { x: 60, y: 60 },
      { x: 50, y: 60 },
      { x: 50, y: 50 }
    ];
    expect(pointInRings(5, 5, [partA, partB])).toBe(true);
    expect(pointInRings(55, 55, [partA, partB])).toBe(true);
    expect(pointInRings(30, 30, [partA, partB])).toBe(false);
  });
});
