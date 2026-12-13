import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import SaRiskMeter from '../../src/components/SaRiskMeter.vue';

// Covers the three visual classes a risk meter can render in:
//   1. positive  (level 0 -- "good", e.g. "Mostly resolved", "None within 150 m")
//   2. graded severity (level 1-3 -- moderate/elevated/high)
//   3. no-data (level null/NaN -- "Not mapped", "Couldn't load this just
//      now", or the cityOnly muted-sentence path entirely)
// These must stay visually distinct: a good reading must not look like a
// missing one, and a missing reading must not borrow any tier's color.
describe('SaRiskMeter', () => {
  it('renders the good (level 0) tier in its own color, never the no-data color', () => {
    const wrapper = mount(SaRiskMeter, {
      props: { label: 'Lead pipes', level: 0, word: 'Mostly resolved' }
    });
    const word = wrapper.get('.sa-meter-word');
    expect(word.classes()).toContain('is-lvl-0');
    expect(word.classes()).not.toContain('is-lvl-none');

    // The track gets the "good" modifier so its remaining pills tint green
    // rather than flat grey -- further separating it from the no-data look.
    expect(wrapper.get('.sa-meter-track').classes()).toContain('is-good');

    // The first pill is filled, the rest read as "empty" (tinted by the
    // track's .is-good modifier rather than left plain grey).
    const segs = wrapper.findAll('.sa-meter-seg');
    expect(segs).toHaveLength(4);
    expect(segs[0].classes()).toContain('is-fill-0');
    expect(segs[1].classes()).toContain('is-empty');
    expect(segs[2].classes()).toContain('is-empty');
    expect(segs[3].classes()).toContain('is-empty');
  });

  it('renders moderate/elevated/high tiers with distinct, non-colliding classes', () => {
    const levels = [1, 2, 3];
    const seen = new Set();
    for (const level of levels) {
      const wrapper = mount(SaRiskMeter, {
        props: { label: 'Flood', level, word: level === 3 ? 'High' : 'Elevated' }
      });
      const word = wrapper.get('.sa-meter-word');
      const cls = `is-lvl-${level}`;
      expect(word.classes()).toContain(cls);
      expect(word.classes()).not.toContain('is-lvl-0');
      expect(word.classes()).not.toContain('is-lvl-none');
      // The "good" track modifier belongs to level 0 only.
      expect(wrapper.get('.sa-meter-track').classes()).not.toContain('is-good');
      seen.add(cls);
    }
    expect(seen.size).toBe(3);
  });

  it('renders a no-reading state (level null) distinctly from every graded tier', () => {
    const wrapper = mount(SaRiskMeter, {
      props: { label: 'Vacancy & blight', level: null, word: "Couldn't load this just now" }
    });
    const word = wrapper.get('.sa-meter-word');
    expect(word.classes()).toContain('is-lvl-none');
    expect(word.classes()).not.toContain('is-lvl-0');
    expect(wrapper.get('.sa-meter-track').classes()).not.toContain('is-good');

    // No pill is filled -- every segment is the plain "empty" grey, not the
    // good tier's green-tinted empty.
    const segs = wrapper.findAll('.sa-meter-seg');
    for (const seg of segs) {
      expect(seg.classes()).toContain('is-empty');
    }
  });

  it('renders the not-applicable (cityOnly) state with no pills and no tier class at all', () => {
    const wrapper = mount(SaRiskMeter, {
      props: {
        label: 'Lead pipes',
        level: null,
        cityOnly: true,
        cityOnlyNote: 'City Water Division inventory — city addresses only'
      }
    });
    expect(wrapper.find('.sa-meter-track').exists()).toBe(false);
    expect(wrapper.find('.sa-meter-word').exists()).toBe(false);
    expect(wrapper.get('.sa-meter-cityonly').text()).toContain('City Water Division');
  });
});
