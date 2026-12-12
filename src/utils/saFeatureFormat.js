// Human-friendly formatting for MapLibre vector feature properties
// shown in the click-to-inspect card (SaFeatureInspector.vue).

const TECHNICAL_FIELDS = new Set([
  'objectid',
  'objectid_1',
  'fid',
  'globalid',
  'shape__area',
  'shape__length',
  'shape_area',
  'shape_length',
  'shape_starea__',
  'shape_stlength__',
  'st_area_shape_',
  'st_length_shape_',
  'bbox',
  'geometry',
  'geom',
  '_stacindex',
  'zonekey',
  'ordinancekey',
  'categorykey',
  'sourceid',
  'geometry_bbox',
  // Admin / GIS metadata demoted under technical disclosure
  'entrydate',
  'modifieddate',
  'caseno',
  'fld_ar_id',
  'ar_revert',
  'bfe_revert',
  'dep_revert',
  'source_cit',
  'v_datum',
  'len_unit',
  'vel_unit',
  'shape',
  'source_layer',
  'ogc_fid',
  'target_fid',
  'join_count',
  'ordinance',
  'boardbill',
  'asr_id',
  'tolemi_id',
  'orig_fid',
  'sum_counte',
  'prclerr',
  'updategeo',
  'tmpcityblock',
  'tmpparcel',
  'censblock00',
  'censblock90',
  'ward90',
  'precinct90',
  'nlc',
  'parity',
  // lead-service-lines stores material/status as numeric ArcGIS domain codes;
  // the mirror also ships *_desc string columns, which are what readers want.
  'utilmaterial',
  'custmaterial',
  'utilstatus',
  'custstatus'
]);

