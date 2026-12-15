// Lightweight standalone MapLibre GL hydrator for /questions/<slug>/ pages.
// Zero Vue/Vuex/STAC Browser overhead — renders the full interactive map directly
// on each question's custom path URL.

import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import './question-map-entry.css';
import { MAP_CONSTRAINTS } from '../config/basemaps.config.js';
import {
  DEFAULT_QUESTION_BASEMAP_URL,
  buildQuestionMapLayers,
  escapeHtml,
  fetchQuestionAnswer,
  formatFeatureTooltip,
  questionMapBounds
} from './utils/saQuestionMapStyle.js';

const COPIED_MS = 2000;
const wiredDocs = new WeakSet();
const wiredSummaryDocs = new WeakSet();

function layerSwatchColor(layer) {
  if (Array.isArray(layer?.legend) && layer.legend.length > 0 && layer.legend[0]?.color) {
    return layer.legend[0].color;
  }
  const p = layer?.paint || {};
  return p.fillColor || p.lineColor || p.circleColor || p.defaultColor || '#1b5e63';
}

function buildLegendHtml(layers, visibility) {
  const activeGroups = [];
  for (const layer of layers) {
    if (visibility.get(layer.id) === false) {
      continue;
    }
    if (Array.isArray(layer.legend) && layer.legend.length > 0) {
      activeGroups.push({
        id: layer.id,
        name: layer.name || layer.id,
        type: layer.type || 'fill',
        items: layer.legend
      });
    }
  }
  if (activeGroups.length === 0) {
    return '';
  }
  return activeGroups
    .map(group => {
      const titleHtml = activeGroups.length > 1
        ? `<p class="sa-q-legend-title">${escapeHtml(group.name)}</p>`
        : '';
      const itemsHtml = group.items
        .map(item => `<li class="sa-q-legend-item"><span class="sa-q-legend-swatch is-${escapeHtml(group.type)}" style="background-color:${escapeHtml(item.color)}" aria-hidden="true"></span><span>${escapeHtml(item.label)}</span></li>`)
        .join('');
      return `<div class="sa-q-legend-group">${titleHtml}<ul class="sa-q-legend-list">${itemsHtml}</ul></div>`;
    })
    .join('');
}

function renderInspector(inspectorEl, tooltip) {
  if (!inspectorEl) {
    return;
  }
  if (!tooltip) {
    inspectorEl.hidden = true;
    inspectorEl.innerHTML = '';
    return;
  }
  const layerHtml = tooltip.layerName && tooltip.layerName !== tooltip.title
    ? `<p class="sa-q-inspector-layer">${escapeHtml(tooltip.layerName)}</p>`
    : '';
  const rowsHtml = tooltip.rows.length > 0
    ? `<dl class="sa-q-inspector-dl">${tooltip.rows.map(r => `<div class="sa-q-inspector-row"><dt>${escapeHtml(r.label)}</dt><dd>${escapeHtml(r.value)}</dd></div>`).join('')}</dl>`
    : '';
  inspectorEl.innerHTML = `<div class="sa-q-inspector-head"><div>${layerHtml}<h3 class="sa-q-inspector-title">${escapeHtml(tooltip.title)}</h3></div><button type="button" class="sa-q-inspector-close" aria-label="Close feature details">&times;</button></div>${rowsHtml}`;
  inspectorEl.hidden = false;
}

async function copyString(text, doc) {
  if (!text) {
    return false;
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    if (doc?.body) {
      const area = doc.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      doc.body.appendChild(area);
      area.select();
      const ok = doc.execCommand('copy');
      doc.body.removeChild(area);
      return Boolean(ok);
    }
  }
  catch {
    return false;
  }
  return false;
}

