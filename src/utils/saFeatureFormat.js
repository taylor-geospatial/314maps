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
  // Admin / GIS metadata demoted under technical disclosure
  'entrydate',
  'modifieddate',
  'caseno',
  'dfirm_id',
  'version_id',
  'fld_ar_id',
  'study_typ',
  'source_cit',
  'hydro_id',
  'v_datum',
  'len_unit',
  'vel_unit',
  'gfid',
  'prop_id',
  'geo_id',
  'build_id',
  'fips',
  'state_fips',
  'county_fips'
]);

const FIELD_ALIASES = {
  base: 'Base zoning',
  basedescription: 'Zoning description',
  zoning: 'Zoning code',
  zoningdetail: 'Zoning detail',
  specdistrict: 'Special district',
  specdistrictdescription: 'Special district description',
  speccondition: 'Special condition',
  specconditiondetail: 'Condition detail',
  caseno: 'Case number',
  entrydate: 'Entry date',
  modifieddate: 'Last modified',
  district: 'District',
  name: 'Name',
  sqmiles: 'Area (sq mi)',
  caseid: 'Case ID',
  casestatus: 'Status',
  openeddatetime: 'Opened',
  closeddatetime: 'Closed',
  council_dist: 'Commissioner precinct',
  precinct: 'Commissioner precinct',
  surge_cat: 'Storm surge category',
  evac_zone: 'Hurricane evacuation zone',
  colonia_name: 'Colonia',
  municipality: 'Municipality',
  dept: 'Department',
  typename: 'Request type',
  reasonname: 'Category',
  objectdesc: 'Location',
  sla_date: 'Target date',
  'late (yes/no)': 'Late',
  msag_name: 'Street',
  fromstreet: 'From street',
  tostreet: 'To street',
  lengthfeet: 'Length (ft)',
  maintenanceresponsibility: 'Maintained by',
  materialtype: 'Material',
  installdate: 'Install date',
  sdname: 'School district',
  sdcode: 'District code',
  zip_code: 'ZIP code',
  situs_zip: 'ZIP code',
  situs_addr: 'Address',
  stat_land_use: 'State land-use code',
  land_use_group: 'Land use',
  mkt_value: 'Market value',
  gis_area: 'Parcel area (acres)',
  legal_desc: 'Legal description',
  tax_year: 'Tax year',
  prop_id: 'Appraisal parcel ID',
  geo_id: 'Geographic parcel ID',
  fld_zone: 'FEMA flood zone',
  zone_subty: 'Flood hazard type',
  sfha_tf: 'High-risk floodplain',
  static_bfe: 'Base flood elevation (ft)',
  areaacres: 'Zone area (acres)',
  occ_cls: 'Building use',
  prim_occ: 'Primary occupancy',
  height: 'Height',
  sqfeet: 'Footprint (sq ft)',
  totpop2020: '2020 population',
  overall_equity_score: 'Equity score',
  med_hshld_income: 'Median household income',
  total_population: 'Population',
  libraryname: 'Library branch',
  substn: 'Police substation',
  associationtype: 'Association type',
  primarycontact: 'Primary contact',
  'permit type': 'Permit type',
  'declared valuation': 'Declared valuation',
  'work type': 'Work type',
  'date issued': 'Date issued',
  'date submitted': 'Date submitted',
  'project name': 'Project name'
};

const TITLE_CANDIDATES = [
  'situs_addr',
  'name',
  'libraryname',
  'sdname',
  'typename',
  'project name',
  'permit type',
  'zoning',
  'base',
  'msag_name',
  'substn',
  'zip_code',
  'geoid'
];

// Never apply thousands separators to identifiers, years, codes, or ZIP codes.
const NO_COMMA_KEY_RE = /(?:^|[\s_-])(?:id|no|num|number|code|zip|zipcode|postal|geoid|year|fips|caseid|caseno|prop_id|geo_id|tax_year|objectid)$/i;
const DATE_KEY_RE = /date|time|updated|created|issued|submitted|opened|closed/i;
const MONEY_KEY_RE = /income|valuation|cost|budget|price|value/i;
const ISO_DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/;