const FIELD_ALIASES = {
  base: 'Base zoning',
  basedescription: 'Zoning description',
  zoning: 'Zoning code',
  zoningdetail: 'Zoning detail',
  specdistrict: 'Special district',
  specdistrictdescription: 'Special district description',
  caseno: 'Case number',
  case_number: 'Case number',
  entrydate: 'Entry date',
  modifieddate: 'Last modified',
  district: 'District',
  distno: 'Police district',
  distnum: 'Police district',
  name: 'Name',
  // Boundaries & civic geography
  layer: 'Layer',
  area_sqmi: 'Area (sq mi)',
  sq_miles: 'Area (sq mi)',
  nhd_name: 'Neighborhood',
  nhd_num: 'Neighborhood number',
  nhd_numtxt: 'Neighborhood number',
  nbrhd: 'Neighborhood number',
  asrnbrhd: "Assessor's neighborhood",
  municipality: 'Municipality',
  muni: 'Municipality code',
  municode: 'Municipality code',
  members: 'Aldermen',
  population: 'Population',
  zcta: 'ZIP code',
  zip: 'ZIP code',
  zip_code: 'ZIP code',
  probzip: 'ZIP code',
  ward: 'Ward',
  ward10: 'Ward (2010)',
  ward20: 'Ward (2020)',
  precinct20: 'Precinct (2020)',
  block_handle: 'City block',
  geocityblockpart: 'City block part',
  // Parcels & property
  siteaddr: 'Address',
  probaddress: 'Address',
  address: 'Address',
  street_add: 'Address',
  addrnum: 'Street number',
  stname: 'Street name',
  ownername: 'Owner',
  ownerocc: 'Owner-occupied',
  parcelid: 'Parcel ID',
  colparcelid: 'Parcel ID',
  handle: 'Parcel handle',
  landarea: 'Lot area (sq ft)',
  sqft: 'Lot area (sq ft)',
  asdtotal: 'Assessed value',
  billtotal: 'Billed value',
  appraisedval: 'Appraised value',
  assessorstotal: "Assessor's total value",
  firstyearbuilt: 'Year built',
  lastyearbuilt: 'Year last built',
  year_built: 'Year built',
  vacantlot: 'Vacant lot',
  tifdist: 'TIF district',
  specbusdist: 'Special business district',
  legaldesc1: 'Legal description',
  legaldescription: 'Legal description',
  // Land use & planning
  slup_lates: 'Strategic land use',
  nocats: 'Land-use category',
  acres: 'Area (acres)',
  dis_type: 'Designation type',
  disname: 'Historic district',
  dis_num: 'District number',
  dis_date: 'Designated',
  project_name: 'Project name',
  tif_id: 'TIF ID',
  incentive_status: 'Incentive status',
  districtty: 'District type',
  district_name: 'District name',
  district_type: 'District type',
  // Vacancy & land bank
  tolemi_def: 'Vacancy classification',
  property_t: 'Property type',
  propertytype: 'Property type',
  lra_owned_: 'LRA owned',
  vacant_bui: 'Vacant building',
  condemnati: 'Condemnation',
  bisa_score: 'Blight score',
  lra_status: 'LRA status',
  sideloteligible: 'Side-lot eligible',
  usage: 'Usage',
  mvacluster: 'Market value cluster',
  // Flood
  fld_zone: 'Flood zone',
  flood_type: 'Flood hazard type',
  zone_subty: 'Flood hazard type',
  floodway: 'Floodway',
  sfha_tf: 'High-risk floodplain',
  static_bfe: 'Base flood elevation (ft)',
  onfloodblock: 'On a flood block',
  // Demographics & equity
  geoid: 'Census GEOID',
  tract: 'Census tract',
  median_hh_income: 'Median household income',
  per_capita_income: 'Per-capita income',
  pct_below_poverty: 'Below poverty (%)',
  pct_vacant_units: 'Vacant housing units (%)',
  median_gross_rent: 'Median gross rent',
  median_home_value: 'Median home value',
  pct_rent_burdened: 'Rent-burdened (%)',
  pct_no_internet: 'No internet access (%)',
  total_population: 'Population',
  grade: 'HOLC grade',
  category: 'HOLC category',
  label: 'HOLC area label',
  diabetes: 'Adult diabetes (%)',
  access2: 'Uninsured adults (%)',
  obesity: 'Adult obesity (%)',
  // 311 / CSB
  plain_english_name_for_problemcode: 'Request type',
  problemcode: 'Request code',
  datetimeinit: 'Opened',
  datetimeclosed: 'Closed',
  datecancelled: 'Cancelled',
  submitto: 'Assigned to',
  publicresolution: 'Resolution',
  // Crime & safety
  offense: 'Offense',
  nibrscategory: 'NIBRS category',
  crimeagainst: 'Crime against',
  incidentdate: 'Incident date',
  incidentlocation: 'Location',
  firearmused: 'Firearm used',
  siren: 'Siren',
  siren_location_address: 'Siren address',
  efscale: 'Tornado EF scale',
  propdamage: 'Property damage',
  // Buildings & permits
  height: 'Height',
  num_floors: 'Floors',
  overture_type: 'Feature type',
  subtype: 'Subtype',
  appnum: 'Application number',
  apptype: 'Application type',
  appdescription: 'Description',
  estprojectcost: 'Estimated project cost',
  issuedate: 'Date issued',
  completedate: 'Date completed',
  newuse: 'New use',
  olduse: 'Previous use',
  // Utilities
  utilmaterial_desc: 'Service line material (city side)',
  custmaterial_desc: 'Service line material (owner side)',
  utilstatus_desc: 'Replacement status (city side)',
  custstatus_desc: 'Replacement status (owner side)',
  'permit type': 'Permit type',
  'declared valuation': 'Declared valuation',
  'work type': 'Work type',
  'date issued': 'Date issued',
  'date submitted': 'Date submitted',
  'project name': 'Project name'
};

const TITLE_CANDIDATES = [
  'siteaddr',
  'probaddress',
  'street_add',
  'address',
  'nhd_name',
  'disname',
  'project_name',
  'municipality',
  'name',
  'plain_english_name_for_problemcode',
  'offense',
  'appdescription',
  'zoning',
  'base',
  'layer',
  'zcta',
  'geoid'
];

