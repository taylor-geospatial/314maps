// Pure MapLibre GL style builder, tooltip formatter, and cached answer loader
// for precomputed St. Louis cross-dataset question answers.

export const DEFAULT_QUESTION_BASEMAP_URL =
  'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';

export const ST_LOUIS_DEFAULT_BBOX = [-90.36, 38.49, -90.13, 38.81];

const DEFAULT_FILL_COLOR = '#1b5e63';
const DEFAULT_LINE_COLOR = '#a84220';
const DEFAULT_CIRCLE_COLOR = '#a84220';
const DEFAULT_STROKE_COLOR = '#3d2f28';
const DEFAULT_FALLBACK_COLOR = '#9ca3af';

const ANSWER_CACHE = new Map();
const INFLIGHT_CACHE = new Map();

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normalizeBbox(bbox) {
  if (
    Array.isArray(bbox)
    && bbox.length === 4
    && bbox.every(v => typeof v === 'number' && Number.isFinite(v))
    && bbox[0] < bbox[2]
    && bbox[1] < bbox[3]
  ) {
    return [
      [bbox[0], bbox[1]],
      [bbox[2], bbox[3]]
    ];
  }
  return [
    [ST_LOUIS_DEFAULT_BBOX[0], ST_LOUIS_DEFAULT_BBOX[1]],
    [ST_LOUIS_DEFAULT_BBOX[2], ST_LOUIS_DEFAULT_BBOX[3]]
  ];
}

function walkCoords(node, visit) {
  if (!Array.isArray(node)) {
    return;
  }
  if (typeof node[0] === 'number' && typeof node[1] === 'number') {
    visit(node[0], node[1]);
    return;
  }
  for (const child of node) {
    walkCoords(child, visit);
  }
}

/**
 * The real extent of what a question's map actually draws.
 *
 * Every answer JSON declares its own `map.bbox`, and those boxes are
 * hand-authored: measured against the embedded GeoJSON, the tornado answers
 * declare a box ~17% wider and ~36% taller than the features it contains (so
 * the damage corridor lands in a corner), while the flood-closure and HOLC
 * answers declare one SMALLER than their data, clipping it. Nothing read the
 * geometry, so a well-framed map was only ever luck.
 *
 * The features are already in memory at map-init time (the answer embeds them
 * inline), so the extent is free to compute. Returns null when an answer has no
 * drawable coordinates, in which case the declared bbox is all there is.
 */
export function featureBounds(layers) {
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;

  for (const layer of Array.isArray(layers) ? layers : []) {
    const features = Array.isArray(layer?.geojson?.features) ? layer.geojson.features : [];
    for (const feature of features) {
      walkCoords(feature?.geometry?.coordinates, (lon, lat) => {
        if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
          return;
        }
        if (lon < west) west = lon;
        if (lon > east) east = lon;
        if (lat < south) south = lat;
        if (lat > north) north = lat;
      });
    }
  }

  if (!Number.isFinite(west) || !Number.isFinite(south) || !Number.isFinite(east) || !Number.isFinite(north)) {
    return null;
  }

  // A single point (or a run of identical ones) has no extent to fit; give it a
  // ~250 m box so fitBounds has something to work with instead of NaN zoom.
  const pad = 0.0025;
  const round6 = value => Number(value.toFixed(6));
  if (east - west < pad) {
    west = round6(west - pad);
    east = round6(east + pad);
  }
  if (north - south < pad) {
    south = round6(south - pad);
    north = round6(north + pad);
  }

  return [
    [west, south],
    [east, north]
  ];
}

/**
 * The bounds a question map should open at: the drawn geometry when there is
 * any, the answer's declared bbox otherwise. One helper so the SPA view and the
 * static-page hydrator cannot drift.
 */
export function questionMapBounds(mapData) {
  return featureBounds(mapData?.layers) || normalizeBbox(mapData?.bbox);
}

