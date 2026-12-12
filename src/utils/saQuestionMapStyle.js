// Pure MapLibre GL style builder, tooltip formatter, and cached answer loader
// for precomputed Cameron County cross-dataset question answers.

export const DEFAULT_QUESTION_BASEMAP_URL =
  'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';

export const CAMERON_DEFAULT_BBOX = [-97.92, 25.82, -97.10, 26.44];
export const BEXAR_DEFAULT_BBOX = CAMERON_DEFAULT_BBOX;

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
    [CAMERON_DEFAULT_BBOX[0], CAMERON_DEFAULT_BBOX[1]],
    [CAMERON_DEFAULT_BBOX[2], CAMERON_DEFAULT_BBOX[3]]
  ];
}

export function buildColorExpression(paint = {}, fallbackColor = DEFAULT_FALLBACK_COLOR) {
  const mode = paint?.mode || 'solid';
  const defaultColor = paint?.defaultColor || fallbackColor;
  const prop = paint?.property;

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

  if (mode === 'match' && prop && Array.isArray(paint.matches) && paint.matches.length > 0) {
    const seen = new Set();
    const pairs = [];
    for (const entry of paint.matches) {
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
    const lineFallback = paint.lineColor || paint.defaultColor || DEFAULT_LINE_COLOR;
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
