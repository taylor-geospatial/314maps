// St. Louis County briefing: the layers that answer for an address OUTSIDE the
// City of St. Louis.
//
// Why this module exists. Almost every layer behind the city briefing is a City
// of St. Louis extract, and a county address used to fall through them as a row
// of false zeros -- "Lead pipes: No service points", "Vacancy & blight: None
// nearby" -- which reads as a clean bill of health for a block that was simply
// never surveyed. The honest alternative is either to say what a layer covers or
// to answer from a layer that does cover the point. This module is the second
// half of that: the county mirror's civic boundaries, the FEMA county flood
// delivery, and the national ACS/CDC tract files, which cover the whole region.
//
// Column names below were read off the published files, not off collection.json.
// Where the two disagree the file wins; the quirks are called out inline.

import {
  COUNTY_BASE,
  pickField,
  resolveOptionalLayer,
  resolvePmtilesUrl
} from './saLayerResolve';
import { queryParquetBBox } from './saNeighborhood3d';
import { queryPmtilesNear, queryPmtilesPoint } from './saPmtilesLookup';

// The national ACS tract file is the only mirrored source of tract geography
// that covers both the city and the county, so it is what resolves a county
// point to a GEOID. CDC PLACES is keyed by that GEOID.
//
// Both national collections are resolved from their own index entries rather
// than from a hardcoded base: they live on a third Source Cooperative
// repository, and AGENTS.md ("Data wiring: base URLs") is explicit that only
// the city and county mirror bases are ever written down in this app. The
// fallback paths below exist so a missing index entry degrades to no row, not
// to a wrong URL.
const NATIONAL_ACS_FALLBACK = 'tracts/tract-wellbeing/tract-wellbeing.pmtiles';
const NATIONAL_CDC_FALLBACK = 'health/places_tract/places_tract.parquet';
// `tract-income` carries the overall (non-race-disaggregated) median household
// income that `tract-wellbeing` lacks -- see AGENTS.md "census-acs-national
// carries no overall median household income". Unlike the CDC points file,
// this one publishes the actual tract polygon (not a representative point), so
// the address point sits inside its own row's real bbox and a narrow window
// around it is enough to land in the one row group that holds it.
const NATIONAL_INCOME_FALLBACK = 'tracts/tract-income/tract-income.parquet';
const INCOME_POINT_SEARCH_M = 1000;

// Same proximity window the city flood row uses, so the two jurisdictions'
// flood rows mean the same thing.
export const COUNTY_FLOOD_NEAR_RADIUS_M = 250;

// How far out it is still worth naming a county park, widened in two steps.
// County parks are large and sparse -- the nearest to Oakland is 1.7 km -- so a
// city-sized radius would report "none" for most of the county, which is not
// what the data says. The tile count grows with the square of the radius, so the
// wide ring is only paid for when the tight one comes up empty.
export const COUNTY_PARK_RADII_M = [1200, 3000];

const METRES_PER_DEG_LAT = 110574;

// Wide enough to contain the representative point of whatever tract the address
// is in, including the large outer-county tracts. Not a proximity threshold:
// the row is still selected by exact GEOID.
const CDC_POINT_SEARCH_M = 15000;

function degBox(lon, lat, radiusM) {
  const dLat = radiusM / METRES_PER_DEG_LAT;
  const dLon = dLat / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  return { xmin: lon - dLon, xmax: lon + dLon, ymin: lat - dLat, ymax: lat + dLat };
}

/**
 * Metres from a point to a bbox RECTANGLE (0 when the point is inside it).
 *
 * The briefing's other nearest-feature rows measure to `bbox.xmin/ymin`, which
 * is a polygon's south-west corner -- fine for the point layers they read, badly
 * wrong for a park the point is standing next to. Measuring to the rectangle is
 * still an over-estimate of the true edge distance but never by more than the
 * polygon's own extent, and it is monotone, so the nearest park really is the
 * nearest one.
 */
export function pointBoxDistanceM(box, lon, lat) {
  if (!box || !Number.isFinite(box.xmin)) {
    return Infinity;
  }
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const dx = Math.max(box.xmin - lon, 0, lon - box.xmax) * METRES_PER_DEG_LAT * cosLat;
  const dy = Math.max(box.ymin - lat, 0, lat - box.ymax) * METRES_PER_DEG_LAT;
  return Math.hypot(dx, dy);
}

