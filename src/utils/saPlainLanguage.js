// Plain-language translation dictionary for City of St. Louis civic data.
// Pure functions with zero DOM dependencies; shared by the Civic Snapshot briefing,
// feature inspector, map legends, dataset rows, and 3D neighborhood tooltips.

export const RISK_COLORS = {
  0: '#cfe1dd', // minimal
  1: '#e6c27a', // moderate
  2: '#cf7440', // high
  3: '#a84220', // very high
  unknown: '#ede7dc'
};

// The one meter word that means "the fetch for this reading failed" -- shared
// by leadPlain/vacancyPlain/marketPlain below and by buildRiskMeterRows
// (saReportMeta.js), which swaps it for the pending reading while the
// briefing's stage-2 queries are still in flight. While loading, a meter must
// never claim a failure that has not happened yet.
export const METER_UNAVAILABLE_WORD = "Couldn't load this just now";

/**
 * The in-flight reading for a meter whose stage-2 query has not settled yet.
 * Distinct from METER_UNAVAILABLE_WORD on purpose: "Couldn't load" used to
 * cover both states, which read as a failure from the first paint of the card.
 */
export function meterPendingInfo() {
  return {
    level: null,
    word: 'Checking…',
    short: '',
    pending: true,
    meaning: 'Still reading the data for this spot — it usually settles within a few seconds.',
    color: RISK_COLORS.unknown
  };
}

const ACRONYMS = new Set([
  'SLMPD', 'SLFD', 'SLPS', 'SLDC', 'LRA', 'CSB', 'NSO', 'SLATE', 'BPS', 'PDA',
  'ITSA', 'MSD', 'SLACO', 'TGE', 'UMSL', 'SLU', 'WUSTL', 'STL', 'MO', 'US',
  'USA', 'FEMA', 'NFHL', 'HUD', 'EPA', 'ADA', 'HOLC', 'MVA', 'TIF', 'CID',
  'SBD', 'TDD', 'NID', 'CDBG', 'ACS', 'CDC', 'LODES', 'NIBRS', 'UCR', 'GERS',
  'HVAC', 'EMS', 'DWI', 'ID', 'CBD', 'PUD', 'HOA', 'NA', 'NE', 'NW', 'SE',
  'SW', 'N', 'S', 'E', 'W', 'II', 'III', 'IV', 'LLC', 'LP', 'INC', 'ROW',
  'DNR', 'MODOT', 'IDOT', 'IH', 'SH', 'USPS', 'DMV', 'ZIP', 'GIS', 'LED',
  'PDF', 'CDP', 'KIPP', 'YMCA',
  // County agency and Metro bus-stop abbreviations. Without these, "KIRKWOOD PD"
  // title-cases to "Kirkwood Pd" and the bound suffix on a transit stop name
  // ("12TH STREET @ ALLEN NB") becomes "Nb".
  'PD', 'FD', 'PSAP', 'ESN', 'NB', 'SB', 'EB', 'WB'
]);

const LOWERCASE_WORDS = new Set([
  'a', 'an', 'and', 'as', 'at', 'by', 'for', 'from', 'in', 'into', 'nor', 'of',
  'on', 'or', 'per', 'the', 'to', 'via', 'with'
]);

const ID_FIELD_RE = /(?:^|_|\s)(?:id|no|num|number|code|zip|zipcode|geoid|objectid|fid|gid|caseid|caseno|handle|parcel|parcelid|tract|block|cityblock)$/i;

export function isIdField(key) {
  if (!key) return false;
  const k = String(key).trim();
  if (ID_FIELD_RE.test(k)) return true;
  return /^(?:case\s*id|case\s*no|case\s*number|object\s*id|parcel\s*id|city\s*block|handle|version\s*id|fld\s*ar\s*id|source\s*cit|zip\s*code|geoid|tract\s*id|nhd\s*num(?:txt)?)$/i.test(k);
}

// ---------------------------------------------------- Distance (imperial display)

// All radii in this codebase are stored in metres -- that stays true, this
// only changes what a reader is SHOWN. Before this formatter existed, every
// distance-bearing string wrote its own unit by hand: the briefing has shipped
// "400 m", "1 km", "179 m away" and "0.22 mi" all in the same report, because
// whichever function wrote the string picked whatever unit the source radius
// constant happened to be in. One briefing should read in one system. Feet
// under ~1000 ft (where metres and small foot counts both feel equally
// "exact" but feet is what a resident actually says out loud), miles above
// it; metric stays out of every user-facing string and is reserved for
// methodology notes / Sources that explicitly cite a source radius in metres.
const METRES_PER_FOOT = 0.3048;
const METRES_PER_MILE = 1609.344;

// Eighth-mile fractions, ASCII ("1/4 mi" not "¼ mi") because this string
// reaches three different renderers -- live Vue text, a Canvas2D-rasterized
// report image, and jsPDF's WinAnsi text encoder (which `pdfSafeText`
// already has to transliterate "¼" back down to "1/4" for) -- and the
// codebase's own report copy ("1/4-Mile Context Map") already uses this
// spelling. Several of this app's own radius constants (WALK_RADIUS_M = 402 m)
// are deliberately chosen to land on one of these, so snapping to the nearest
// is recovering the round number the constant was built from, not inventing
// false precision.
const MILE_FRACTIONS = [
  [0.125, '1/8'], [0.25, '1/4'], [0.375, '3/8'], [0.5, '1/2'],
  [0.625, '5/8'], [0.75, '3/4'], [0.875, '7/8']
];

function fractionMiles(miles) {
  for (const [frac, label] of MILE_FRACTIONS) {
    if (Math.abs(miles - frac) < 0.02) {
      return `${label} mi`;
    }
  }
  return null;
}

export function formatDistance(metres, { approx = true } = {}) {
  if (metres === null || metres === undefined || metres === '') {
    return '';
  }
  const m = Number(metres);
  if (!Number.isFinite(m) || m < 0) {
    return '';
  }
  if (m === 0) {
    return '0 ft';
  }
  const prefix = approx ? '~' : '';
  const feet = m / METRES_PER_FOOT;
  if (feet < 1000) {
    // Round to the nearest 25 ft -- a radius like "492 ft" reads as a false-
    // precision GPS reading, not the round buffer it actually is.
    const roundedFeet = Math.max(25, Math.round(feet / 25) * 25);
    return `${prefix}${roundedFeet.toLocaleString('en-US')} ft`;
  }
  const miles = m / METRES_PER_MILE;
  if (miles < 1) {
    const fraction = fractionMiles(miles);
    if (fraction) {
      return `${prefix}${fraction}`;
    }
  }
  const roundedMiles = miles < 10 ? Math.round(miles * 10) / 10 : Math.round(miles);
  return `${prefix}${roundedMiles.toLocaleString('en-US')} mi`;
}

// ------------------------------------------- Approximate (interpolated) address

