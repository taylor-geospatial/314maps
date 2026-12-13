// Accuracy harness for the cloud-native gazetteer matching engine
// (src/utils/saGazetteer.js), run against the LIVE published Parquet index over
// HTTP Range requests -- the same bytes the browser reads, no fixtures of the
// index itself.
//
// Usage:
//   bun run harness:geocoder                 # all 1,600 cases, gated thresholds
//   bun run harness:geocoder -- --category c # one category
//   bun run harness:geocoder -- --limit 50   # first N cases of each category
//   bun run harness:geocoder -- --out /tmp/results.json --verbose
//
// The case file (tests/fixtures/geocoder/gazetteer-cases.json, 1,600 queries)
// was generated from the published gazetteer itself, in five categories:
//   a_exact_city   500  exact city parcel addresses, verbatim
//   b_perturbed    500  the same 500, perturbed (suffix dropped/abbreviated,
//                       case folded, comma mashed, Saint/St, ordinals, directionals)
//   c_midrange_gap 300  house numbers that exist only INSIDE a parcel range row
//                       ("3835 Park Ave" inside "3801-3869 Park Ave")
//   d_county_nad   200  St. Louis County / NAD addresses
//   e_colloquial   100  hand-written colloquial queries (landmarks, bare
//                       streets, intersections, neighborhoods)
//
// Exit code is 1 when any gate in THRESHOLDS is missed, so this can be run as a
// CI-light accuracy check. It needs network (data.source.coop) and takes ~2-4
// minutes for the full set.

/* global process, console */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isInStLouisRegion } from '../src/utils/saConstants.js';
import { queryGazetteer } from '../src/utils/saGazetteer.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CASES = path.join(HERE, '..', 'tests', 'fixtures', 'geocoder', 'gazetteer-cases.json');
const COLLECTION_URL =
  process.env.GAZETTEER_COLLECTION_URL
  || 'https://data.source.coop/tge-labs/st-louis-open-data-mirror/government/stlouis-gazetteer/collection.json';

// Accuracy gates. a/b/d are the no-regression floors for exact matching; c is
// the range-interpolation gate; blended is the whole 1,600-case rate.
// e_colloquial is reported but not gated: it has no ground-truth feature ids
// and includes intersection queries the engine does not claim to answer.
const THRESHOLDS = Object.freeze({
  a_exact_city: 100,
  b_perturbed: 99,
  c_midrange_gap: 85,
  d_county_nad: 100,
  blended: 90
});

const CONCURRENCY = 8;
const QUERY_LIMIT = 4; // mirrors geocodeAddress() in saGeocoder.js

function parseArgs(argv) {
  const opts = { cases: DEFAULT_CASES, category: null, limit: 0, out: '', verbose: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--cases') opts.cases = argv[++i];
    else if (arg === '--category') opts.category = argv[++i];
    else if (arg === '--limit') opts.limit = Number(argv[++i]) || 0;
    else if (arg === '--out') opts.out = argv[++i];
    else if (arg === '--verbose') opts.verbose = true;
  }
  return opts;
}

function selectCases(all, { category, limit }) {
  const perCategory = new Map();
  const out = [];
  for (const c of all) {
    if (category && !c.category.startsWith(category)) {
      continue;
    }
    const seen = perCategory.get(c.category) || 0;
    if (limit && seen >= limit) {
      continue;
    }
    perCategory.set(c.category, seen + 1);
    out.push(c);
  }
  return out;
}

/**
 * Per-category success definition.
 *
 * a/b/d: the expected feature id must appear in the top-4 hits.
 * c: the queried house number has no row of its own, so success is a USABLE
 *    point for that exact number -- some returned hit must be labelled with the
 *    number that was typed (which is what range interpolation produces).
 * e: no ground truth, so success is "returned something".
 */
function judge(testCase, hits) {
  if (testCase.expectedFeatureId) {
    return hits.some(h => h.id === testCase.expectedFeatureId);
  }
  if (testCase.category === 'c_midrange_gap') {
    const queried = testCase.query.match(/^(\d+)/)?.[1];
    return hits.some(h => h.label.match(/^(\d+)/)?.[1] === queried);
  }
  return hits.length > 0;
}