const ACRONYMS = new Set([
  'BPD', 'HPD', 'SBPD', 'SPIPD', 'PIPD', 'CCSO', 'BISD', 'HCISD', 'SBCISD',
  'LFCISD', 'PIISD', 'LFISD', 'RHISD', 'UTRGV', 'TSC', 'TSTC', 'CCAD', 'BPUB',
  'IBWC', 'GLO', 'TPWD', 'USCG', 'CBP', 'NOAA', 'SLOSH', 'FEMA', 'NWS',
  'TXDOT', 'TXGIO', 'TCEQ', 'RGV', 'SPI', 'ETJ', 'TX', 'USA', 'ISD',
  'SFHA', 'LOMR', 'LOMC', 'HUD', 'USDA', 'TEA', 'HOA', 'NA',
  'PUD', 'TOD', 'MXD', 'UZROW', 'OCL', 'NE', 'NW', 'SE', 'SW'
]);

const ZONING_PLAIN = {
  D: 'Downtown mixed use',
  DC: 'Downtown commercial',
  UZROW: 'Street right-of-way (not zoned)',
  OCL: 'Unincorporated Cameron County',
  NC: 'Neighborhood commercial',
  'C-1': 'Light commercial',
  'C-2': 'General commercial',
  'C-3': 'Regional commercial',
  CG: 'General commercial',
  CO: 'Commercial office',
  GR: 'General retail',
  GC: 'General commercial',
  'R-1': 'Single-family residential',
  'R-2': 'Two-family / duplex residential',
  'R-3': 'Medium-density residential',
  'R-4': 'Residential',
  'R-5': 'Single-family residential',
  'R-6': 'Single-family residential',
  SF: 'Single-family residential',
  MF: 'Multifamily apartments',
  MU: 'Mixed use',
  PUD: 'Planned unit development',
  AG: 'Agricultural / open space',
  LI: 'Light industrial',
  HI: 'Heavy industrial',
  'I-1': 'Light / general industrial',
  'I-2': 'Heavy industrial'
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
    if (NO_COMMA_KEY_RE.test(lowerKey)) {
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
  if (lowerKey === 'zone_subty' || lowerKey === 'situs_addr' || lowerKey === 'casestatus' || lowerKey === 'objectdesc') {
    return { text: cleanAllCaps(str), isUrl: false };
  }
  return { text: str, isUrl: false };
}

export function pickFeatureTitle(props, fallbackTitle = 'Selected feature') {
  if (!props || typeof props !== 'object') {
    return fallbackTitle;
  }
  const byLower = new Map(Object.entries(props).map(([k, v]) => [k.toLowerCase(), v]));

  // FEMA Floodplains: lead with plain risk level + zone code
  const fldZone = byLower.get('fld_zone');
  if (fldZone !== undefined && fldZone !== null && String(fldZone).trim() !== '') {
    const zone = String(fldZone).trim().toUpperCase();
    const sub = String(byLower.get('zone_subty') || '').toUpperCase();
    const sfha = String(byLower.get('sfha_tf') || '').toUpperCase();
    if (/^VE?$/.test(zone)) {
      return `Coastal wave hazard (very high risk) · Zone ${zone}`;
    }
    if (sub.includes('FLOODWAY')) {
      return `Floodway (very high risk) · Zone ${zone}`;
    }
    if (sfha === 'T' || /^(A|AE|AH|AO|AR)\b/.test(zone)) {
      return `100-year floodplain · Zone ${zone}`;
    }
    if (/1\s*PCT\s*FUTURE/.test(sub)) {
      return `Future 100-year floodplain · Zone ${zone}`;
    }
    if (/1\s*PCT\s*DEPTH/.test(sub)) {
      return `Shallow 1% flood hazard (<1 ft) · Zone ${zone}`;
    }
    if (sub.includes('0.2')) {
      return `500-year floodplain · Zone ${zone}`;
    }
    return `Minimal flood risk · Zone ${zone}`;
  }

  // Combine District + Name cleanly for Council Districts
  const dist = byLower.get('district');
  const name = byLower.get('name');
  if (dist !== undefined && dist !== null && String(dist).trim() !== '') {
    if (name && String(name).trim()) {
      return `District ${dist} · ${String(name).trim()}`;
    }
    if (!byLower.has('msag_name') && !byLower.has('condition')) {
      return `District ${dist}`;
    }
  }

  // Combine Zoning + plain description cleanly for municipal zoning layers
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
  const situs = byLower.get('situs_addr');
  if (situs && String(situs).trim() && String(situs).trim() !== '<Null>') {
    return cleanAllCaps(String(situs).trim());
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
