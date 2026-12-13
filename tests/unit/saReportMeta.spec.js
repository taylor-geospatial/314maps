import { describe, expect, it } from 'vitest';
import {
  METER_FILL_HEX,
  METER_FILL_HEX_NONE,
  METER_WORD_HEX,
  METER_WORD_HEX_NONE,
  meterFillHex,
  meterWordHex
} from '../../src/utils/saReportMeta';

// The PDF and PPTX renderers used to each hand-roll
// `level >= 2 ? BRAND.clayDark : level === 1 ? '#8F5C00' : BRAND.muted`,
// which both drew a good (level 0) reading in the same muted grey as "no
// data at all" -- the same bug the live meter had. These tests pin the
// shared tier -> color map both renderers now call through, so the mapping
// can't silently re-fork or regress back to the no-data color for level 0.
describe('saReportMeta meter tier colors', () => {
  it('gives every tier (0-3) and the no-data state a distinct word color', () => {
    const colors = [meterWordHex(0), meterWordHex(1), meterWordHex(2), meterWordHex(3), meterWordHex(null)];
    expect(new Set(colors).size).toBe(5);
  });

  it('never reuses the no-data word color for the good tier', () => {
    expect(meterWordHex(0)).not.toBe(METER_WORD_HEX_NONE);
    expect(meterWordHex(0)).toBe(METER_WORD_HEX[0]);
  });

  it('falls back to the no-data word color for anything non-finite', () => {
    expect(meterWordHex(null)).toBe(METER_WORD_HEX_NONE);
    expect(meterWordHex(undefined)).toBe(METER_WORD_HEX_NONE);
    expect(meterWordHex(NaN)).toBe(METER_WORD_HEX_NONE);
  });

  it('clamps out-of-range levels into 0-3', () => {
    expect(meterWordHex(-1)).toBe(METER_WORD_HEX[0]);
    expect(meterWordHex(7)).toBe(METER_WORD_HEX[3]);
  });

  it('gives every tier and the no-data state a distinct pill-fill color, good tier included', () => {
    const fills = [meterFillHex(0), meterFillHex(1), meterFillHex(2), meterFillHex(3), meterFillHex(null)];
    expect(new Set(fills).size).toBe(5);
    expect(meterFillHex(0)).not.toBe(METER_FILL_HEX_NONE);
    expect(meterFillHex(0)).toBe(METER_FILL_HEX[0]);
    expect(meterFillHex(null)).toBe(METER_FILL_HEX_NONE);
  });
});