/**
 * The muted qualifier for a block-interpolated address hit (saGazetteer.js's
 * `buildRangeHit`: the typed house number falls inside a scanned street
 * segment, not an exact parcel match). Shared by the live header, the PDF
 * and the PPTX so a reader never sees an interpolated point presented with
 * the same confidence as an exact match -- same pattern as the data-
 * unavailable / evaluated-none-found split elsewhere in this file: this is
 * a designed, honest qualifier, not a raw "approximate: true" debug flag.
 */
export function approximateLocationNote(location) {
  if (!location?.approximate) {
    return '';
  }
  const low = Number(location.rangeLow);
  const high = Number(location.rangeHigh);
  if (Number.isFinite(low) && Number.isFinite(high)) {
    return `Approximate — within the ${low}-${high} block`;
  }
  return 'Approximate location';
}

export function formatFieldValue(key, value) {
  if (value === null || value === undefined || value === '') return '';
  if (isIdField(key)) {
    return String(value).trim();
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    return value.toLocaleString('en-US');
  }
  return String(value).trim();
}

function titleToken(token, index) {
  if (!token) return '';
  // Preserve pure numbers, ordinals (1st, 2nd, 3rd, 4th), and hyphenated codes like C-2 or R-6
  if (/^\d+(?:st|nd|rd|th)?$/i.test(token)) {
    return token.toLowerCase();
  }
  if (/^[A-Z]{1,4}-\d[\w.]*$/.test(token)) {
    return token;
  }
  const cleanUpper = token.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '').toUpperCase();
  if (cleanUpper === 'MODOT') {
    return 'MoDOT';
  }
  if (cleanUpper === 'TOLEMI') {
    return 'Tolemi';
  }
  if (ACRONYMS.has(cleanUpper)) {
    return token.toUpperCase();
  }
  const lower = token.toLowerCase();
  if (index > 0 && LOWERCASE_WORDS.has(lower)) {
    return lower;
  }
  // Handle Mc/O'/St. contractions and hyphen/slash compounds
  if (token.includes('-')) {
    return token.split('-').map((part, i) => titleToken(part, i === 0 ? index : 1)).join('-');
  }
  if (token.includes('/')) {
    return token.split('/').map(part => titleToken(part, 0)).join('/');
  }
  return lower.replace(/^([^a-z0-9]*)([a-z])/, (_, lead, ch) => lead + ch.toUpperCase());
}

/**
 * Normalizes ALL-CAPS or messy source strings into readable casing while keeping
 * St. Louis acronyms (SLMPD, LRA, CSB, MVA, TIF, CID, HOLC, FEMA, etc.) intact and never
 * adding thousands separators to IDs.
 */
export function humanCase(str) {
  if (str === null || str === undefined) return '';
  const raw = String(str).trim().replace(/\s+/g, ' ');
  if (!raw) return '';
  // Pure numeric or ID-like tokens should pass through untouched
  if (/^[\d-]+$/.test(raw)) return raw;
  const words = raw.split(' ');
  return words.map((w, i) => titleToken(w, i)).join(' ');
}

/**
 * Cleans a City of St. Louis school record into a readable label, keeping the
 * school system (Public / Charter / Private) as a separate detail string.
 */
export function schoolPlain(name, system = '') {
  const clean = humanCase(String(name || '').trim());
  if (!clean) return '';
  const sys = String(system || '').trim();
  return sys ? `${clean} (${humanCase(sys)})` : clean;
}

// ------------------------------------------------------------------ Floodplain

/**
 * Plain-English FEMA flood-hazard reading.
 *
 * The City of St. Louis publishes its own `floodplain` layer rather than appearing in
 * FEMA's NFHL delivery (there is no 29510C panel set — the city is a county-equivalent).
 * That layer keeps FEMA's field names but puts the hazard label in FLD_ZONE itself
 * ("0.2 PCT ANNUAL CHANCE FLOOD HAZARD", "AE", "X PROTECTED BY LEVEE") and the
 * 100/500-year label in FLOOD_TYPE, so both strings are tested here.
 */
export function floodPlain(zone, subtype = '', sfha = '') {
  const z = String(zone || '').trim().toUpperCase();
  const sub = String(subtype || '').trim().toUpperCase();
  const both = `${z} ${sub}`.trim();
  const sfhaFlag = String(sfha || '').trim().toUpperCase();
  // Short code for the UI chip: a bare letter zone stays "FEMA Zone AE", a long
  // descriptive FLD_ZONE string is too wide for a chip, so it is shortened.
  const code = !z
    ? 'Not mapped'
    : (z.length <= 5 ? `FEMA Zone ${z}` : humanCase(z.replace(/\s*ANNUAL CHANCE FLOOD HAZARD/i, '')));

  if (!z || z === 'D' || z === 'AREA NOT INCLUDED') {
    return {
      level: null,
      word: 'Not mapped',
      short: 'Not mapped',
      code,
      meaning: 'This spot is outside the city’s mapped floodplain layer.',
      insurance: 'Check Metropolitan Sewer District drainage records before building.',
      color: RISK_COLORS.unknown
    };
  }

  if (/FLOODWAY/.test(both)) {
    return {
      level: 3,
      word: 'Very high',
      short: 'Floodway',
      code,
      meaning: 'In the regulatory floodway of the Mississippi or a city creek, where floodwater runs fastest. New building is heavily restricted.',
      insurance: 'Flood insurance is required for federally backed loans.',
      color: RISK_COLORS[3]
    };
  }

  if (sfhaFlag === 'T' || /^(?:A|AE|AH|AO|AR|A99)$/.test(z) || /\b100\s*YEAR\b/.test(sub)) {
    return {
      level: 2,
      word: 'High',
      short: '100-year floodplain',
      code,
      meaning: 'In the 100-year floodplain: 1% chance each year, about 26% over a 30-year mortgage. Flood insurance is required for federally backed loans.',
      insurance: 'Required for federally backed mortgages.',
      color: RISK_COLORS[2]
    };
  }

  if (/PROTECTED\s*BY\s*LEVEE/.test(both)) {
    return {
      level: 1,
      word: 'Moderate',
      short: 'Behind a levee',
      code,
      meaning: 'Mapped as protected by a levee or floodwall. Risk is reduced, not removed: residual flooding happens if the structure is overtopped or fails.',
      insurance: 'Not federally required; optional coverage strongly recommended.',
      color: RISK_COLORS[1]
    };
  }

  if (/0\.2\s*PCT|500/.test(both) || z === 'B' || z === 'X500' || /SHADED/.test(sub)) {
    return {
      level: 1,
      word: 'Moderate',
      short: '500-year floodplain',
      code,
      meaning: 'In the 500-year floodplain: about a 0.2% chance of flooding each year. Insurance optional, often cheap.',
      insurance: 'Optional, usually lower-cost preferred risk policy.',
      color: RISK_COLORS[1]
    };
  }

  return {
    level: 0,
    word: 'Minimal',
    short: 'Minimal flood risk',
    code,
    meaning: 'Outside the mapped high-risk floodplain. Lowest category, though FEMA notes over 20% of flood claims come from outside high-risk zones.',
    insurance: 'Not federally required, though optional coverage is available.',
    color: RISK_COLORS[0]
  };
}