// Widens the search until a named feature turns up, so the common (close) case
// does not pay for the tile fetches the rare (far) case needs.
async function nearestInRings(url, lon, lat, radii, nameField, signal) {
  for (const radiusM of radii) {
    const res = await queryPmtilesNear(url, lon, lat, { radiusM, signal });
    if (res?.hit && pickField(res.hit, [nameField])) {
      return res;
    }
  }
  return { hit: null, distM: null, inside: false };
}

function cleanText(value) {
  // County string columns pad with a single space rather than writing NULL:
  // police-departments.Precinct is ' ' on every municipal row, which any
  // truthiness test reads as a real precinct.
  const text = String(value ?? '').trim();
  return text && text !== '0' ? text : '';
}

/**
 * Civic boundaries the county publishes, all as PMTiles point queries so the
 * answer is real containment rather than a bounding-box guess.
 */
export async function lookupCountyCivic(lon, lat, { layerById, signal = null } = {}) {
  const pm = (id, rel) => resolvePmtilesUrl(layerById, COUNTY_BASE, id, rel, true);

  const councilPm = pm('council-districts', 'county-services/council-districts/council-districts.pmtiles');
  const firePm = pm('fire-districts', 'emergency-communications/fire-districts/fire-districts.pmtiles');
  const esnPm = pm('esn-boundaries', 'emergency-communications/esn-boundaries/esn-boundaries.pmtiles');
  const policePm = pm('police-departments', 'police/police-departments/police-departments.pmtiles');
  const zoningPm = pm('stlouis-county-zoning', 'urban-planning/zoning/zoning.pmtiles');
  const taxPm = pm('tax-code-boundaries', 'county-services/tax-code-boundaries/tax-code-boundaries.pmtiles');

  const parkPm = pm('county-parks', 'parks/county-parks/county-parks.pmtiles');

  const point = url => (url ? queryPmtilesPoint(url, lon, lat, { limit: 1, signal }) : Promise.resolve([]));

  const settled = await Promise.allSettled([
    point(councilPm),
    point(firePm),
    point(esnPm),
    point(policePm),
    point(zoningPm),
    point(taxPm),
    // Polygon-edge distance, not bbox distance: a park's bounding box can be far
    // larger than the park, which reorders the candidates (measured in the city
    // layer, where the bbox method named the wrong nearest park).
    parkPm
      ? nearestInRings(parkPm, lon, lat, COUNTY_PARK_RADII_M, 'PARK_NAME', signal)
      : Promise.resolve({ hit: null, distM: null, inside: false })
  ]);

  const val = i => (settled[i]?.status === 'fulfilled' ? settled[i].value : null);
  const row = i => (Array.isArray(val(i)) ? val(i)[0] : null) || null;

  const out = {
    councilDistrict: null,
    fireDistrict: null,
    esn: null,
    policeDepartment: null,
    zoning: null,
    taxCode: null,
    nearestPark: null
  };

  const councilRow = row(0);
  if (councilRow) {
    // LONGNAME is literally "District 5"; there is no council-member name in
    // this file (all 7 rows carry only OBJECTID/LONGNAME/SHORTNAME/DISTRICT/
    // COLOR), so the row cannot name an official however much it would like to.
    const name = cleanText(pickField(councilRow, ['LONGNAME', 'SHORTNAME']));
    const num = pickField(councilRow, ['DISTRICT']);
    if (name || num !== null) {
      out.councilDistrict = {
        name: name || `District ${num}`,
        number: num !== null ? String(num) : ''
      };
    }
  }

  const fireRow = row(1);
  if (fireRow) {
    // DISTRICT_TYPE is the catalog's corrected column; FD_TYPE is the upstream
    // one the county never fixed. Prefer the corrected one, fall back.
    const name = cleanText(pickField(fireRow, ['FIRE_DISTRICT']));
    if (name) {
      out.fireDistrict = {
        name,
        type: cleanText(pickField(fireRow, ['DISTRICT_TYPE', 'FD_TYPE'])),
        provider: cleanText(pickField(fireRow, ['PROVIDER']))
      };
    }
  }

  const esnRow = row(2);
  if (esnRow) {
    const esn = pickField(esnRow, ['ESN']);
    if (esn !== null) {
      // The *_CLEAN columns are the catalog's normalized versions of the four
      // upstream agency columns; prefer them.
      out.esn = {
        number: String(esn),
        psap: cleanText(pickField(esnRow, ['PSAP_CLEAN', 'PSAP'])),
        police: cleanText(pickField(esnRow, ['POLICE_CLEAN', 'POLICE'])),
        fire: cleanText(pickField(esnRow, ['FIRE_CLEAN', 'FIRE'])),
        ems: cleanText(pickField(esnRow, ['EMS_CLEAN', 'EMS']))
      };
    }
  }

  const policeRow = row(3);
  if (policeRow) {
    const name = cleanText(pickField(policeRow, ['Police_Dep']));
    if (name) {
      out.policeDepartment = {
        name,
        phone: cleanText(pickField(policeRow, ['PhoneNumbe'])),
        address: cleanText(pickField(policeRow, ['Address'])),
        website: cleanText(pickField(policeRow, ['Website'])),
        precinct: cleanText(pickField(policeRow, ['Precinct']))
      };
    }
  }

  // County zoning covers UNINCORPORATED areas only -- 2,605 polygons, with the
  // 90-odd incorporated municipalities' own codes not mirrored. A miss here is
  // therefore a finding ("zoned by the municipality"), not a gap.
  const zoningRow = row(4);
  out.zoning = zoningRow
    ? { code: cleanText(pickField(zoningRow, ['ZONING'])), unincorporated: true }
    : { code: '', unincorporated: false };

  const taxRow = row(5);
  if (taxRow) {
    // The tax code is LABELTXT, not MUNICODE -- MUNICODE ('041') is the
    // municipality code and is a zero-padded VARCHAR, so it must not be
    // cast to a number for display either.
    const code = pickField(taxRow, ['LABELTXT']);
    if (code !== null) {
      out.taxCode = { code: String(code), municipality: cleanText(pickField(taxRow, ['MUNICIPALITY'])) };
    }
  }

  const parkRes = val(6);
  const parkName = parkRes?.hit ? pickField(parkRes.hit, ['PARK_NAME']) : null;
  if (parkName) {
    const acres = Number(pickField(parkRes.hit, ['Area_Acres']));
    out.nearestPark = {
      // PARK_NAME carries a stray double space upstream ("Grant's Trail  Park").
      name: String(parkName).replace(/\s{2,}/g, ' ').trim(),
      municipality: cleanText(pickField(parkRes.hit, ['MUNICIPALITY'])),
      acres: Number.isFinite(acres) && acres > 0 ? Math.round(acres * 10) / 10 : null,
      distM: parkRes.inside ? 0 : Math.round(parkRes.distM ?? 0)
    };
  }

  return out;
}