async function runCase(testCase) {
  let hits = [];
  let error = null;
  const started = Date.now();
  try {
    hits = await queryGazetteer(testCase.query, {
      collectionUrl: COLLECTION_URL,
      limit: QUERY_LIMIT,
      boundsCheck: isInStLouisRegion
    });
  }
  catch (e) {
    error = String(e?.message || e);
  }
  const top = hits[0] || null;
  return {
    id: testCase.id,
    category: testCase.category,
    perturbation: testCase.perturbation || null,
    query: testCase.query,
    success: judge(testCase, hits),
    nHits: hits.length,
    topLabel: top ? top.label : null,
    topKind: top ? top.kind : null,
    topMatch: top ? top.match : null,
    rangeRowName: testCase.rangeRowName || null,
    ms: Date.now() - started,
    error
  };
}

async function runAll(cases) {
  const results = [];
  let next = 0;
  let done = 0;
  async function worker() {
    while (next < cases.length) {
      const testCase = cases[next++];
      results.push(await runCase(testCase));
      done++;
      if (done % 100 === 0) {
        console.error(`  progress ${done}/${cases.length}`);
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  return results;
}

function rate(rows) {
  const ok = rows.filter(r => r.success).length;
  return { ok, total: rows.length, pct: rows.length ? (100 * ok) / rows.length : 0 };
}

function report(results, { verbose }) {
  const byCategory = new Map();
  for (const r of results) {
    if (!byCategory.has(r.category)) {
      byCategory.set(r.category, []);
    }
    byCategory.get(r.category).push(r);
  }

  console.log('\nCategory              hits      rate    gate');
  console.log('-------------------------------------------------');
  let failed = false;
  for (const category of [...byCategory.keys()].sort()) {
    const rows = byCategory.get(category);
    const { ok, total, pct } = rate(rows);
    const gate = THRESHOLDS[category];
    const verdict = gate == null ? '  --' : (pct + 1e-9 >= gate ? `  ok (>=${gate}%)` : `  FAIL (<${gate}%)`);
    if (gate != null && pct + 1e-9 < gate) {
      failed = true;
    }
    console.log(`${category.padEnd(18)} ${String(ok).padStart(4)}/${String(total).padEnd(5)} ${pct.toFixed(1).padStart(6)}%${verdict}`);
  }

  const blended = rate(results);
  const blendedOk = blended.pct + 1e-9 >= THRESHOLDS.blended;
  if (!blendedOk) {
    failed = true;
  }
  console.log('-------------------------------------------------');
  console.log(`${'blended'.padEnd(18)} ${String(blended.ok).padStart(4)}/${String(blended.total).padEnd(5)} ${blended.pct.toFixed(1).padStart(6)}%  ${blendedOk ? `ok (>=${THRESHOLDS.blended}%)` : `FAIL (<${THRESHOLDS.blended}%)`}`);

  const interpolated = results.filter(r => r.topMatch === 'interpolated').length;
  const latencies = results.map(r => r.ms).sort((a, b) => a - b);
  console.log(`\ninterpolated top hits: ${interpolated}   latency p50 ${latencies[Math.floor(latencies.length * 0.5)]}ms p95 ${latencies[Math.floor(latencies.length * 0.95)]}ms`);

  const errors = results.filter(r => r.error);
  if (errors.length > 0) {
    console.log(`\nerrors: ${errors.length} (first: ${errors[0].query} -> ${errors[0].error})`);
  }

  if (verbose) {
    for (const category of [...byCategory.keys()].sort()) {
      const misses = byCategory.get(category).filter(r => !r.success);
      if (misses.length === 0) {
        continue;
      }
      console.log(`\n--- ${category} misses (${misses.length}) ---`);
      for (const m of misses.slice(0, 40)) {
        console.log(`  "${m.query}"${m.perturbation ? ` [${m.perturbation}]` : ''}${m.rangeRowName ? ` [range ${m.rangeRowName}]` : ''} -> nHits=${m.nHits} top=${JSON.stringify(m.topLabel)}`);
      }
    }
  }

  return !failed;
}

const opts = parseArgs(process.argv.slice(2));
const allCases = JSON.parse(fs.readFileSync(opts.cases, 'utf8'));
const cases = selectCases(allCases, opts);
console.error(`geocoder harness: ${cases.length} cases against ${COLLECTION_URL}`);

const results = await runAll(cases);
if (opts.out) {
  fs.writeFileSync(opts.out, JSON.stringify(results, null, 0));
  console.error(`wrote ${opts.out}`);
}
const passed = report(results, opts);
process.exit(passed ? 0 : 1);