// --------------------------------------------------- Vacancy & blight (Tolemi / LRA)

/**
 * Plain-English reading of how much vacancy and abandonment surrounds a point,
 * from the city's parcel-level vacancy composite plus the LRA land-bank holdings.
 */
export function vacancyPlain(input) {
  // `input` is null exactly when the caller's own query for this point
  // either hasn't settled yet or (post-settle) failed -- CITY_ONLY_COVERAGES
  // handles "not evaluated here" (outside the city) as a separate muted
  // sentence before this function is ever called, so by the time we get a
  // null here on an in-city point, it means the fetch did not come back,
  // not that nobody looked. "Not checked" previously covered both that case
  // AND a stage-1 "not read yet" state identically, which read as "we
  // didn't bother" rather than "we tried and it didn't load".
  if (!input) {
    return {
      level: null,
      word: METER_UNAVAILABLE_WORD,
      short: '',
      count: null,
      meaning: 'The parcel-level vacancy composite did not finish loading for this spot. Refresh the page to try again.',
      color: RISK_COLORS.unknown
    };
  }

  const o = input;
  const count = Number(o.count) || 0;
  const vacantBuildings = Number(o.vacantBuildings) || 0;
  const condemned = Number(o.condemned) || 0;
  const landBank = Number(o.landBankCount) || 0;
  const radiusM = Number(o.radiusM) || 150;

  const scope = `within ${formatDistance(radiusM)}`;
  if (count === 0) {
    return {
      // "Checked --" makes the distinction from the unavailable case above
      // explicit in the value itself, not only in the "i" panel: the query
      // ran and found nothing, which is different from never having run.
      level: 0,
      word: `Checked — none ${scope}`,
      short: '',
      count: 0,
      meaning: `No parcel ${scope} is flagged on the city’s vacancy composite, and none is owned by the Land Reutilization Authority.`,
      color: RISK_COLORS[0]
    };
  }

  let level = 1;
  let word = 'Some nearby';
  if (count >= 20 || vacantBuildings >= 5 || condemned >= 2) {
    level = 3;
    word = 'Concentrated';
  }
  else if (count >= 8 || vacantBuildings >= 2) {
    level = 2;
    word = 'Elevated';
  }

  const parts = [`${count} flagged ${count === 1 ? 'parcel' : 'parcels'} ${scope}`];
  if (vacantBuildings > 0) {
    parts.push(`${vacantBuildings} vacant ${vacantBuildings === 1 ? 'building' : 'buildings'}`);
  }
  if (condemned > 0) {
    parts.push(`${condemned} under condemnation`);
  }
  if (landBank > 0) {
    parts.push(`${landBank} in the LRA land bank`);
  }

  return {
    level,
    word,
    short: `${count} flagged ${count === 1 ? 'parcel' : 'parcels'} ${scope}`,
    count,
    meaning: `${parts.join(', ')}. Vacancy flags come from the city’s Tolemi-built composite of ownership, condemnation and building-status records.`,
    color: RISK_COLORS[level]
  };
}

// ------------------------------------------------- HOLC redlining grade (1930s)

const HOLC_GRADE_MEANINGS = {
  A: {
    level: 0,
    word: 'Graded A',
    name: 'Best',
    meaning: 'Graded A ("Best") on the 1930s HOLC residential security map — the areas federal appraisers steered mortgage capital toward.'
  },
  B: {
    level: 1,
    word: 'Graded B',
    name: 'Still Desirable',
    meaning: 'Graded B ("Still Desirable") on the 1930s HOLC residential security map — lending was available but on less favorable terms than A areas.'
  },
  C: {
    level: 2,
    word: 'Graded C',
    name: 'Definitely Declining',
    meaning: 'Graded C ("Definitely Declining") on the 1930s HOLC residential security map — appraisers marked these areas down, tightening mortgage credit.'
  },
  D: {
    level: 3,
    word: 'Graded D',
    name: 'Hazardous',
    meaning: 'Graded D ("Hazardous") on the 1930s HOLC residential security map — redlined, and systematically denied mortgage capital. The D footprint remains one of the strongest predictors of present-day vacancy and disinvestment in St. Louis.'
  }
};

/**
 * Plain-English reading of a 1930s HOLC "residential security" grade from
 * Mapping Inequality (University of Richmond). Historical context, not a present
 * risk score -- but the single most explanatory layer for St. Louis disinvestment.
 */
export function holcPlain(input) {
  const o = typeof input === 'string' ? { grade: input } : (input || {});
  const grade = String(o.grade || '').trim().toUpperCase().slice(0, 1);
  const category = String(o.category || '').trim();
  const label = String(o.label || '').trim();

  const known = HOLC_GRADE_MEANINGS[grade];
  if (known) {
    return {
      level: known.level,
      word: known.word,
      short: `Grade ${grade} — ${known.name}`,
      grade,
      areaLabel: label,
      meaning: known.meaning,
      color: RISK_COLORS[known.level]
    };
  }

  if (category) {
    // The St. Louis sheet carries one ungraded polygon: "Business & Industrial Sections".
    return {
      level: null,
      word: 'Ungraded',
      short: humanCase(category),
      grade: '',
      areaLabel: label,
      meaning: `Inside an area the 1930s HOLC surveyors mapped as "${category}" rather than assigning it a residential security grade.`,
      color: RISK_COLORS.unknown
    };
  }

  return {
    level: null,
    word: 'Not mapped',
    short: 'Outside the 1930s HOLC map',
    grade: '',
    areaLabel: '',
    meaning: 'Outside the area the 1930s HOLC surveyors mapped for St. Louis.',
    color: RISK_COLORS.unknown
  };
}

// --------------------------------------------- Lead service lines (EPA inventory)

// The breakpoints below are empirical, not borrowed. Measured over the whole
// published inventory (112,950 service addresses, health/lead-service-lines,
// synced 2026-12-09) binned into 400 m grid cells -- the same radius the briefing
// reads -- keeping the 781 cells that hold at least 20 addresses:
//
//   p05 4.3% | p10 11.5% | p25 32.5% | p50 60.0% | p75 76.0% | p90 83.8%
//
// Citywide, 57.2% of all service addresses have at least one side recorded as
// Unknown, Lead, or Galvanized Requiring Replacement, and 9.9% have a side
// actually confirmed as lead or galvanized. A scale that called 40% "high" would
// therefore paint roughly three-quarters of St. Louis the same colour and say
// nothing. These cuts are the quartiles of the real distribution, so each level
// describes about a quarter of the city's blocks.
export const LEAD_BREAKS = [25, 50, 75];

const LEAD_LEVEL_WORDS = [
  'Mostly resolved',
  'Mixed',
  'Mostly unverified',
  'Nearly all unverified'
];

/**
 * Plain-English reading of how much of a block's water-service inventory is still
 * unresolved. The honest headline here is uncertainty, not confirmed lead: the city
 * has surveyed only part of its network, so "unknown or lead" is the signal a
 * resident can act on (it is what triggers EPA replacement obligations), while
 * confirmed lead is reported separately rather than folded in.
 */
