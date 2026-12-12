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
    expect(formatCoord(38.6247)).toBe('38.6247');
    expect(formatCoord(-90.1847)).toBe('-90.1847');
    expect(formatCoord(38.60312)).toBe('38.60312');
    expect(formatCoord(Number.NaN)).toBe('');
  });

  it('normalizes lenses and parses valid St. Louis region coordinates', () => {
    expect(normalizeLens('flood')).toBe('flood');
    expect(normalizeLens('ACTIVITY')).toBe('activity');
    expect(normalizeLens('unknown')).toBe(DEFAULT_LENS);
    expect(normalizeLens(null)).toBe(DEFAULT_LENS);

    expect(parseAtParam('38.6247,-90.1847')).toEqual({ lat: 38.6247, lon: -90.1847 });
    expect(parseAtParam('38.6031,-90.1994')).toEqual({ lat: 38.6031, lon: -90.1994 });
    expect(parseAtParam('29.4260,-98.4861')).toBeNull(); // San Antonio (outside the St. Louis region)
    expect(parseAtParam('bad')).toBeNull();
    expect(parseAtParam('38.6247')).toBeNull();
  });

  it('parses at+place, legacy at+label, optional lens, and bare ?place= queries', () => {
    expect(parseLocationQuery({
      at: '38.6247,-90.1847',
      place: 'Gateway Arch',
      lens: 'flood'
    })).toEqual({
      kind: 'coords',
      lat: 38.6247,
      lon: -90.1847,
      label: 'Gateway Arch',
      lens: 'flood'
    });

    expect(parseLocationQuery({
      at: '38.6031,-90.1994',
      label: 'Soulard'
    })).toEqual({
      kind: 'coords',
      lat: 38.6031,
      lon: -90.1994,
      label: 'Soulard',
      lens: 'neighborhood'
    });

    expect(parseLocationQuery({ at: '38.6247,-90.1847' })).toEqual({
      kind: 'coords',
      lat: 38.6247,
      lon: -90.1847,
      label: '38.6247° N, 90.1847° W',
      lens: 'neighborhood'
    });

    expect(parseLocationQuery({ place: '730 Carroll St, Soulard', lens: 'flood' })).toEqual({
      kind: 'place',
      query: '730 Carroll St, Soulard',
      lens: 'flood'
    });

    expect(parseLocationQuery({})).toBeNull();
  });

  it('parses window.location.search fallback queries', () => {
    expect(parseSearchLocationQuery('?place=Gateway+Arch&lens=activity')).toEqual({
      kind: 'place',
      query: 'Gateway Arch',
      lens: 'activity'
    });
    expect(parseSearchLocationQuery('?at=38.6247,-90.1847&place=Gateway+Arch')).toEqual({
      kind: 'coords',
      lat: 38.6247,
      lon: -90.1847,
      label: 'Gateway Arch',
      lens: 'neighborhood'
    });
    expect(parseSearchLocationQuery('')).toBeNull();
  });

  it('builds and clears route query objects while preserving unrelated params', () => {
    const withPlace = buildLocationRouteQuery(
      { '.category': 'boundaries', label: 'Old' },
      { lat: 38.6247, lon: -90.1847, label: 'Gateway Arch' },
      'neighborhood'
    );
    expect(withPlace).toEqual({
      '.category': 'boundaries',
      at: '38.6247,-90.1847',
      place: 'Gateway Arch'
    });

    const withFlood = buildLocationRouteQuery(
      withPlace,
      { lat: 38.6031, lon: -90.1994, label: 'Soulard' },
      'flood'
    );
    expect(withFlood).toEqual({
      '.category': 'boundaries',
      at: '38.6031,-90.1994',
      place: 'Soulard',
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

  it('builds canonical share URLs for both /314maps/ subpath and apex / hosts', () => {
    expect(
      buildShareUrl(
        'https://research.taylorgeospatial.org/314maps/#/',
        { lat: 38.6247, lon: -90.1847, label: 'Gateway Arch, St. Louis' }
      )
    ).toBe('https://research.taylorgeospatial.org/314maps/#/?at=38.6247,-90.1847&place=Gateway+Arch,+St.+Louis');

    expect(
      buildShareUrl(
        'https://research.taylorgeospatial.org/314maps',
        { lat: 38.6556, lon: -90.303, label: 'Delmar Loop' },
        'flood'
      )
    ).toBe('https://research.taylorgeospatial.org/314maps/#/?at=38.6556,-90.3030&place=Delmar+Loop&lens=flood');

    expect(
      buildShareUrl(
        'https://research.taylorgeospatial.org/314maps/#/?old=1',
        { lat: 38.6031, lon: -90.1994, label: 'Soulard' },
        'flood'
      )
    ).toBe('https://research.taylorgeospatial.org/314maps/#/?at=38.6031,-90.1994&place=Soulard&lens=flood');

    expect(buildShareUrl('https://research.taylorgeospatial.org/314maps/#/', null)).toBe('https://research.taylorgeospatial.org/314maps/#/');
  });

  it('resolves bare ?place= text via starter places, local index, and geocoder fallback', async () => {
    const starterPlaces = [
      { kind: 'address', kindLabel: 'Address', label: 'Gateway Arch', lon: -90.1847, lat: 38.6247 }
    ];
    const geocode = vi.fn().mockResolvedValue([
      { kind: 'address', kindLabel: 'Address', label: '730 Carroll St, St. Louis, MO', lon: -90.1994, lat: 38.6031 }
    ]);
    const loadPlaces = vi.fn().mockResolvedValue([
      { k: 'neighborhood', n: 'Delmar Loop', sub: 'Neighborhood · St. Louis', c: [-90.303, 38.6556] }
    ]);

    const fromStarter = await resolvePlaceFromText('gateway arch', { starterPlaces, loadPlaces, geocode });
    expect(fromStarter).toMatchObject({ label: 'Gateway Arch', lat: 38.6247, lon: -90.1847, source: 'url' });
    expect(geocode).not.toHaveBeenCalled();

    const fromLocal = await resolvePlaceFromText('Delmar Loop', { starterPlaces, loadPlaces, geocode });
    expect(fromLocal).toMatchObject({ label: 'Delmar Loop', lat: 38.6556, lon: -90.303, source: 'url' });
    expect(geocode).not.toHaveBeenCalled();

    const fromGeocode = await resolvePlaceFromText('730 Carroll St', { starterPlaces, loadPlaces, geocode });
    expect(geocode).toHaveBeenCalledTimes(1);
    expect(fromGeocode).toMatchObject({ label: '730 Carroll St, St. Louis, MO', source: 'url' });
  });
});