export function wireCopyButtons(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || wiredDocs.has(doc)) {
    return;
  }
  wiredDocs.add(doc);
  const timers = new WeakMap();

  doc.addEventListener('click', async event => {
    const btn = event.target?.closest?.('.copy-btn, [data-copy-text]');
    if (!btn) {
      return;
    }
    const text = btn.getAttribute('data-copy-text') ?? btn.getAttribute('data-prompt') ?? '';
    if (!text) {
      return;
    }
    const orig = btn.getAttribute('data-copy-label') || btn.textContent?.trim() || 'Copy';
    const copied = await copyString(text, doc);
    if (!copied) {
      return;
    }
    btn.textContent = 'Copied';
    btn.classList.add('is-copied');
    const prev = timers.get(btn);
    if (prev) {
      clearTimeout(prev);
    }
    timers.set(
      btn,
      setTimeout(() => {
        btn.textContent = orig;
        btn.classList.remove('is-copied');
      }, COPIED_MS)
    );
  });
}

// The generated answer summary ships as paragraphs with only the lead one
// visible (`.summary-body.is-collapsed`, see scripts/generate-seo.mjs) so the
// interactive map below it is on screen without scrolling. This is the only
// thing that expands it; the class is the single source of state, and
// aria-expanded on the button mirrors it.
export function wireSummaryToggle(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || wiredSummaryDocs.has(doc)) {
    return;
  }
  wiredSummaryDocs.add(doc);

  doc.addEventListener('click', event => {
    const toggle = event.target?.closest?.('.summary-toggle[aria-controls]');
    if (!toggle) {
      return;
    }
    const body = doc.getElementById(toggle.getAttribute('aria-controls'));
    if (!body) {
      return;
    }
    const willOpen = body.classList.contains('is-collapsed');
    body.classList.toggle('is-collapsed', !willOpen);
    toggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    toggle.textContent = willOpen
      ? toggle.getAttribute('data-less-label') || 'Show less'
      : toggle.getAttribute('data-more-label') || 'Show more';
  });
}