export function leadPlain(input) {
  // Same three-state split as vacancyPlain: `input` null means the fetch for
  // this point never came back (data-unavailable), never "nobody looked".
  if (!input) {
    return {
      level: null,
      word: METER_UNAVAILABLE_WORD,
      short: '',
      pct: null,
      total: null,
      meaning: 'The lead service line check for this spot did not finish loading. Refresh the page to try again.',
      color: RISK_COLORS.unknown
    };
  }

  const o = input;
  const total = Number(o.total) || 0;
  const radiusM = Number(o.radiusM) || 400;

  // The fetch succeeded and genuinely found no surveyed water-service
  // addresses this close -- a real finding (the inventory only covers City
  // Water Division customers), not a failure.
  if (total <= 0) {
    return {
      level: null,
      word: `Checked — no service points within ${formatDistance(radiusM)}`,
      short: '',
      pct: null,
      total: 0,
      meaning: `The city's lead service line inventory has no surveyed water-service addresses within ${formatDistance(radiusM)} of this spot. The inventory covers City of St. Louis Water Division customers only.`,
      color: RISK_COLORS.unknown
    };
  }

  const flagged = Number(o.flagged) || 0;
  const lead = Number(o.lead) || 0;
  const unknown = Number(o.unknown) || 0;
  const pct = Math.round((flagged / total) * 1000) / 10;

  let level = 0;
  if (pct >= LEAD_BREAKS[2]) level = 3;
  else if (pct >= LEAD_BREAKS[1]) level = 2;
  else if (pct >= LEAD_BREAKS[0]) level = 1;

  const parts = [
    `${flagged} of ${total} surveyed water-service addresses within ${formatDistance(radiusM)} have at least one side recorded as unknown, lead, or galvanized requiring replacement (${pct}%)`
  ];
  if (lead > 0) {
    parts.push(`${lead} ${lead === 1 ? 'is' : 'are'} confirmed lead on at least one side`);
  }
  if (unknown > 0) {
    parts.push(`${unknown} ${unknown === 1 ? 'is' : 'are'} simply unsurveyed`);
  }

  return {
    level,
    word: LEAD_LEVEL_WORDS[level],
    short: `${pct}% unknown or lead within ${formatDistance(radiusM)}`,
    pct,
    total,
    lead,
    // "every 400 m block" names the measurement methodology (see LEAD_BREAKS
    // above) rather than a distance shown to the reader, so it is the one
    // place in this function metric stays -- it is citing how the scale was
    // derived, not reporting how far anything is from the address.
    meaning: `${parts.join('; ')}. Scaled against every 400 m block in the city: under ${LEAD_BREAKS[0]}% is the quietest quarter, ${LEAD_BREAKS[0]}-${LEAD_BREAKS[1]}% the second, ${LEAD_BREAKS[1]}-${LEAD_BREAKS[2]}% the third, and ${LEAD_BREAKS[2]}%+ the most unresolved quarter (citywide 57.2% of addresses are unknown or lead, 9.9% confirmed). Unknown means not yet surveyed, not proven safe.`,
    color: RISK_COLORS[level]
  };
}

// ------------------------------------- Market Value Analysis cluster (2024, MVA)

export const MVA_VINTAGE = 2024;

// Reinvestment Fund's 2024 MVA sorts the city's 314 census block groups into
// nine market clusters, A (strongest) through I (weakest). Published counts:
// A 13, B 56, C 47, D 40, E 12, F 47, G 23, H 40, I 29, plus 7 block groups
// held back as "Insufficient Data".
const MVA_BANDS = {
  A: { level: 0, word: 'Strong market' },
  B: { level: 0, word: 'Strong market' },
  C: { level: 0, word: 'Strong market' },
  D: { level: 1, word: 'Middle market' },
  E: { level: 1, word: 'Middle market' },
  F: { level: 1, word: 'Middle market' },
  G: { level: 2, word: 'Weak market' },
  H: { level: 2, word: 'Weak market' },
  I: { level: 3, word: 'Weak market' }
};

const MVA_BAND_MEANING = {
  0: 'sale prices, sale volumes and owner-occupancy here sit in the strongest third of the city’s block groups — the markets that attract private capital without subsidy.',
  1: 'a middle market: enough sales activity to appraise against, but values thin enough that renovation costs can exceed what a finished house will sell for.',
  2: 'a weak market on the 2024 analysis — low sale volumes, high vacancy and rental share, the conditions where public subsidy is usually needed before private lending follows.',
  3: 'the weakest band on the 2024 analysis — very few arms-length sales, and the clearest case for public intervention rather than market-rate lending.'
};

/**
 * Plain-English reading of a Reinvestment Fund Market Value Analysis cluster.
 * The meter runs "strong market" (low) to "weak market" (full), so a filled bar
 * always means the same thing it means on the other rows: more cause for concern.
 */
export function marketPlain(input) {
  // Exactly `null` (never `undefined`) means the MVA fetch for this point
  // never came back (failed, or still mid-flight) -- every caller passes
  // `null` explicitly for that case. `undefined`/'' is a successful fetch
  // that legitimately found no cluster covering this exact point (a
  // handful of parcels, like parks and rivers, sit outside all 314
  // analyzed block groups even within the city) and falls through to the
  // "not analysed" reading below instead.
  if (input === null) {
    return {
      level: null,
      word: METER_UNAVAILABLE_WORD,
      short: '',
      cluster: '',
      meaning: 'The Market Value Analysis check for this spot did not finish loading. Refresh the page to try again.',
      color: RISK_COLORS.unknown
    };
  }
  const o = typeof input === 'string' ? { cluster: input } : (input || {});
  const raw = String(o.cluster || '').trim();
  // Match the WHOLE value, not its first character: the MVA's own "Insufficient
  // Data" value starts with an I and would otherwise be scored as cluster I --
  // the weakest band - which is the opposite of "we could not classify this".
  const upper = raw.toUpperCase();
  const band = /^[A-I]$/.test(upper) ? MVA_BANDS[upper] : null;
  const letter = band ? upper : '';

  if (!band) {
    if (/insufficient/i.test(raw)) {
      return {
        level: null,
        word: 'Too few sales',
        short: `MVA ${MVA_VINTAGE}`,
        cluster: '',
        meaning: `The ${MVA_VINTAGE} Market Value Analysis held this block group back as "Insufficient Data" — too few arms-length sales to classify the market, which is itself a sign of a very thin market.`,
        color: RISK_COLORS.unknown
      };
    }
    return {
      level: null,
      word: 'Not analysed',
      short: '',
      cluster: '',
      meaning: `The ${MVA_VINTAGE} Market Value Analysis covers the 314 census block groups inside the City of St. Louis only.`,
      color: RISK_COLORS.unknown
    };
  }

  return {
    level: band.level,
    word: band.word,
    short: `Cluster ${letter} · MVA ${MVA_VINTAGE}`,
    cluster: letter,
    meaning: `Market cluster ${letter} on Reinvestment Fund's ${MVA_VINTAGE} Market Value Analysis (A strongest to I weakest) — ${MVA_BAND_MEANING[band.level]} The MVA is measured per census block group, so it describes the surrounding market, not this one address.`,
    color: RISK_COLORS[band.level]
  };
}

