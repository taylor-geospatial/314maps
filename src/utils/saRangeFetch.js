// Range-read fetch policy, shared by every PMTiles and GeoParquet reader.
//
// Chrome serialises concurrent Range GETs that share a URL behind its HTTP-
// cache entry lock: only one in-flight request per cache entry may write it,
// so the rest queue, and one that queues too long is abandoned. Every tile of
// a PMTiles archive and every row group of a GeoParquet is a Range GET
// against the same URL, and the briefing fires many at once, so this is the
// steady state here, not an edge case. Measured by the Portolan FIRMS
// explorer (apps/firms-explorer/deck.html) at about 5x: eight 64 KiB reads
// took 13-21 s as issued against ~3.4 s with `cache: "no-store"`, and larger
// batches stopped finishing at all.
//
// Nothing is given up by opting out of the cache: data.source.coop answers
// with `cache-control: private, no-cache`, so the disk cache never served
// these bytes without a revalidation round-trip anyway, and each module keeps
// its own in-memory caches (pinned footers, directory caches, full-table
// caches) for reuse within a session.
//
// pmtiles knows about the lock -- FetchSource's `chromeWindowsNoCache` sets
// exactly this fetch flag -- but auto-enables it only for Chromium on
// Windows. The lock is not Windows-only (the numbers above are macOS), so
// openPmtilesSource sets it by hand. That reaches past the published API, so
// it checks the field still exists rather than silently going slow.

import { FetchSource } from 'pmtiles';

/** `requestInit` for hyparquet's asyncBufferFromUrl: every ranged read skips
 *  Chrome's cache lock. Spread extra fields (such as an AbortSignal) in. */
export const RANGE_REQUEST_INIT = { cache: 'no-store' };

/**
 * A PMTiles source whose Range GETs bypass Chrome's cache lock. Pass to
 * `new PMTiles(openPmtilesSource(url), ...)` wherever a bare URL went before.
 */
export function openPmtilesSource(url) {
  const src = new FetchSource(url);
  if (!('chromeWindowsNoCache' in src)) {
    console.warn('pmtiles FetchSource no longer carries the no-cache flag; '
      + "range reads will serialise behind Chrome's cache lock");
  }
  src.chromeWindowsNoCache = true;
  return src;
}