export function buildColorExpression(paint = {}, fallbackColor = DEFAULT_FALLBACK_COLOR) {
  const mode = paint?.mode || 'solid';
  const defaultColor = paint?.defaultColor || fallbackColor;
  const prop = paint?.property;

  // "property" mode: the hex color is baked directly into each feature's
  // properties (e.g. the shared vac-by-ward ward-vacancy choropleth, which
  // precomputes a per-ward `fill` hex). Just read it, falling back for any
  // feature missing the property.
  if (mode === 'property' && prop) {
    return ['coalesce', ['get', prop], defaultColor];
  }

  // "continuous" mode: a numeric gradient built from [value, hex] stops,
  // interpolated linearly between them (as opposed to "step", which holds
  // a flat color until the next breakpoint).
  if (mode === 'continuous' && prop && Array.isArray(paint.stops) && paint.stops.length > 0) {
    const validStops = paint.stops
      .filter(s => Array.isArray(s) && s.length >= 2 && Number.isFinite(Number(s[0])) && typeof s[1] === 'string')
      .map(s => [Number(s[0]), s[1]])
      .sort((a, b) => a[0] - b[0]);

    if (validStops.length === 1) {
      return [
        'case',
        ['any', ['!', ['has', prop]], ['==', ['get', prop], null]],
        defaultColor,
        validStops[0][1]
      ];
    }

    if (validStops.length >= 2) {
      const interpolateExpr = [
        'interpolate',
        ['linear'],
        ['to-number', ['get', prop], validStops[0][0]]
      ];
      for (const [value, color] of validStops) {
        interpolateExpr.push(value, color);
      }
      return [
        'case',
        ['any', ['!', ['has', prop]], ['==', ['get', prop], null]],
        defaultColor,
        interpolateExpr
      ];
    }
  }

  if (mode === 'step' && prop && Array.isArray(paint.stops) && paint.stops.length > 0) {
    const validStops = paint.stops
      .filter(s => Array.isArray(s) && s.length >= 2 && Number.isFinite(Number(s[0])) && typeof s[1] === 'string')
      .map(s => [Number(s[0]), s[1]])
      .sort((a, b) => a[0] - b[0]);

    if (validStops.length === 1) {
      return [
        'case',
        ['any', ['!', ['has', prop]], ['==', ['get', prop], null]],
        defaultColor,
        validStops[0][1]
      ];
    }

    if (validStops.length >= 2) {
      const stepExpr = [
        'step',
        ['to-number', ['get', prop], validStops[0][0]],
        validStops[0][1]
      ];
      for (let i = 1; i < validStops.length; i += 1) {
        stepExpr.push(validStops[i][0], validStops[i][1]);
      }
      return [
        'case',
        ['any', ['!', ['has', prop]], ['==', ['get', prop], null]],
        defaultColor,
        stepExpr
      ];
    }
  }

  // "match" mode carries explicit [key, hex] pairs in `paint.matches`.
  // "categorical" mode is the same match-on-discrete-values idea, but the
  // answer JSON expresses it as a `{ category: hex }` object in
  // `paint.categories` instead of an array of pairs — normalize both into
  // the same ['match', ...] expression rather than treating "categorical"
  // as a separate renderer contract.
  if ((mode === 'match' || mode === 'categorical') && prop) {
    const rawEntries = Array.isArray(paint.matches) && paint.matches.length > 0
      ? paint.matches
      : (paint.categories && typeof paint.categories === 'object' && !Array.isArray(paint.categories)
          ? Object.entries(paint.categories)
          : []);

    const seen = new Set();
    const pairs = [];
    for (const entry of rawEntries) {
      if (!Array.isArray(entry) || entry.length < 2 || typeof entry[1] !== 'string') {
        continue;
      }
      const key = String(entry[0]);
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      pairs.push(key, entry[1]);
    }
    if (pairs.length >= 2) {
      return [
        'match',
        ['to-string', ['coalesce', ['get', prop], '']],
        ...pairs,
        defaultColor
      ];
    }
  }

  return defaultColor;
}

export function buildRadiusExpression(paint = {}, geojson = null) {
  const fixedRadius = typeof paint?.circleRadius === 'number' && Number.isFinite(paint.circleRadius)
    ? paint.circleRadius
    : 6;

  const prop = paint?.radiusProperty;
  if (!prop) {
    return fixedRadius;
  }

  const range = Array.isArray(paint.radiusRange) && paint.radiusRange.length === 2
    ? [Number(paint.radiusRange[0]), Number(paint.radiusRange[1])]
    : [4, 14];
  const minR = Number.isFinite(range[0]) ? range[0] : 4;
  const maxR = Number.isFinite(range[1]) ? range[1] : 14;

  const features = Array.isArray(geojson?.features) ? geojson.features : [];
  let minVal = Infinity;
  let maxVal = -Infinity;
  for (const feature of features) {
    const raw = feature?.properties?.[prop];
    if (raw === null || raw === undefined || raw === '') {
      continue;
    }
    const num = Number(raw);
    if (Number.isFinite(num)) {
      if (num < minVal) {
        minVal = num;
      }
      if (num > maxVal) {
        maxVal = num;
      }
    }
  }

  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal) || maxVal <= minVal) {
    return fixedRadius;
  }

  return [
    'interpolate',
    ['linear'],
    ['to-number', ['get', prop], minVal],
    minVal,
    minR,
    maxVal,
    maxR
  ];
}