// Never apply thousands separators to identifiers, years, codes, or ZIP codes.
// St. Louis records keep a lot of numeric identifiers (parcel handles, city blocks,
// ward and precinct numbers, census tract/block numbers, ordinance numbers), none of
// which should ever get thousands separators.
const NO_COMMA_KEY_RE = /(?:^|[\s_-])(?:id|no|num|number|code|zip|zipcode|postal|geoid|year|fips|caseid|caseno|objectid|handle|ordinance|boardbill)$/i;
const STL_ID_KEY_RE = /^(?:handle|parcel|parcel9|parcelid|colparcelid|cityblock|colcityblock|citybl ock|nbrhd|nhd_num|nhd_numtxt|asrnbrhd|ward|ward00|ward10|ward20|ward90|precinct02|precinct04|precinct10|precinct20|precinct90|censtract10|censtract20|censblock00|censblock10|censblock20|censblock90|policedist|cdadist|cdasubdist|insparea10|insparea20|dis_num|tif_id|park_id|efnum|siren|municode|objectid_1|ogc_fid|target_fid|area_|perimeter)$/i;
const DATE_KEY_RE = /date|time|updated|created|issued|submitted|opened|closed/i;
const MONEY_KEY_RE = /income|valuation|cost|budget|price|value/i;
const ISO_DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/;

const ACRONYMS = new Set([
  'SLMPD', 'SLFD', 'SLPS', 'SLDC', 'LRA', 'CSB', 'NSO', 'MSD', 'SLACO',
  'ITSA', 'PDA', 'UMSL', 'SLU', 'WUSTL', 'STL', 'MO', 'US', 'USA',
  'FEMA', 'NFHL', 'SFHA', 'HUD', 'USDA', 'EPA', 'HOLC', 'MVA', 'TIF', 'CID',
  'SBD', 'TDD', 'CDBG', 'ACS', 'CDC', 'NIBRS', 'UCR', 'LODES', 'GERS',
  'HOA', 'NA', 'PUD', 'ROW', 'MODOT', 'DNR', 'KIPP', 'YMCA',
  'NE', 'NW', 'SE', 'SW'
]);

// City of St. Louis zoning district letters (the zoning layer's LAYER column and
// parcels.Zoning), named from the city's own map renderer legend.
const ZONING_PLAIN = {
  A: 'Single-family dwelling',
  B: 'Two-family dwelling',
  C: 'Multiple-family dwelling',
  D: 'Multiple-family dwelling',
  E: 'Multiple-family dwelling',
  F: 'Neighborhood commercial',
  G: 'Local commercial & office',
  H: 'Area commercial',
  I: 'Central business',
  J: 'Industrial',
  K: 'Unrestricted',
  L: 'Jefferson Memorial',
  EH: 'Unknown code (not in the city legend)'
};