export async function hydrateQuestionMap(rootEl, options = {}) {
  if (!rootEl) {
    return null;
  }
  const id = (rootEl.getAttribute('data-question-id') || '').trim();
  if (!id) {
    return null;
  }

  const defaultBase = typeof __SITE_BASE_PATH__ !== 'undefined'
    ? __SITE_BASE_PATH__
    : (import.meta.env?.BASE_URL || '/');
  const baseUrl = options.baseUrl ?? rootEl.getAttribute('data-base-url') ?? defaultBase;
  const ml = options.maplibregl || maplibregl;

  let answer;
  try {
    answer = await fetchQuestionAnswer(id, { baseUrl });
  }
  catch (err) {
    rootEl.innerHTML = `<div class="sa-q-map-stage"><div class="sa-q-map-notice" role="alert">Could not load interactive map data (${escapeHtml(err?.message || 'network error')}).</div></div>`;
    return null;
  }

  const mapData = answer?.map;
  if (!mapData) {
    return null;
  }

  const layers = Array.isArray(mapData.layers) ? mapData.layers : [];
  const visibility = new Map(layers.map(l => [l.id, true]));
  const titleText = mapData.title || 'Interactive Map';
  const subtitleHtml = mapData.subtitle
    ? `<p class="sa-q-map-sub">${escapeHtml(mapData.subtitle)}</p>`
    : '';

  const togglesHtml = layers.length > 1
    ? `<div class="sa-q-layer-toggles" role="group" aria-label="Toggle map layers">${layers.map(layer => `<label class="sa-q-layer-toggle"><input type="checkbox" checked data-layer-id="${escapeHtml(layer.id)}"><span class="sa-q-layer-dot" style="background-color:${escapeHtml(layerSwatchColor(layer))}" aria-hidden="true"></span><span>${escapeHtml(layer.name || layer.id)}</span></label>`).join('')}</div>`
    : '';

  const initialLegendHtml = buildLegendHtml(layers, visibility);

  rootEl.innerHTML = `<div class="sa-q-map-bar"><div class="sa-q-map-titles"><h2 id="sa-q-map-title">${escapeHtml(titleText)}</h2>${subtitleHtml}</div>${togglesHtml}</div><div class="sa-q-map-stage"><div class="sa-q-map-canvas" role="region" aria-label="${escapeHtml(titleText)}"></div><button type="button" class="sa-q-legend-toggle" aria-expanded="false" aria-controls="sa-q-legend"${initialLegendHtml ? '' : ' hidden'}>Legend</button><aside id="sa-q-legend" class="sa-q-legend" aria-label="Map legend"${initialLegendHtml ? '' : ' hidden'}>${initialLegendHtml}</aside><aside class="sa-q-inspector" aria-label="Selected map feature" hidden></aside></div>`;

  const canvasEl = rootEl.querySelector('.sa-q-map-canvas');
  const legendEl = rootEl.querySelector('.sa-q-legend');
  const legendToggleEl = rootEl.querySelector('.sa-q-legend-toggle');
  const inspectorEl = rootEl.querySelector('.sa-q-inspector');
  const stageEl = rootEl.querySelector('.sa-q-map-stage');

  const updateLegend = () => {
    if (!legendEl) {
      return;
    }
    const html = buildLegendHtml(layers, visibility);
    legendEl.innerHTML = html;
    legendEl.hidden = !html;
    if (legendToggleEl) {
      legendToggleEl.hidden = !html;
    }
  };

  // Below the md breakpoint the legend is hidden behind this chip (CSS does the
  // hiding; `is-open` is the only thing the click changes), so a phone-sized
  // stage is not mostly legend.
  if (legendToggleEl && legendEl) {
    legendToggleEl.addEventListener('click', () => {
      const open = !legendEl.classList.contains('is-open');
      legendEl.classList.toggle('is-open', open);
      legendToggleEl.setAttribute('aria-expanded', open ? 'true' : 'false');
      legendToggleEl.textContent = open ? 'Hide legend' : 'Legend';
    });
  }

  let map = null;
  let popup = null;
  let specs = [];

  const clearSelection = () => {
    renderInspector(inspectorEl, null);
    if (popup) {
      try {
        popup.remove();
      }
      catch {
        // ignore
      }
      popup = null;
    }
  };

  inspectorEl?.addEventListener('click', event => {
    if (event.target?.closest?.('.sa-q-inspector-close')) {
      clearSelection();
    }
  });

  rootEl.querySelectorAll('.sa-q-layer-toggle input[type="checkbox"]').forEach(input => {
    input.addEventListener('change', () => {
      const layerId = input.getAttribute('data-layer-id');
      const checked = Boolean(input.checked);
      visibility.set(layerId, checked);
      const label = input.closest('.sa-q-layer-toggle');
      if (label) {
        label.classList.toggle('is-off', !checked);
      }
      updateLegend();
      if (map) {
        const spec = specs.find(s => s.id === layerId);
        if (spec) {
          const vis = checked ? 'visible' : 'none';
          for (const mlId of spec.allLayerIds) {
            if (map.getLayer(mlId)) {
              map.setLayoutProperty(mlId, 'visibility', vis);
            }
          }
        }
      }
    });
  });

  const canInitWebGL = Boolean(options.maplibregl)
    || (typeof window !== 'undefined' && Boolean(window.WebGLRenderingContext));
  if (!canInitWebGL || !ml?.Map) {
    return { answer, map: null, visibility };
  }

  // The drawn geometry, not the hand-authored bbox -- see questionMapBounds.
  const bounds = questionMapBounds(mapData);
  try {
    map = new ml.Map({
      container: canvasEl,
      style: DEFAULT_QUESTION_BASEMAP_URL,
      center: MAP_CONSTRAINTS.center,
      zoom: MAP_CONSTRAINTS.zoom,
      minZoom: MAP_CONSTRAINTS.minZoom,
      maxZoom: MAP_CONSTRAINTS.maxZoom,
      maxBounds: MAP_CONSTRAINTS.maxBounds,
      cooperativeGestures: true,
      attributionControl: false
    });
  }
  catch {
    if (stageEl) {
      const notice = document.createElement('div');
      notice.className = 'sa-q-map-notice';
      notice.setAttribute('role', 'status');
      notice.textContent = 'WebGL map rendering is unavailable in this browser.';
      stageEl.appendChild(notice);
    }
    return { answer, map: null, visibility };
  }

  if (ml.NavigationControl) {
    map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
  }
  if (ml.AttributionControl) {
    map.addControl(new ml.AttributionControl({ compact: true }), 'bottom-right');
  }

  // These pages are static HTML the map hydrates into, so the stage is very
  // likely to change size after the map exists (web fonts settling, a phone
  // rotating). Without this the canvas keeps its first size and the rest of the
  // stage stays flat, unpainted backdrop.
  if (typeof ResizeObserver !== 'undefined' && canvasEl) {
    new ResizeObserver(() => {
      try {
        map.resize();
      }
      catch {
        // map already removed
      }
    }).observe(canvasEl);
  }

  const applyLayers = () => {
    specs = buildQuestionMapLayers(layers);
    const interactiveMap = new Map();

    specs.forEach((spec, idx) => {
      const sourceLayer = layers[idx];
      if (!map.getSource(spec.sourceId)) {
        map.addSource(spec.sourceId, spec.source);
      }
      for (const mlLayer of spec.layers) {
        if (!map.getLayer(mlLayer.id)) {
          map.addLayer(mlLayer);
        }
        if (visibility.get(spec.id) === false) {
          map.setLayoutProperty(mlLayer.id, 'visibility', 'none');
        }
      }
      for (const interactiveId of spec.interactiveLayerIds) {
        interactiveMap.set(interactiveId, sourceLayer);
      }
    });

    // Measure before framing: a canvas sized against a stale stage box leaves
    // an unpainted strip of the stage backdrop showing (the grey rectangle).
    map.resize();
    map.fitBounds(bounds, {
      padding: 36,
      maxZoom: 14,
      duration: 0
    });

    const interactiveIds = Array.from(interactiveMap.keys());
    for (const mlId of interactiveIds) {
      map.on('mouseenter', mlId, () => {
        const canvas = map.getCanvas?.();
        if (canvas) {
          canvas.style.cursor = 'pointer';
        }
      });
      map.on('mouseleave', mlId, () => {
        const canvas = map.getCanvas?.();
        if (canvas) {
          canvas.style.cursor = '';
        }
      });
    }

    map.on('click', event => {
      const activeIds = interactiveIds.filter(mlId => {
        if (!map.getLayer(mlId)) {
          return false;
        }
        return map.getLayoutProperty(mlId, 'visibility') !== 'none';
      });
      if (activeIds.length === 0) {
        return;
      }
      const hits = map.queryRenderedFeatures(event.point, { layers: activeIds });
      if (!hits || hits.length === 0) {
        clearSelection();
        return;
      }
      const topHit = hits[0];
      const sourceLayer = interactiveMap.get(topHit.layer?.id);
      if (!sourceLayer) {
        return;
      }
      const tooltip = formatFeatureTooltip(sourceLayer, topHit.properties);
      renderInspector(inspectorEl, tooltip);

      if (popup) {
        popup.remove();
      }
      if (ml.Popup) {
        popup = new ml.Popup({
          closeButton: true,
          closeOnClick: true,
          maxWidth: '300px',
          className: 'sa-q-ml-popup'
        })
          .setLngLat(event.lngLat)
          .setHTML(tooltip.html)
          .addTo(map);
      }
    });
  };

  if (typeof map.isStyleLoaded === 'function' && map.isStyleLoaded()) {
    applyLayers();
  }
  else {
    map.once('load', applyLayers);
  }

  return { answer, map, visibility, clearSelection };
}

export function initQuestionMapPage(doc = typeof document !== 'undefined' ? document : null, options = {}) {
  if (!doc) {
    return null;
  }
  wireCopyButtons(doc);
  wireSummaryToggle(doc);
  const rootEl = doc.querySelector('#sa-q-map-root[data-question-id]');
  if (!rootEl) {
    return null;
  }
  return hydrateQuestionMap(rootEl, options);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initQuestionMapPage(document);
    });
  }
  else {
    initQuestionMapPage(document);
  }
}
