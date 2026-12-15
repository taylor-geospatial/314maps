// Zero-dependency constants & St. Louis bounds shared across entry shell,
// share URL parsing, geocoder, and 3D neighborhood engine (keeps proj4 out of entry bundle).

// The question cards, the answer page and the static question pages
// (scripts/generate-seo.mjs) all render the same copy-the-prompt button, and all
// three used to spell it differently ("Copy prompt" / "Copy agent prompt") with
// no hint of where the prompt is meant to go. One source for both strings.
export const COPY_PROMPT_LABEL = 'Copy AI prompt';
export const COPY_PROMPT_COPIED = 'Copied';
export const COPY_PROMPT_HINT =
  'Paste into ChatGPT or Claude to re-run and extend this analysis against the live data.';

// The answer page and the static question pages label the same `caveats`
// field, and spelled it differently ("Data notes & caveats:" / "Caveats:").
// One source for both.
export const CAVEATS_LABEL = 'Data notes & caveats:';

export const SHARE_QUERY_KEYS = new Set(['at', 'place', 'label', 'lens']);
// The /questions list's own filter state. Like SHARE_QUERY_KEYS these are UI
// params and must never be forwarded to a STAC request (see StacBrowser's
// parseQuery, which appends anything it does not recognise).
export const QUESTION_QUERY_KEYS = new Set(['q', 'theme']);
export const DEFAULT_LENS = 'neighborhood';
export const VALID_LENSES = new Set(['neighborhood', 'flood', 'activity']);

// City of St. Louis tight bbox: [-90.36, 38.49, -90.13, 38.81].
// Used for "is this inside the city" checks (location-briefing relevance,
// address-geocoding acceptance, neighborhood diorama bounds).
export function isInStLouisCity(lon, lat) {
  return (
    Number.isFinite(lon) &&
    Number.isFinite(lat) &&
    lon >= -90.36 &&
    lon <= -90.13 &&
    lat >= 38.49 &&
    lat <= 38.81
  );
}

// St. Louis region wide bbox: [-90.75, 38.35, -89.95, 38.95].
// Covers St. Louis County and the near Metro East (Illinois) side of the
// river. Used for geocoder/search bounds checks where results just outside
// the city limits (e.g. St. Louis County places) should still be accepted.
export function isInStLouisRegion(lon, lat) {
  return (
    Number.isFinite(lon) &&
    Number.isFinite(lat) &&
    lon >= -90.75 &&
    lon <= -89.95 &&
    lat >= 38.35 &&
    lat <= 38.95
  );
}