function cleanAllCaps(str) {
  if (!str || str.length < 2) {
    return str;
  }
  const letters = str.replace(/[^A-Za-z]/g, '');
  if (!letters || letters !== letters.toUpperCase()) {
    return str;
  }
  // Keep short codes like "AE", "F1", "RM-4", "D", "X" untouched.
  if (str.length <= 5 && !/\s/.test(str)) {
    return str;
  }
  return str
    .toLowerCase()
    .replace(/\b([a-z0-9]+)/g, word => {
      const upper = word.toUpperCase();
      if (ACRONYMS.has(upper)) {
        return upper;
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    });
}

function formatIsoDateString(str) {
  const match = str.match(ISO_DATETIME_RE);
  if (!match) {
    return null;
  }
  const d = new Date(`${match[1]}-${match[2]}-${match[3]}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) {
    return null;
  }
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function isTechnicalField(key) {
  return TECHNICAL_FIELDS.has(String(key || '').toLowerCase());
}

export function humanizeFieldName(key) {
  const raw = String(key || '').trim();
  const lower = raw.toLowerCase();
  if (FIELD_ALIASES[lower]) {
    return FIELD_ALIASES[lower];
  }
  const spaced = raw
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : raw;
}

export function formatFieldValue(key, raw) {
  if (raw === null || raw === undefined) {
    return null;
  }
  const keyStr = String(key || '');
  const lowerKey = keyStr.toLowerCase();

  if (typeof raw === 'boolean') {
    return { text: raw ? 'Yes' : 'No', isUrl: false };
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return null;
    }
    if (DATE_KEY_RE.test(keyStr) && raw > 1e11 && raw < 2.5e12) {
      const d = new Date(raw);
      if (!Number.isNaN(d.getTime())) {
        return {
          text: d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }),
          isUrl: false
        };
      }
    }
    if (lowerKey === 'height' && raw > 0) {
      const ft = Math.round(raw * 3.280839895 * 10) / 10;
      const m = Number(raw.toFixed(2));
      return { text: `${ft.toLocaleString('en-US')} ft (${m} m)`, isUrl: false };
    }
    if (NO_COMMA_KEY_RE.test(lowerKey) || STL_ID_KEY_RE.test(lowerKey)) {
      return { text: String(raw), isUrl: false };
    }
    if (MONEY_KEY_RE.test(keyStr) && raw >= 100) {
      return { text: `$${Math.round(raw).toLocaleString('en-US')}`, isUrl: false };
    }
    const text = Number.isInteger(raw)
      ? raw.toLocaleString('en-US')
      : Number(raw.toFixed(2)).toLocaleString('en-US');
    return { text, isUrl: false };
  }

  const str = String(raw).trim();
  if (!str || str === 'null' || str === 'undefined' || str === 'N/A' || str === '<Null>' || str === '-9999') {
    return null;
  }
  if (/^https?:\/\/\S+$/i.test(str)) {
    return { text: str, isUrl: true };
  }
  if (lowerKey === 'sfha_tf') {
    const flag = str.toUpperCase();
    if (flag === 'T' || flag === 'Y' || flag === 'TRUE') {
      return { text: 'Yes (100-year floodplain)', isUrl: false };
    }
    if (flag === 'F' || flag === 'N' || flag === 'FALSE') {
      return { text: 'No', isUrl: false };
    }
  }
  if (DATE_KEY_RE.test(keyStr)) {
    const niceDate = formatIsoDateString(str);
    if (niceDate) {
      return { text: niceDate, isUrl: false };
    }
  }
  if ((lowerKey === 'zoning' || lowerKey === 'base') && ZONING_PLAIN[str.toUpperCase()]) {
    return { text: `${str} — ${ZONING_PLAIN[str.toUpperCase()]}`, isUrl: false };
  }
  if (/^(yes|no|closed|open)$/i.test(str)) {
    return { text: str.charAt(0).toUpperCase() + str.slice(1).toLowerCase(), isUrl: false };
  }
  if (lowerKey === 'flood_type' || lowerKey === 'zone_subty' || lowerKey === 'siteaddr' || lowerKey === 'probaddress' || lowerKey === 'street_add' || lowerKey === 'address' || lowerKey === 'ownername' || lowerKey === 'status' || lowerKey === 'usage') {
    return { text: cleanAllCaps(str), isUrl: false };
  }
  return { text: str, isUrl: false };
}

export function pickFeatureTitle(props, fallbackTitle = 'Selected feature') {
  if (!props || typeof props !== 'object') {
    return fallbackTitle;
  }
  const byLower = new Map(Object.entries(props).map(([k, v]) => [k.toLowerCase(), v]));

  // Floodplain: lead with plain risk level + zone code. The city layer puts the
  // hazard label in FLD_ZONE and the 100/500-year label in FLOOD_TYPE (the national
  // NFHL extract used ZONE_SUBTY), so both are read here.
  const fldZone = byLower.get('fld_zone');
  if (fldZone !== undefined && fldZone !== null && String(fldZone).trim() !== '') {
    const zone = String(fldZone).trim().toUpperCase();
    const sub = String(byLower.get('flood_type') || byLower.get('zone_subty') || '').toUpperCase();
    const floodway = String(byLower.get('floodway') || '').toUpperCase();
    const sfha = String(byLower.get('sfha_tf') || '').toUpperCase();
    const label = zone.length <= 5 ? `Zone ${zone}` : cleanAllCaps(zone.replace(/\s*ANNUAL CHANCE FLOOD HAZARD/i, ''));
    if (floodway.includes('FLOODWAY') || sub.includes('FLOODWAY')) {
      return `Floodway (very high risk) · ${label}`;
    }
    if (sfha === 'T' || /^(A|AE|AH|AO|AR)\b/.test(zone) || /\b100\s*YEAR\b/.test(sub)) {
      return `100-year floodplain · ${label}`;
    }
    if (/PROTECTED\s*BY\s*LEVEE/.test(zone)) {
      return `Behind a levee · ${label}`;
    }
    if (zone.includes('0.2') || sub.includes('0.2') || /\b500\s*YEAR\b/.test(sub)) {
      return `500-year floodplain · ${label}`;
    }
    return `Minimal flood risk · ${label}`;
  }

  // 1930s HOLC redlining grades: lead with the grade and the surveyors' own wording.
  const holcGrade = byLower.get('grade');
  const holcCategory = byLower.get('category');
  if (holcGrade !== undefined && holcGrade !== null && String(holcGrade).trim() !== '') {
    const g = String(holcGrade).trim().toUpperCase();
    const cat = holcCategory ? String(holcCategory).trim() : '';
    return cat ? `HOLC grade ${g} · ${cat}` : `HOLC grade ${g}`;
  }

  // Combine District + Name cleanly for wards & police districts
  const dist = byLower.get('district');
  const name = byLower.get('name');
  if (dist !== undefined && dist !== null && String(dist).trim() !== '') {
    if (name && String(name).trim()) {
      return cleanAllCaps(String(name).trim());
    }
    if (!byLower.has('condition')) {
      return `District ${dist}`;
    }
  }

  // Combine Zoning + plain description cleanly for the city zoning layer
  const zoning = byLower.get('zoning') || byLower.get('base');
  const baseDesc = byLower.get('basedescription');
  if (zoning) {
    const zCode = String(zoning).trim();
    if (baseDesc && String(baseDesc).trim() && String(baseDesc).trim() !== zCode) {
      return `${zCode} — ${String(baseDesc).trim()}`;
    }
    if (ZONING_PLAIN[zCode.toUpperCase()]) {
      return `${zCode} — ${ZONING_PLAIN[zCode.toUpperCase()]}`;
    }
  }

  // Parcels: clean street address title
  const siteAddr = byLower.get('siteaddr') || byLower.get('probaddress') || byLower.get('street_add');
  if (siteAddr && String(siteAddr).trim() && String(siteAddr).trim() !== '<Null>') {
    return cleanAllCaps(String(siteAddr).trim().replace(/\s+/g, ' '));
  }

  for (const key of TITLE_CANDIDATES) {
    const val = byLower.get(key);
    if (val !== undefined && val !== null && String(val).trim() !== '' && String(val).trim() !== '<Null>') {
      return cleanAllCaps(String(val).trim());
    }
  }
  return fallbackTitle;
}

export function formatFeatureProperties(props) {
  if (!props || typeof props !== 'object') {
    return { primary: [], technical: [] };
  }
  const primary = [];
  const technical = [];
  const seenPrimaryValues = new Set();

  for (const [key, raw] of Object.entries(props)) {
    const formatted = formatFieldValue(key, raw);
    if (!formatted) {
      continue;
    }
    const item = {
      key,
      label: humanizeFieldName(key),
      value: formatted.text,
      isUrl: formatted.isUrl
    };
    if (isTechnicalField(key)) {
      technical.push(item);
      continue;
    }
    // Collapse redundant zoning duplicates (e.g. UZROW repeated across Base/Zoning/Detail).
    const normVal = `${formatted.text}`.toLowerCase().trim();
    const normRaw = `${raw}`.toLowerCase().trim();
    const isZoningAlias = /^(base|zoning|zoningdetail)$/i.test(key);
    if (isZoningAlias && (seenPrimaryValues.has(normVal) || seenPrimaryValues.has(normRaw))) {
      continue;
    }
    if (isZoningAlias) {
      seenPrimaryValues.add(normVal);
      seenPrimaryValues.add(normRaw);
    }
    primary.push(item);
  }

  return { primary, technical };
}