// ------------------------------------------------- St. Louis zoning districts

// District letter -> name, straight from the City of St. Louis zoning renderer
// (catalog/urban-development-and-planning/zoning: the LAYER column description and
// the default style legend). The ordinance's own chapter order is A through L.
const STL_ZONING_DISTRICTS = {
  A: {
    name: 'Single-family dwelling',
    family: 'Residential',
    official: 'Single-Family Dwelling District',
    meaning: 'Detached single-family houses — the city’s most common district.'
  },
  B: {
    name: 'Two-family dwelling',
    family: 'Residential',
    official: 'Two-Family Dwelling District',
    meaning: 'Houses plus the two-family flats that define much of St. Louis.'
  },
  C: {
    name: 'Multiple-family dwelling',
    family: 'Residential',
    official: 'Multiple-Family Dwelling District',
    meaning: 'Flats and apartment buildings. C, D and E share the city’s published name and differ by permitted density, C being the least dense.'
  },
  D: {
    name: 'Multiple-family dwelling',
    family: 'Residential',
    official: 'Multiple-Family Dwelling District',
    meaning: 'Mid-density apartment buildings. C, D and E share the city’s published name and differ by permitted density.'
  },
  E: {
    name: 'Multiple-family dwelling',
    family: 'Residential',
    official: 'Multiple-Family Dwelling District',
    meaning: 'The densest of the city’s three multiple-family districts — larger apartment buildings.'
  },
  F: {
    name: 'Neighborhood commercial',
    family: 'Commercial',
    official: 'Neighborhood Commercial District',
    meaning: 'Corner storefronts and small services for the surrounding blocks.'
  },
  G: {
    name: 'Local commercial & office',
    family: 'Commercial',
    official: 'Local Commercial and Office District',
    meaning: 'Shops, offices and services along neighborhood business streets.'
  },
  H: {
    name: 'Area commercial',
    family: 'Commercial',
    official: 'Area Commercial District',
    meaning: 'Larger commercial uses serving a whole part of the city, including auto-oriented retail.'
  },
  I: {
    name: 'Central business',
    family: 'Downtown',
    official: 'Central Business District',
    meaning: 'Downtown: offices, hotels, apartments and shops at the city’s highest intensity.'
  },
  J: {
    name: 'Industrial',
    family: 'Industrial',
    official: 'Industrial District',
    meaning: 'Manufacturing, warehousing and distribution.'
  },
  K: {
    name: 'Unrestricted',
    family: 'Industrial',
    official: 'Unrestricted District',
    meaning: 'Heavy industry and uses not permitted in any other district.'
  },
  L: {
    name: 'Jefferson Memorial',
    family: 'Special',
    official: 'Jefferson Memorial District',
    meaning: 'The Gateway Arch grounds — Jefferson National Expansion Memorial land.'
  }
};

export const ZONING_DISTRICT_LETTERS = Object.keys(STL_ZONING_DISTRICTS);

function describeBaseZoning(rawCode, fallbackDescription = '', municipality = '') {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) {
    return {
      code: '',
      name: 'Unzoned',
      family: 'Special',
      official: '',
      meaning: fallbackDescription || 'No zoning district is recorded at this exact point — usually a street right-of-way or an unmapped sliver.',
      modifier: ''
    };
  }

  // Outside the city, the only zoning mirrored is St. Louis County's unincorporated-area
  // layer; municipal codes for the county's 126 municipalities are not published here.
  if (municipality) {
    const cleanCity = humanCase(municipality);
    return {
      code,
      name: fallbackDescription ? humanCase(fallbackDescription) : code,
      family: cleanCity,
      official: fallbackDescription ? String(fallbackDescription) : '',
      meaning: fallbackDescription
        ? `${cleanCity} zoning (${fallbackDescription}).`
        : `${cleanCity} zoning district ${code}.`,
      modifier: ''
    };
  }

  const single = STL_ZONING_DISTRICTS[code];
  if (single) {
    return {
      code,
      name: single.name,
      family: single.family,
      official: single.official,
      meaning: single.meaning,
      modifier: ''
    };
  }

  // 'EH' appears on 45 parcel records and is not in the city's published zoning legend.
  if (code === 'EH') {
    return {
      code,
      name: 'Unknown (EH)',
      family: 'Special',
      official: '',
      meaning: '"EH" is recorded on a handful of parcels but does not appear in the city’s published zoning legend. It may be a split E / H designation; treat it as unverified.',
      modifier: ''
    };
  }

  // Parcel records concatenate letters for split-zoned parcels (AB, JK, ABF, ...).
  if (/^[A-L]{2,4}$/.test(code)) {
    const letters = code.split('');
    return {
      code,
      name: `Split zoning (${letters.join(' + ')})`,
      family: 'Split',
      official: '',
      meaning: `This parcel record carries more than one district letter: ${letters
        .map(l => `${l} (${STL_ZONING_DISTRICTS[l].name.toLowerCase()})`)
        .join(', ')}. Split-zoned parcels straddle a district boundary.`,
      modifier: ''
    };
  }

  // Values that appear in the published layer with no entry in the city's legend.
  return {
    code,
    name: `Not classified (${code})`,
    family: 'Special',
    official: '',
    meaning: fallbackDescription
      || `"${code}" appears in the city’s zoning layer but has no entry in its published district legend.`,
    modifier: ''
  };
}

// Overlay-style designations St. Louis records on top of a base zoning district.
// These come from separate catalog layers (historic districts, TIF, CID, SBD,
// opportunity zones), not from the zoning layer itself.
function describeOverlay(token) {
  const code = String(token || '').trim().toUpperCase();
  if (!code) return null;
  if (/^(?:HD|NATLHISTDIST|LOCALHISTDIST)$/.test(code)) {
    return { code, name: 'Historic district', meaning: 'Exterior changes need Cultural Resources Office review.', suppressChip: false };
  }
  if (/^(?:HL|LANDMARK)$/.test(code)) {
    return { code, name: 'Historic landmark', meaning: 'City landmark with exterior preservation rules.', suppressChip: false };
  }
  if (code === 'TIF') {
    return { code, name: 'TIF district', meaning: 'Tax Increment Financing district: part of the property tax growth is redirected to project costs.', suppressChip: false };
  }
  if (code === 'CID') {
    return { code, name: 'Community Improvement District', meaning: 'Property owners pay an extra assessment for added services or improvements.', suppressChip: false };
  }
  if (code === 'SBD') {
    return { code, name: 'Special Business District', meaning: 'Special Business District with its own levy for street-level improvements.', suppressChip: false };
  }
  if (code === 'TDD') {
    return { code, name: 'Transportation Development District', meaning: 'District funding local transportation work from its own levy.', suppressChip: false };
  }
  if (code === 'OZ') {
    return { code, name: 'Opportunity Zone', meaning: 'Federal Opportunity Zone census tract with capital-gains tax incentives for investors.', suppressChip: false };
  }
  if (code === 'PA') {
    return { code, name: 'Port Authority district', meaning: 'Inside the St. Louis Port Authority development district.', suppressChip: true };
  }
  return null;
}