/**
 * Flood for a county point, from the county's FEMA NFHL delivery.
 *
 * Deliberately the same shape and the same conditional as the city flood row:
 * the county file holds SFHA and 0.2%-chance polygons but NO Zone X polygons at
 * all, so "no polygon here" is the only way it can say "minimal" -- exactly like
 * the city's 329-polygon floodplain layer. A point far from any polygon
 * therefore gets no flood row rather than a meaningless "Not mapped".
 */
export async function lookupCountyFlood(lon, lat, { layerById, signal = null } = {}) {
  const floodPm = resolvePmtilesUrl(
    layerById,
    COUNTY_BASE,
    'stlouis-county-flood-hazard',
    'natural-disaster-and-environmental/flood-hazard/flood-hazard.pmtiles',
    true
  );
  if (!floodPm) {
    return { floodZone: null, floodNearby: null };
  }

  const [hit, near] = await Promise.all([
    queryPmtilesPoint(floodPm, lon, lat, { limit: 4, signal }).catch(() => []),
    queryPmtilesNear(floodPm, lon, lat, { radiusM: COUNTY_FLOOD_NEAR_RADIUS_M, signal })
      .catch(() => ({ hit: null, distM: null, inside: false }))
  ]);

  const zoneOf = r => String(pickField(r, ['FLD_ZONE']) || '');
  const isHigh = r => /^(A|AE|AH|AO|AR|V|VE)\b/i.test(zoneOf(r));
  const best = (Array.isArray(hit) ? hit : []).find(isHigh)
    || (Array.isArray(hit) ? hit : [])[0]
    || (near?.inside ? near.hit : null);

  let floodZone = null;
  if (best) {
    const zone = zoneOf(best);
    if (zone) {
      // ZONE_CLASS duplicates FLD_ZONE except on the 59 floodway rows, which are
      // byte-identical duplicates of their SFHA twins -- so read FLOODWAY for the
      // subtype rather than unioning a separate floodway layer and double-counting.
      const floodway = cleanText(pickField(best, ['FLOODWAY']));
      const zoneClass = cleanText(pickField(best, ['ZONE_CLASS']));
      floodZone = {
        zone,
        subtype: floodway || (zoneClass !== zone ? zoneClass : ''),
        highRisk: isHigh(best),
        bfe: null
      };
    }
  }

  return {
    floodZone,
    floodNearby: {
      within: Boolean(near?.hit),
      inside: Boolean(near?.inside),
      distM: Number.isFinite(near?.distM) ? Math.round(near.distM) : null,
      radiusM: COUNTY_FLOOD_NEAR_RADIUS_M
    }
  };
}