export function buildMapLibreLayerSpecs(layer, index = 0) {
  const safeId = String(layer?.id || `layer-${index}`).replace(/[^a-zA-Z0-9_-]/g, '-');
  const sourceId = `sa-q-src-${safeId}`;
  const baseLayerId = `sa-q-lyr-${safeId}`;
  const type = layer?.type || 'circle';
  const paint = layer?.paint || {};

  const geojson = layer?.geojson && layer.geojson.type === 'FeatureCollection'
    ? {
        type: 'FeatureCollection',
        features: Array.isArray(layer.geojson.features) ? layer.geojson.features : []
      }
    : { type: 'FeatureCollection', features: [] };

  const source = {
    type: 'geojson',
    data: geojson
  };

  if (type === 'fill') {
    const fillFallback = paint.fillColor || paint.defaultColor || DEFAULT_FILL_COLOR;
    const fillColor = paint.mode === 'solid' || !paint.mode
      ? fillFallback
      : buildColorExpression(paint, fillFallback);
    const strokePaint = {
      'line-color': paint.strokeColor || DEFAULT_STROKE_COLOR,
      'line-width': typeof paint.strokeWidth === 'number' ? paint.strokeWidth : 1,
      'line-opacity': typeof paint.strokeOpacity === 'number' ? paint.strokeOpacity : 0.85
    };
    if (Array.isArray(paint.lineDash) && paint.lineDash.length > 0) {
      strokePaint['line-dasharray'] = paint.lineDash;
    }

    const fillLayer = {
      id: baseLayerId,
      type: 'fill',
      source: sourceId,
      paint: {
        'fill-color': fillColor,
        'fill-opacity': typeof paint.fillOpacity === 'number' ? paint.fillOpacity : 0.68
      }
    };
    const outlineLayer = {
      id: `${baseLayerId}-outline`,
      type: 'line',
      source: sourceId,
      paint: strokePaint
    };
    return {
      id: layer?.id || safeId,
      name: layer?.name || safeId,
      type: 'fill',
      sourceId,
      source,
      layers: [fillLayer, outlineLayer],
      allLayerIds: [fillLayer.id, outlineLayer.id],
      interactiveLayerIds: [fillLayer.id]
    };
  }

  if (type === 'line') {
    // Standalone line layers (not a fill's outline) sometimes name their
    // color `strokeColor` rather than `lineColor` in the answer JSON — honor
    // either so these don't silently fall back to DEFAULT_LINE_COLOR.
    const lineFallback = paint.lineColor || paint.strokeColor || paint.defaultColor || DEFAULT_LINE_COLOR;
    const lineColor = paint.mode === 'solid' || !paint.mode
      ? lineFallback
      : buildColorExpression(paint, lineFallback);
    const linePaint = {
      'line-color': lineColor,
      'line-width': typeof paint.lineWidth === 'number' ? paint.lineWidth : 2.5,
      'line-opacity': typeof paint.lineOpacity === 'number' ? paint.lineOpacity : 0.9
    };
    if (Array.isArray(paint.lineDash) && paint.lineDash.length > 0) {
      linePaint['line-dasharray'] = paint.lineDash;
    }
    const lineLayer = {
      id: baseLayerId,
      type: 'line',
      source: sourceId,
      layout: {
        'line-cap': 'round',
        'line-join': 'round'
      },
      paint: linePaint
    };
    return {
      id: layer?.id || safeId,
      name: layer?.name || safeId,
      type: 'line',
      sourceId,
      source,
      layers: [lineLayer],
      allLayerIds: [lineLayer.id],
      interactiveLayerIds: [lineLayer.id]
    };
  }

  const circleFallback = paint.circleColor || paint.defaultColor || DEFAULT_CIRCLE_COLOR;
  const circleColor = paint.mode === 'solid' || !paint.mode
    ? circleFallback
    : buildColorExpression(paint, circleFallback);
  const circleRadius = buildRadiusExpression(paint, geojson);

  const circleLayer = {
    id: baseLayerId,
    type: 'circle',
    source: sourceId,
    paint: {
      'circle-color': circleColor,
      'circle-radius': circleRadius,
      'circle-opacity': typeof paint.circleOpacity === 'number' ? paint.circleOpacity : 0.85,
      'circle-stroke-color': paint.strokeColor || '#ffffff',
      'circle-stroke-width': typeof paint.strokeWidth === 'number' ? paint.strokeWidth : 1.25
    }
  };

  return {
    id: layer?.id || safeId,
    name: layer?.name || safeId,
    type: 'circle',
    sourceId,
    source,
    layers: [circleLayer],
    allLayerIds: [circleLayer.id],
    interactiveLayerIds: [circleLayer.id]
  };
}