export function zoningPlain(zoningString, { baseDescription = '', specDistrict = '', municipality = '' } = {}) {
  const raw = String(zoningString || '').trim();
  const extraTokens = String(specDistrict || '')
    .trim()
    .split(/[\s,;/]+/)
    .filter(Boolean);
  const tokens = raw
    .split(/[\s,;/]+/)
    .filter(Boolean);

  if (tokens.length === 0 && extraTokens.length === 0) {
    const base = describeBaseZoning('', baseDescription, municipality);
    return {
      raw: '',
      base,
      overlays: [],
      visibleOverlays: [],
      hiddenOverlays: [],
      summary: `${base.name} — ${base.meaning}`
    };
  }

  // County / suburban municipal codes are not parsed through the city's A-L district table.
  if (municipality) {
    const base = describeBaseZoning(raw, baseDescription, municipality);
    return {
      raw: raw || base.code,
      base,
      overlays: [],
      visibleOverlays: [],
      hiddenOverlays: [],
      summary: `${base.code ? `${base.code} · ` : ''}${base.name}`
    };
  }

  // First non-overlay token is the base district (usually tokens[0])
  let baseCode = '';
  const overlaySeen = new Set();
  const overlays = [];

  for (const tok of tokens) {
    const up = tok.toUpperCase();
    const ov = describeOverlay(up);
    if (!baseCode && !ov) {
      baseCode = up;
    } else if (ov) {
      if (!overlaySeen.has(ov.code)) {
        overlaySeen.add(ov.code);
        overlays.push(ov);
      }
    } else if (!baseCode) {
      baseCode = up;
    }
  }

  for (const tok of extraTokens) {
    const up = tok.toUpperCase();
    if (up === baseCode) continue;
    const ov = describeOverlay(up);
    if (ov && !overlaySeen.has(ov.code)) {
      overlaySeen.add(ov.code);
      overlays.push(ov);
    }
  }

  const base = describeBaseZoning(baseCode, baseDescription);
  const visibleOverlays = overlays.filter(o => !o.suppressChip);
  const hiddenOverlays = overlays.filter(o => o.suppressChip);

  return {
    raw: raw || base.code,
    base,
    overlays,
    visibleOverlays,
    hiddenOverlays,
    summary: `${base.code ? `${base.code} · ` : ''}${base.name}`
  };
}

// --------------------------------------------------------------- Call Types

// Citizens' Service Bureau problem codes already read as English sentences
// ("Derelict, vandalized, inoperable, or abandoned vehicle"), which is too long for a
// chart label -- so this table shortens the common ones instead of expanding them.
// Permit and crime categories are folded in for the same charts.
const CALL_TYPE_MAP = {
  'inspect city tree': 'City tree inspection',
  'limb from a city tree has fallen': 'Fallen tree limb',
  'derelict, vandalized, inoperable, or abandoned vehicle': 'Abandoned vehicle',
  'vehicle (operable) illegally parked in right of way': 'Illegal parking',
  'container is damaged.': 'Damaged trash container',
  'container is damaged': 'Damaged trash container',
  'container is overflowing': 'Overflowing container',
  'container is blocking gate or driveway': 'Container blocking access',
  'debris dumped in the street or alley': 'Illegal dumping',
  'debris around a vacant building': 'Debris at vacant building',
  'debris on a vacant lot': 'Debris on vacant lot',
  'debris on an occupied property': 'Debris on property',
  'trash container not emptied on scheduled day': 'Missed trash pickup',
  'weekly bulk collection missed': 'Missed bulk pickup',
  'inspect occupied property for high grass/weeds': 'High grass & weeds',
  'high weeds/grass around vacant building': 'Weeds at vacant building',
  'pothole in a residential street': 'Pothole (residential)',
  'pothole in a major/arterial street': 'Pothole (arterial)',
  'street, alley or sidewalk cave-in or depression': 'Street or sidewalk cave-in',
  'inspect sidewalks, ramps, and/or curbs': 'Sidewalk inspection',
  'inspect for violation of zoning code (including open storage)': 'Zoning violation',
  'inspect for exterior building damage and code violations': 'Building code inspection',
  'vacant building needs to be boarded up': 'Vacant building boarding',
  'single light(s) out on the block': 'Streetlight out',
  'whole block of lights out': 'Block of streetlights out',
  'street light damaged': 'Damaged streetlight',
  'traffic sign needs repair': 'Traffic sign repair',
  'report stray dog(s) roaming at large': 'Stray dog',
  'graffiti on private property': 'Graffiti (private)',
  'graffiti on public property': 'Graffiti (public)',
  'public nuisance': 'Public nuisance',
  'homeless call': 'Homelessness call',
  // Building Division permit application types
  'occupancy permit': 'Occupancy',
  'electrical permit': 'Electrical',
  'mechanical permit': 'Mechanical',
  'plumbing permit': 'Plumbing',
  'building permit': 'Building',
  'demolition permit': 'Demolition',
  'sign permit': 'Sign',
  'street permit': 'Street work',
  // SLMPD NIBRS categories
  'destruction/damage/vandalism of property': 'Vandalism',
  'motor vehicle theft': 'Vehicle theft',
  'theft from motor vehicle': 'Theft from vehicle',
  'theft from motor vehicle parts/accessories': 'Vehicle parts theft',
  'theft from building': 'Theft from building',
  'burglary/breaking and entering': 'Burglary',
  'weapons law violations': 'Weapons violation',
  'drug/narcotic violations': 'Drug violation',
  'aggravated assault': 'Aggravated assault',
  'simple assault': 'Simple assault',
  'all other larceny': 'Other larceny',
  'all other offenses': 'Other offenses',
  'robbery': 'Robbery',
  'arson': 'Arson',
  'murder and nonnegligent manslaughter': 'Homicide'
};

