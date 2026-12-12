// Zero-dependency constants & Cameron County bounds shared across entry shell,
// share URL parsing, geocoder, and 3D neighborhood engine (keeps proj4 out of entry bundle).

export const SHARE_QUERY_KEYS = new Set(['at', 'place', 'label', 'lens']);
export const DEFAULT_LENS = 'neighborhood';
export const VALID_LENSES = new Set(['neighborhood', 'flood', 'activity']);

// Cameron County strict bbox is [-97.92, 25.82, -97.10, 26.44];
// padded ±0.04 deg for offshore South Padre Island / Boca Chica & border bridge tolerance.
export function isInCameron(lon, lat) {
  return (
    Number.isFinite(lon) &&
    Number.isFinite(lat) &&
    lon >= -97.96 &&
    lon <= -97.06 &&
    lat >= 25.78 &&
    lat <= 26.48
  );
}

// Backwards-compatible alias for internal callers during incremental porting.
export const isInBexar = isInCameron;