/**
 * ACS and CDC readings for any point in the region, from the national tract
 * files. The city equivalents (`acs-block-groups`, `cdc-places`) hold 314 block
 * groups and 104 tracts inside the city limits and have no row at all for a
 * county address.
 *
 * Verified equal where they overlap: at the same city tract the national CDC
 * file returns the identical diabetes and uninsured figures as the city file,
 * and national `tract-income` matches city `acs-tracts` exactly. So this is a
 * coverage extension, not a different measurement.
 */
export async function lookupNationalTract(lon, lat, { layerById, signal = null } = {}) {
  // No base is passed: the entry's own absolute dataUrl is what resolves this,
  // and an absent entry yields null rather than a guessed URL.
  const url = resolvePmtilesUrl(layerById, '', 'census-acs-national', NATIONAL_ACS_FALLBACK, true);
  if (!url || !/^https?:/i.test(url)) {
    return { tract: null, health: null };
  }
  const rows = await queryPmtilesPoint(url, lon, lat, { limit: 1, signal }).catch(() => []);
  const row = rows[0];
  if (!row) {
    return { tract: null, health: null };
  }
  const geoid = String(pickField(row, ['geoid', 'GEOID']) || '');
  if (!geoid) {
    return { tract: null, health: null };
  }

  const num = (...names) => {
    const v = Number(pickField(row, names));
    return Number.isFinite(v) ? v : null;
  };
  const tract = {
    geoid,
    name: String(pickField(row, ['name']) || ''),
    population: num('population'),
    uninsuredPct: num('pct_uninsured'),
    disabilityPct: num('pct_with_disability'),
    foreignBornPct: num('pct_foreign_born'),
    // tract-wellbeing carries only race-disaggregated medians; the overall
    // figure comes from the sibling tract-income collection, fetched below by
    // the GEOID this containment query just resolved.
    medianIncome: null,
    source: 'census-acs-national'
  };

  const [health, medianIncome] = await Promise.all([
    lookupNationalHealth(lon, lat, geoid, { layerById, signal }),
    lookupNationalIncome(lon, lat, geoid, { layerById, signal })
  ]);
  tract.medianIncome = medianIncome;
  return { tract, health };
}

/**
 * Overall median household income for the tract the point already resolved
 * to, from the national `tract-income` collection.
 *
 * Deliberately a second parquet read rather than a column added to the
 * `tract-wellbeing` pmtiles query above: `tract-wellbeing` only ever carries
 * the race-disaggregated B19013B/D/H/I medians (see AGENTS.md), so the overall
 * figure has no column to read there at all.
 */
