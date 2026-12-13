import { describe, expect, it } from 'vitest';
import { isSuggestionHit, SUGGESTION_MATCH_CLASSES } from '../../src/utils/saGeocoder';

// Which classes of gazetteer hit may open a briefing on the visitor's behalf,
// and which must be offered as "Did you mean ...?" instead. The search box asks
// this question rather than restating the taxonomy.
describe('saGeocoder hit tiering', () => {
  it('resolves exact and interpolated hits', () => {
    expect(isSuggestionHit({ match: 'exact' })).toBe(false);
    // An interpolated point is a real address inside a published block, and it
    // says which block it came from -- it resolves like any other address.
    expect(isSuggestionHit({ match: 'interpolated' })).toBe(false);
  });

  it('offers suffix did-you-means and directional pairs instead of resolving them', () => {
    expect(isSuggestionHit({ match: 'suggestion' })).toBe(true);
    expect(isSuggestionHit({ match: 'directional' })).toBe(true);
    expect([...SUGGESTION_MATCH_CLASSES].sort()).toEqual(['directional', 'suggestion']);
  });

  it('treats an unclassified or missing hit as resolvable, not as a suggestion', () => {
    // Local places (public/data/stl_places.json) carry no match class.
    expect(isSuggestionHit({ source: 'local' })).toBe(false);
    expect(isSuggestionHit(null)).toBe(false);
    expect(isSuggestionHit(undefined)).toBe(false);
  });
});