export function callTypePlain(raw) {
  if (!raw) return '';
  const cleaned = String(raw).trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const key = cleaned.toLowerCase();
  if (CALL_TYPE_MAP[key]) {
    return CALL_TYPE_MAP[key];
  }
  // Strip a trailing "Permit" / "Application" so permit types collapse onto the table above.
  const permitShort = key.replace(/\s+(?:general\s+)?permit$/, '').replace(/\s+application$/, '');
  if (permitShort !== key && CALL_TYPE_MAP[`${permitShort} permit`]) {
    return CALL_TYPE_MAP[`${permitShort} permit`];
  }
  // Long CSB sentences that are not in the table get trimmed to their first clause.
  // Their own casing is already readable English, so it is left alone rather than
  // run through humanCase (which would title-case a whole sentence).
  if (cleaned.length > 48) {
    const firstClause = cleaned.split(/[,(]/)[0].trim();
    if (firstClause && firstClause.length <= 48) {
      return firstClause;
    }
    return `${cleaned.slice(0, 47).trimEnd()}…`;
  }
  if (/[a-z]/.test(cleaned) && /^[A-Z]/.test(cleaned)) {
    // Already sentence case (how CSB publishes its plain-English names).
    return cleaned;
  }
  return humanCase(cleaned);
}

// --------------------------------------------------------------- Takeaway

function zoningPhrase(z) {
  if (!z) return '';
    const parsed = typeof z === 'string'
    ? zoningPlain(z)
    : zoningPlain(z.zoning || z.base || '', {
        baseDescription: z.baseDescription || '',
        specDistrict: z.specDistrict || '',
        municipality: z.municipality || ''
      });
  const code = parsed.base.code;
  if (!code) return '';
  if (code === 'I') return 'dense downtown mixed use';
  if (code === 'L') return 'the Gateway Arch grounds';
  if (parsed.base.family === 'Split') return 'more than one zoning district';
  return parsed.base.name.toLowerCase();
}

/**
 * Deterministic 1-2 sentence plain-English neighborhood summary from briefing + 3D model stats.
 */
/**
 * Summary sentence for an address outside the City of St. Louis.
 *
 * Without this, a county briefing opened with an empty takeaway slot: every
 * clause the city version builds (neighbourhood, HOLC grade, vacancy, city
 * zoning) comes from a city-only layer, so they all dropped out and left a band
 * of white space above the card. The county has its own facts -- municipality,
 * council district, who answers a 911 call, the FEMA county flood reading -- so
 * the honest fix is to say them rather than to collapse the slot.
 */
function buildCountyTakeaway(briefing) {
  const civic = briefing.countyCivic || {};
  const muni = briefing.municipality ? humanCase(briefing.municipality) : '';
  const sentences = [];

  const where = [];
  if (muni) {
    where.push(`In ${muni}, St. Louis County`);
  }
  else {
    where.push('In unincorporated St. Louis County');
  }
  if (civic.councilDistrict?.name) {
    where.push(`county council ${civic.councilDistrict.name.toLowerCase()}`);
  }
  sentences.push(`${where.join(', ')}.`);

  const services = [];
  if (civic.policeDepartment?.name) {
    services.push(civic.policeDepartment.name);
  }
  if (civic.fireDistrict?.name) {
    services.push(`${humanCase(civic.fireDistrict.name)} fire district`);
  }
  if (services.length > 0) {
    sentences.push(`Served by ${services.join(' and ')}.`);
  }

  const flood = briefing.floodZone
    ? floodPlain(briefing.floodZone.zone, briefing.floodZone.subtype, briefing.floodZone.highRisk ? 'T' : '')
    : null;
  if (flood && flood.level >= 2) {
    sentences.push(`${flood.word} flood risk on the FEMA county map: ${flood.short.toLowerCase()}.`);
  }
  else if (briefing.floodNearby?.within && !briefing.floodNearby.inside && Number.isFinite(briefing.floodNearby.distM)) {
    sentences.push(`Outside the mapped flood zone, but one begins about ${briefing.floodNearby.distM} m away.`);
  }

  // The city's own meters stop at the city line, and saying so is the point.
  sentences.push(
    'Lead-service, vacancy, redlining and market readings come from City of St. Louis layers and do not reach this address.'
  );
  return sentences.join(' ');
}

/**
 * The facts that only exist once the slow half of the briefing lands: the
 * stage-3 vacancy and 311 counts, and the diorama's floodplain building count.
 *
 * They used to be appended as extra clauses to the takeaway sentence, which
 * paints at stage 1 -- so a sentence the reader had already read silently grew
 * two clauses several seconds later. The page renders these as their own
 * badges instead; the PDF and the PPTX, which are built from a finished
 * briefing, still fold them into the sentence (`includeLate`), because there
 * is no "already read" to disturb in a document.
 */
export function takeawayLateNotes(briefing, nb3dReady = null) {
  if (!briefing || typeof briefing !== 'object') {
    return [];
  }

  const floodInfo = briefing.floodZone
    ? floodPlain(briefing.floodZone.zone, briefing.floodZone.subtype, briefing.floodZone.highRisk ? 'T' : '')
    : null;
  const hasHighFlood = floodInfo && floodInfo.level >= 2;
  const notes = [];

  const vacancyInfo = briefing.vacancy
    ? vacancyPlain({
        count: briefing.vacancy.count,
        vacantBuildings: briefing.vacancy.vacantBuildings,
        condemned: briefing.vacancy.condemned,
        landBankCount: briefing.landBank?.count,
        radiusM: briefing.vacancy.radiusM
      })
    : null;
  if (vacancyInfo && vacancyInfo.level >= 2) {
    const n = vacancyInfo.count;
    const vb = Number(briefing.vacancy?.vacantBuildings) || 0;
    notes.push({
      id: 'vacancy',
      text: `${n} nearby ${n === 1 ? 'parcel is' : 'parcels are'} flagged for vacancy or abandonment${vb > 0 ? ` (${vb} vacant ${vb === 1 ? 'building' : 'buildings'})` : ''}`
    });
  }

  const open311 = Number(briefing.nearby311?.open) || 0;
  const radius311 = Number(briefing.nearby311?.radiusM) || 150;
  if (open311 > 0) {
    notes.push({
      id: 'open311',
      text: `${open311.toLocaleString('en-US')} open 311 ${open311 === 1 ? 'request' : 'requests'} within ${formatDistance(radius311)}`
    });
  }

  const floodHighBuildings = Number(nb3dReady?.floodHighBuildings) || 0;
  if (floodHighBuildings > 0 && !hasHighFlood) {
    const noun = floodHighBuildings === 1 ? '1 building' : `${floodHighBuildings} buildings`;
    notes.push({
      id: 'flood-buildings',
      text: `${noun} on this block ${floodHighBuildings === 1 ? 'sits' : 'sit'} in the 100-year floodplain`
    });
  }

  return notes;
}

export function buildTakeaway(briefing, nb3dReady = null, { includeLate = true } = {}) {
  if (!briefing || typeof briefing !== 'object') return '';

  // Outside the city line nearly every clause below is unanswerable, so the
  // county gets its own summary rather than an empty one.
  if (briefing.coverage && briefing.coverage !== 'city' && briefing.countyCivic) {
    return buildCountyTakeaway(briefing);
  }

  const floodInfo = briefing.floodZone
    ? floodPlain(briefing.floodZone.zone, briefing.floodZone.subtype, briefing.floodZone.highRisk ? 'T' : '')
    : null;
  const holcInfo = briefing.holcGrade ? holcPlain(briefing.holcGrade) : null;

  const neighborhoodName = briefing.neighborhoods?.[0]?.name
    ? humanCase(briefing.neighborhoods[0].name)
    : '';
  const historicName = briefing.historicDistrict?.name ? humanCase(briefing.historicDistrict.name) : '';
  const zPhrase = zoningPhrase(briefing.zoning);

  // Sentence 1: high-priority exceptions (floodway, 100-year floodplain)
  const sentences = [];
  const leadExceptions = [];

  if (floodInfo && floodInfo.level === 3) {
    leadExceptions.push('In the regulatory floodway, where floodwater runs fastest');
  }
  else if (floodInfo && floodInfo.level === 2) {
    leadExceptions.push("Part of the city's 100-year floodplain");
  }

  if (leadExceptions.length > 0) {
    const first = leadExceptions[0];
    const rest = leadExceptions.slice(1);
    const joined = rest.length > 0 ? `${first}, and ${rest.join('; ')}` : first;
    sentences.push(`${joined.charAt(0).toUpperCase()}${joined.slice(1)}.`);
  }

  // Identity sentence (neighborhood / historic district + zoning)
  const place = historicName
    ? `the ${historicName} historic district`
    : (neighborhoodName ? neighborhoodName : '');
  if (place && zPhrase) {
    sentences.push(historicName
      ? `In ${place}, zoned for ${zPhrase}.`
      : `In ${place}, zoned for ${zPhrase}.`);
  } else if (place) {
    sentences.push(`In ${place}.`);
  } else if (zPhrase) {
    sentences.push(`Zoned for ${zPhrase}.`);
  }

  // Risk & context sentence
  const riskClauses = [];
  const hasHighFlood = floodInfo && floodInfo.level >= 2;

  if (!hasHighFlood) {
    if (floodInfo && floodInfo.level === 1) {
      riskClauses.push(`${floodInfo.short.charAt(0).toUpperCase()}${floodInfo.short.slice(1)}`);
    }
    else if (floodInfo && floodInfo.level === 0) {
      riskClauses.push('Minimal mapped flood risk');
    }
  }

  if (holcInfo && holcInfo.grade === 'D') {
    riskClauses.push('inside a 1930s redlined (HOLC grade D) area');
  }
  else if (holcInfo && holcInfo.grade === 'C') {
    riskClauses.push('inside an area HOLC graded C in the 1930s');
  }

  if (includeLate) {
    for (const note of takeawayLateNotes(briefing, nb3dReady)) {
      riskClauses.push(note.text);
    }
  }

  if (riskClauses.length > 0) {
    const joined = riskClauses.join('; ');
    sentences.push(`${joined.charAt(0).toUpperCase()}${joined.slice(1)}.`);
  }

  // Keep to at most 2 concise sentences
  if (sentences.length > 2) {
    return `${sentences[0]} ${sentences[1]}`;
  }
  return sentences.join(' ');
}

export const takeaway = buildTakeaway;

/**
 * The flood reading for a briefing, as the page, the PDF and the PPTX all must
 * render it.
 *
 * The Flood row only exists when a mapped zone is inside, or within 250 m of,
 * the point -- so a missing zone here does NOT mean "unmapped", it means "just
 * outside one", which is a finding worth stating. Rendering it as "Not mapped"
 * next to a floodplain 179 m away is exactly the filler the row was made
 * conditional to avoid.
 *
 * This lives here, beside floodPlain, rather than in the briefing component,
 * because the component is only one of three renderers: when it owned the rule,
 * the page read "Outside the mapped zone - nearest 179 m away" while the
 * exported PDF of the same address still read "Not mapped".
 */
export function floodReadingFor(briefing) {
  const f = briefing?.floodZone;
  if (f) {
    return floodPlain(f.zone, f.subtype, f.highRisk ? 'T' : '');
  }
  const base = floodPlain('');
  const near = briefing?.floodNearby;
  if (near?.within && !near.inside && Number.isFinite(near.distM)) {
    const label = `nearest ${formatDistance(near.distM)} away`;
    return {
      ...base,
      level: 0,
      word: 'Outside the mapped zone',
      short: label,
      code: label,
      meaning: `This spot is not inside a mapped flood zone, but one begins about ${formatDistance(near.distM)} away. FEMA notes that over 20% of flood claims come from outside high-risk zones, and a boundary this close is worth checking against the current FIRM panel.`
    };
  }
  return base;
}

// ---------------------------------------------------------- Tract income

// ACS 5-year `median_hh_income` tops out at exactly this value -- "$250,000 or
// more" rather than a modeled estimate above it -- and a NULL means the tract
// was suppressed (too few sampled households), not that it is zero. A naive
// `Number()` check cannot tell either case apart from a real figure, so every
// caller that renders this column goes through here instead of re-deriving
// the same two special cases.
export const MEDIAN_INCOME_TOP_CODE = 250001;

export function medianIncomePlain(rawValue) {
  const value = Number(rawValue);
  if (!Number.isFinite(value) || value <= 0) {
    return { text: '', value: null, topCoded: false, suppressed: true };
  }
  if (value >= MEDIAN_INCOME_TOP_CODE) {
    return { text: '$250k+', value, topCoded: true, suppressed: false };
  }
  return { text: `$${Math.round(value).toLocaleString('en-US')}`, value, topCoded: false, suppressed: false };
}

// ------------------------------------------------- Place-page and ward links

/**
 * Slug for a City of St. Louis neighbourhood's static place page
 * (`/places/<slug>/`, 88 of them, emitted by scripts/generate-seo.mjs).
 *
 * The slug is NOT computed by the generator -- it is read verbatim out of
 * `scripts/stl_neighborhoods_summary.json`, so this function reproduces that
 * snapshot's convention rather than defining it. The snapshot is 139 KB and has
 * no business in the browser bundle, so `saPlainLanguage.spec.js` asserts this
 * derivation against all 88 of its records instead: if the snapshot ever adopts
 * a different convention, that test fails rather than the site quietly linking
 * to a 404.
 *
 * The apostrophe rule is the one that bites: "O'Fallon" is `ofallon`, not
 * `o-fallon`, so apostrophes are dropped before the separator pass, not
 * replaced by it.
 */
export function placeSlug(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * The City of St. Louis's own page for a ward.
 *
 * The ward number must be zero-padded to two digits: `/government/wards/7/`
 * 404s while `/government/wards/07/` resolves, so an unpadded template breaks
 * on nine of the fourteen wards.
 */
export function wardPageUrl(wardNumber) {
  const n = Number(String(wardNumber ?? '').replace(/[^0-9]/g, ''));
  if (!Number.isFinite(n) || n < 1 || n > 28) {
    return '';
  }
  return `https://www.stlouis-mo.gov/government/wards/${String(n).padStart(2, '0')}/index.cfm`;
}

/**
 * Overture's `basic_category` values are snake_case machine labels
 * ("personal_or_beauty_service"). This is the reader-facing form.
 */
export function placeCategoryPlain(raw) {
  const key = String(raw || '').trim().toLowerCase();
  if (!key) {
    return '';
  }
  const special = {
    bar: 'bars',
    restaurant: 'restaurants',
    cafe: 'cafés',
    personal_or_beauty_service: 'personal care',
    social_or_community_service: 'community services',
    professional_services: 'professional services',
    automotive_service: 'auto services',
    building_or_construction_service: 'construction trades',
    home_service: 'home services',
    historic_site: 'historic sites',
    accommodation: 'places to stay',
    shopping: 'shops',
    health_and_medical: 'health & medical',
    laundry_service: 'laundry services',
    manufacturer: 'manufacturers'
  };
  return special[key] || key.replace(/_/g, ' ');
}
