import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_LENS,
  SHARE_QUERY_KEYS,
  buildLocationRouteQuery,
  buildShareUrl,
  formatCoord,
  normalizeLens,
  parseAtParam,
  parseLocationQuery,
  parseSearchLocationQuery,
  resolvePlaceFromText,
  sameQueryObject
} from '../../src/utils/saShareUrl';

describe('shareable address URL helpers', () => {
  it('formats coordinates cleanly to 4-5 decimals without trailing 5th zero', () => {
    expect(formatCoord(26.0778)).toBe('26.0778');
    expect(formatCoord(-97.2072)).toBe('-97.2072');
    expect(formatCoord(25.90173)).toBe('25.90173');
    expect(formatCoord(Number.NaN)).toBe('');
  });

  it('normalizes lenses and parses valid Cameron County coordinates', () => {
    expect(normalizeLens('flood')).toBe('flood');
    expect(normalizeLens('ACTIVITY')).toBe('activity');
    expect(normalizeLens('unknown')).toBe(DEFAULT_LENS);
    expect(normalizeLens(null)).toBe(DEFAULT_LENS);

    expect(parseAtParam('26.0778,-97.2072')).toEqual({ lat: 26.0778, lon: -97.2072 });
    expect(parseAtParam('25.9017,-97.4975')).toEqual({ lat: 25.9017, lon: -97.4975 });
    expect(parseAtParam('29.4260,-98.4861')).toBeNull(); // San Antonio (outside Cameron)
    expect(parseAtParam('bad')).toBeNull();
    expect(parseAtParam('26.0778')).toBeNull();
  });

  it('parses at+place, legacy at+label, optional lens, and bare ?place= queries', () => {
    expect(parseLocationQuery({
      at: '26.0778,-97.2072',
      place: 'Point Isabel Lighthouse',
      lens: 'flood'
    })).toEqual({
      kind: 'coords',
      lat: 26.0778,
      lon: -97.2072,
      label: 'Point Isabel Lighthouse',
      lens: 'flood'
    });

    expect(parseLocationQuery({
      at: '25.9017,-97.4975',
      label: 'Downtown Brownsville'
    })).toEqual({
      kind: 'coords',
      lat: 25.9017,
      lon: -97.4975,
      label: 'Downtown Brownsville',
      lens: 'neighborhood'
    });

    expect(parseLocationQuery({ at: '26.0778,-97.2072' })).toEqual({
      kind: 'coords',
      lat: 26.0778,
      lon: -97.2072,
      label: '26.0778° N, 97.2072° W',
      lens: 'neighborhood'
    });

    expect(parseLocationQuery({ place: '1 Rocket Rd, Starbase', lens: 'flood' })).toEqual({
      kind: 'place',
      query: '1 Rocket Rd, Starbase',
      lens: 'flood'
    });

    expect(parseLocationQuery({})).toBeNull();
  });

  it('parses window.location.search fallback queries', () => {
    expect(parseSearchLocationQuery('?place=Point+Isabel+Lighthouse&lens=activity')).toEqual({
      kind: 'place',
      query: 'Point Isabel Lighthouse',
      lens: 'activity'
    });
    expect(parseSearchLocationQuery('?at=26.0778,-97.2072&place=Point+Isabel+Lighthouse')).toEqual({
      kind: 'coords',
      lat: 26.0778,
      lon: -97.2072,
      label: 'Point Isabel Lighthouse',
      lens: 'neighborhood'
    });
    expect(parseSearchLocationQuery('')).toBeNull();
  });

  it('builds and clears route query objects while preserving unrelated params', () => {
    const withPlace = buildLocationRouteQuery(
      { '.category': 'boundaries', label: 'Old' },
      { lat: 26.0778, lon: -97.2072, label: 'Point Isabel Lighthouse' },
      'neighborhood'
    );
    expect(withPlace).toEqual({
      '.category': 'boundaries',
      at: '26.0778,-97.2072',
      place: 'Point Isabel Lighthouse'
    });

    const withFlood = buildLocationRouteQuery(
      withPlace,
      { lat: 25.9017, lon: -97.4975, label: 'Downtown Brownsville' },
      'flood'
    );
    expect(withFlood).toEqual({
      '.category': 'boundaries',
      at: '25.9017,-97.4975',
      place: 'Downtown Brownsville',
      lens: 'flood'
    });

    const cleared = buildLocationRouteQuery(withFlood, null);
    expect(cleared).toEqual({ '.category': 'boundaries' });

    expect(sameQueryObject(withPlace, { ...withPlace })).toBe(true);
    expect(sameQueryObject(withPlace, withFlood)).toBe(false);
    expect(SHARE_QUERY_KEYS.has('at')).toBe(true);
    expect(SHARE_QUERY_KEYS.has('place')).toBe(true);
    expect(SHARE_QUERY_KEYS.has('lens')).toBe(true);
  });

  it('builds canonical share URLs for both /956maps/ subpath and apex / hosts', () => {
    expect(
      buildShareUrl(
        'https://isaaccorley.github.io/956maps/#/',
        { lat: 26.0778, lon: -97.2072, label: 'Point Isabel Lighthouse, Port Isabel' }
      )
    ).toBe('https://isaaccorley.github.io/956maps/#/?at=26.0778,-97.2072&place=Point+Isabel+Lighthouse,+Port+Isabel');

    expect(
      buildShareUrl(
        'https://isaaccorley.github.io/956maps',
        { lat: 25.9972, lon: -97.156, label: '1 Rocket Rd, Starbase' },
        'flood'
      )
    ).toBe('https://isaaccorley.github.io/956maps/#/?at=25.9972,-97.1560&place=1+Rocket+Rd,+Starbase&lens=flood');

    expect(
      buildShareUrl(
        'https://956maps.com/#/?old=1',
        { lat: 25.9017, lon: -97.4975, label: 'Downtown Brownsville' },
        'flood'
      )
    ).toBe('https://956maps.com/#/?at=25.9017,-97.4975&place=Downtown+Brownsville&lens=flood');

    expect(buildShareUrl('https://956maps.com/#/', null)).toBe('https://956maps.com/#/');
  });

  it('resolves bare ?place= text via starter places, local index, and geocoder fallback', async () => {
    const starterPlaces = [
      { kind: 'address', kindLabel: 'Address', label: 'Point Isabel Lighthouse', lon: -97.2072, lat: 26.0778 }
    ];
    const geocode = vi.fn().mockResolvedValue([
      { kind: 'address', kindLabel: 'Address', label: '1001 E Elizabeth St, Brownsville, TX', lon: -97.4975, lat: 25.9017 }
    ]);
    const loadPlaces = vi.fn().mockResolvedValue([
      { k: 'municipality', n: 'South Padre Island', sub: 'Barrier island city · 78597', c: [-97.1681, 26.1118] }
    ]);

    const fromStarter = await resolvePlaceFromText('point isabel lighthouse', { starterPlaces, loadPlaces, geocode });
    expect(fromStarter).toMatchObject({ label: 'Point Isabel Lighthouse', lat: 26.0778, lon: -97.2072, source: 'url' });
    expect(geocode).not.toHaveBeenCalled();

    const fromLocal = await resolvePlaceFromText('South Padre Island', { starterPlaces, loadPlaces, geocode });
    expect(fromLocal).toMatchObject({ label: 'South Padre Island', lat: 26.1118, lon: -97.1681, source: 'url' });
    expect(geocode).not.toHaveBeenCalled();

    const fromGeocode = await resolvePlaceFromText('1001 E Elizabeth St', { starterPlaces, loadPlaces, geocode });
    expect(geocode).toHaveBeenCalledTimes(1);
    expect(fromGeocode).toMatchObject({ label: '1001 E Elizabeth St, Brownsville, TX', source: 'url' });
  });
});