export function buildQuestionMapLayers(layers) {
  if (!Array.isArray(layers)) {
    return [];
  }
  return layers.map((layer, index) => buildMapLibreLayerSpecs(layer, index));
}

function isEmptyProp(value) {
  if (value === null || value === undefined) {
    return true;
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    return true;
  }
  if (typeof value === 'string' && value.trim() === '') {
    return true;
  }
  return false;
}

function formatPropValue(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) ? value.toLocaleString('en-US') : value.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  return String(value);
}

export function formatFeatureTooltip(layer, properties = {}) {
  const props = properties && typeof properties === 'object' ? properties : {};
  const titleKey = layer?.tooltipTitle;
  const rawTitle = titleKey ? props[titleKey] : null;
  const title = !isEmptyProp(rawTitle) ? formatPropValue(rawTitle) : (layer?.name || 'Feature');
  const layerName = layer?.name || '';

  const fields = Array.isArray(layer?.tooltipFields) ? layer.tooltipFields : [];
  const rows = [];
  for (const field of fields) {
    if (!field?.key) {
      continue;
    }
    const raw = props[field.key];
    if (isEmptyProp(raw)) {
      continue;
    }
    rows.push({
      key: field.key,
      label: field.label || field.key,
      value: formatPropValue(raw)
    });
  }

  const rowsHtml = rows.length > 0
    ? `<dl class="sa-q-popup-list">${rows.map(r => `<div class="sa-q-popup-row"><dt>${escapeHtml(r.label)}</dt><dd>${escapeHtml(r.value)}</dd></div>`).join('')}</dl>`
    : '';

  const layerBadgeHtml = layerName && layerName !== title
    ? `<div class="sa-q-popup-layer">${escapeHtml(layerName)}</div>`
    : '';

  const html = `<div class="sa-q-popup">${layerBadgeHtml}<div class="sa-q-popup-title">${escapeHtml(title)}</div>${rowsHtml}</div>`;

  return {
    title,
    layerName,
    rows,
    html
  };
}

function resolveBaseUrl(override) {
  const raw = typeof override === 'string'
    ? override
    : (typeof import.meta !== 'undefined' && import.meta.env && typeof import.meta.env.BASE_URL === 'string'
        ? import.meta.env.BASE_URL
        : '/');
  return raw.endsWith('/') ? raw : `${raw}/`;
}

export function clearQuestionAnswerCache() {
  ANSWER_CACHE.clear();
  INFLIGHT_CACHE.clear();
}

export async function fetchQuestionAnswer(id, { signal, baseUrl } = {}) {
  if (!id || typeof id !== 'string') {
    throw new Error('Question id is required');
  }
  const cleanId = id.trim();
  const resolvedBase = resolveBaseUrl(baseUrl);
  const cacheKey = `${resolvedBase}::${cleanId}`;

  if (ANSWER_CACHE.has(cacheKey)) {
    return ANSWER_CACHE.get(cacheKey);
  }

  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const url = `${resolvedBase}answers/${encodeURIComponent(cleanId)}.json`;

  // If no signal is passed, deduplicate concurrent in-flight fetches for the same id.
  if (!signal && INFLIGHT_CACHE.has(cacheKey)) {
    return INFLIGHT_CACHE.get(cacheKey);
  }

  const requestPromise = (async () => {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal
    });
    if (!response.ok) {
      const err = new Error(`Failed to load answer (${response.status})`);
      err.status = response.status;
      throw err;
    }
    const data = await response.json();
    if (!data || typeof data !== 'object') {
      throw new Error('Invalid answer payload');
    }
    ANSWER_CACHE.set(cacheKey, data);
    return data;
  })();

  if (!signal) {
    INFLIGHT_CACHE.set(cacheKey, requestPromise);
  }

  try {
    return await requestPromise;
  }
  finally {
    if (!signal) {
      INFLIGHT_CACHE.delete(cacheKey);
    }
  }
}