async function lookupNationalIncome(lon, lat, geoid, { layerById, signal = null } = {}) {
  const layer = resolveOptionalLayer(layerById, '', 'census-tract-income', NATIONAL_INCOME_FALLBACK);
  if (!layer || !/^https?:/i.test(layer.url)) {
    return null;
  }

  let rows = [];
  try {
    const res = await queryParquetBBox(
      layer.url,
      layer.entry?.bytes,
      degBox(lon, lat, INCOME_POINT_SEARCH_M),
      ['geoid', 'median_hh_income', 'bbox'],
      { signal }
    );
    rows = res.rows || [];
  }
  catch {
    return null;
  }

  // The window can still clip a neighbouring tract's bbox corner, so select by
  // the GEOID the ACS containment test already resolved rather than assuming
  // the only (or first) row back is the right one.
  const match = rows.find(r => String(pickField(r, ['geoid']) || '') === geoid);
  if (!match) {
    return null;
  }
  const raw = pickField(match, ['median_hh_income']);
  if (raw === null) {
    // NULL means the tract's income estimate was suppressed (too few sampled
    // households), not that it is zero -- callers must not render "$0".
    return null;
  }
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

async function lookupNationalHealth(lon, lat, geoid, { layerById, signal = null } = {}) {
  // The registered CDC file is tabular (83,522 rows, no geometry, no covering
  // column), so it cannot be range-read by location at all. Its published
  // sibling `places_tract_points.parquet` carries the same rows WITH geometry
  // and a bbox covering column, and holds exactly the two measures this row
  // shows.
  //
  // Those geometries are POINTS -- one representative point per tract, with a
  // zero-extent bbox -- NOT tract polygons. So the window below cannot be a
  // tight one around the address: a tract's representative point can sit
  // kilometres away from an address inside it. The window only has to be wide
  // enough to contain that point; the exact tract is then chosen by the GEOID
  // that the ACS containment test already resolved, so widening it cannot pick
  // the wrong tract, it only reads another row group or two.
  const layer = resolveOptionalLayer(layerById, '', 'cdc-places-national', NATIONAL_CDC_FALLBACK);
  if (!layer || !/^https?:/i.test(layer.url)) {
    return null;
  }
  const url = layer.url.replace(/places_tract\.parquet$/i, 'places_tract_points.parquet');

  let rows = [];
  try {
    const res = await queryParquetBBox(
      url,
      undefined,
      degBox(lon, lat, CDC_POINT_SEARCH_M),
      ['geoid', 'diabetes_crudeprev', 'access2_crudeprev', 'mhlth_crudeprev', 'bbox'],
      { signal }
    );
    rows = res.rows || [];
  }
  catch {
    return null;
  }

  // A point's bbox window overlaps a handful of neighbouring tracts, so pick the
  // one whose GEOID the ACS containment test already resolved rather than
  // guessing from the bounding boxes.
  const match = rows.find(r => String(pickField(r, ['geoid']) || '') === geoid);
  if (!match) {
    return null;
  }
  const num = name => {
    const v = Number(pickField(match, [name]));
    return Number.isFinite(v) ? v : null;
  };
  const diabetesPct = num('diabetes_crudeprev');
  const uninsuredPct = num('access2_crudeprev');
  if (diabetesPct === null && uninsuredPct === null) {
    return null;
  }
  return {
    diabetesPct,
    uninsuredPct,
    poorMentalHealthPct: num('mhlth_crudeprev'),
    geoid,
    source: 'cdc-places-national'
  };
}

/**
 * Everything the briefing adds for a point outside the city limits, in one
 * parallel batch.
 */
export async function lookupCountyBriefing(lon, lat, { layerById, signal = null } = {}) {
  const [civic, flood, national] = await Promise.all([
    lookupCountyCivic(lon, lat, { layerById, signal }).catch(() => null),
    lookupCountyFlood(lon, lat, { layerById, signal }).catch(() => ({ floodZone: null, floodNearby: null })),
    lookupNationalTract(lon, lat, { layerById, signal }).catch(() => ({ tract: null, health: null }))
  ]);
  return {
    countyCivic: civic,
    countyFlood: flood,
    nationalTract: national?.tract || null,
    nationalHealth: national?.health || null
  };
}
