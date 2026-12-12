import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import homeConfig from '../../config/home.config.js';
import MapView from '../../src/components/MapView.vue';
import StacBrowser from '../../src/StacBrowser.vue';
import { SHARE_QUERY_KEYS, isInStLouisCity } from '../../src/utils/saConstants';
import { rowAnswerFor } from '../../src/utils/saDuckdb';
import { formatFieldValue, humanizeFieldName, pickFeatureTitle } from '../../src/utils/saFeatureFormat';
import { geocodeAddress, normalizeGazetteerQuery } from '../../src/utils/saGeocoder';
import { DEFAULT_BYTES, NB_PATHS, buildBytesByKey, detectCoverage } from '../../src/utils/saNeighborhood3d';
import { floodPlain, stormSurgePlain, zoningPlain } from '../../src/utils/saPlainLanguage';
import {
  TEMPLATE_SOURCE_IDS,
  normalizeBroadbandHit,
  pointToWkbDistanceMiles4326,
  queryFccBroadband,
  summarizeSnapMarketRows
} from '../../src/utils/saReportEnrich';
import { buildReportModel, renderContextMapPlot } from '../../src/utils/saReportExport';
import { buildPdfBlob } from '../../src/utils/saReportPdf';
import { buildPptxBlob } from '../../src/utils/saReportPptx';
import { parseLocationQuery } from '../../src/utils/saShareUrl';
import { decodeScene } from '../../src/utils/saVoxelRenderer';

function encodePolygonWKB(rings) {
  let totalPts = 0;
  for (const r of rings) totalPts += r.length;
  const buf = new ArrayBuffer(1 + 4 + 4 + rings.length * 4 + totalPts * 16);
  const dv = new DataView(buf);
  let o = 0;
  dv.setUint8(o, 1); o += 1;
  dv.setUint32(o, 3, true); o += 4;
  dv.setUint32(o, rings.length, true); o += 4;
  for (const ring of rings) {
    dv.setUint32(o, ring.length, true); o += 4;
    for (const [x, y] of ring) {
      dv.setFloat64(o, x, true); o += 8;
      dv.setFloat64(o, y, true); o += 8;
    }
  }
  return new Uint8Array(buf);
}

function encodeMultiPolygonWKB(polys) {
  const parts = polys.map(encodePolygonWKB);
  const total = 9 + parts.reduce((s, p) => s + p.byteLength, 0);
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint8(0, 1);
  dv.setUint32(1, 6, true);
  dv.setUint32(5, parts.length, true);
  let o = 9;
  for (const p of parts) {
    out.set(p, o);
    o += p.byteLength;
  }
  return out;
}

function encodeLineStringWKB(pts) {
  const buf = new ArrayBuffer(1 + 4 + 4 + pts.length * 16);
  const dv = new DataView(buf);
  let o = 0;
  dv.setUint8(o, 1); o += 1;
  dv.setUint32(o, 2, true); o += 4;
  dv.setUint32(o, pts.length, true); o += 4;
  for (const [x, y] of pts) {
    dv.setFloat64(o, x, true); o += 8;
    dv.setFloat64(o, y, true); o += 8;
  }
  return new Uint8Array(buf);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Data fidelity & performance regression suite', () => {
  describe('B1: queryFccBroadband via PMTiles point-in-polygon', () => {
    it('returns containing H3 hex from PMTiles rather than first bbox overlap', async () => {
      const mockQueryPoint = vi.fn().mockResolvedValue([
        {
          TotalBSLs: 87,
          served_pct: 98.9,
          fiber_pct: 64.4,
          UniqueProviders: 5,
          UniqueProvidersFiber: 2,
          broadband_tier: 'High Fiber'
        }
      ]);
      const result = await queryFccBroadband(
        'https://data.source.coop/isaaccorley/956maps',
        new Map(),
        -97.4975,
        25.9017,
        mockQueryPoint
      );
      expect(mockQueryPoint).toHaveBeenCalledWith(
        'https://data.source.coop/isaaccorley/956maps/infrastructure-and-utilities/fcc-bdc-cameron-h3/fcc-bdc-cameron-h3.pmtiles',
        -97.4975,
        25.9017,
        { limit: 1, maxZoom: 14 }
      );
      expect(result).toEqual({
        totalBsls: 87,
        servedPct: 98.9,
        fiberPct: 64.4,
        providers: 5,
        fiberProviders: 2,
        tier: 'High Fiber'
      });
    });
  });

  describe('B2: exact WKB point-to-geometry distance', () => {
    it('does not return false 0 mi for a point inside a disjoint MultiPolygon bbox', () => {
      const west = [[[-97.7, 25.9], [-97.68, 25.9], [-97.68, 25.92], [-97.7, 25.92], [-97.7, 25.9]]];
      const east = [[[-97.3, 26.1], [-97.28, 26.1], [-97.28, 26.12], [-97.3, 26.12], [-97.3, 26.1]]];
      const multi = encodeMultiPolygonWKB([west, east]);

      const dMid = pointToWkbDistanceMiles4326(multi, -97.5, 26.0);
      expect(dMid).toBeGreaterThan(10);

      expect(pointToWkbDistanceMiles4326(multi, -97.69, 25.91)).toBe(0);
    });

    it('computes distance to polygon hole edge rather than returning 0 inside hole', () => {
      const outer = [[-97.6, 25.8], [-97.4, 25.8], [-97.4, 26.0], [-97.6, 26.0], [-97.6, 25.8]];
      const hole = [[-97.55, 25.85], [-97.45, 25.85], [-97.45, 25.95], [-97.55, 25.95], [-97.55, 25.85]];
      const poly = encodePolygonWKB([outer, hole]);

      const dHole = pointToWkbDistanceMiles4326(poly, -97.5, 25.9);
      expect(dHole).toBeGreaterThan(2.5);
      expect(dHole).toBeLessThan(4.0);
    });

    it('computes exact distance to a diagonal LineString', () => {
      const line = encodeLineStringWKB([[-97.5, 25.9], [-97.4, 26.0]]);
      expect(pointToWkbDistanceMiles4326(line, -97.45, 25.95)).toBeLessThan(0.01);
      const dOff = pointToWkbDistanceMiles4326(line, -97.5, 26.0);
      expect(dOff).toBeGreaterThan(3.5);
      expect(dOff).toBeLessThan(5.5);
    });
  });

  describe('B3: building HEIGHT meters-to-feet formatting', () => {
    it('converts metric building HEIGHT to feet with meters in parentheses', () => {
      expect(humanizeFieldName('HEIGHT')).toBe('Height');
      expect(formatFieldValue('HEIGHT', 4.02)).toEqual({ text: '13.2 ft (4.02 m)', isUrl: false });
      expect(formatFieldValue('HEIGHT', 77.85)).toEqual({ text: '255.4 ft (77.85 m)', isUrl: false });
      expect(formatFieldValue('NID_HEIGHT', 45)).toEqual({ text: '45', isUrl: false });
    });
  });

  describe('B5: FEMA Zone X 1 PCT FUTURE CONDITIONS & coastal Zone VE', () => {
    it('labels 1 PCT FUTURE CONDITIONS & Zone VE distinctly across saPlainLanguage, saDuckdb, and saFeatureFormat', () => {
      const fp = floodPlain('X', '1 PCT FUTURE CONDITIONS', 'F');
      expect(fp.level).toBe(1);
      expect(fp.short).toBe('Future 100-year floodplain');

      expect(rowAnswerFor('fema-nfhl-flood-zones', {
        floodZone: { zone: 'X', subtype: '1 PCT FUTURE CONDITIONS', highRisk: false }
      })).toBe('Zone X · future 100-year floodplain');

      expect(rowAnswerFor('fema-nfhl-flood-zones', {
        floodZone: { zone: 'X', subtype: '0.2 PCT ANNUAL CHANCE FLOOD HAZARD', highRisk: false }
      })).toBe('Zone X · 500-year floodplain');

      expect(rowAnswerFor('fema-nfhl-flood-zones', {
        floodZone: { zone: 'AE', subtype: 'FLOODWAY', highRisk: true }
      })).toBe('Zone AE · floodway');

      expect(pickFeatureTitle({ FLD_ZONE: 'X', ZONE_SUBTY: '1 PCT FUTURE CONDITIONS', SFHA_TF: 'F' }))
        .toBe('Future 100-year floodplain · Zone X');
      expect(pickFeatureTitle({ FLD_ZONE: 'X', ZONE_SUBTY: '1 PCT DEPTH LESS THAN 1 FOOT', SFHA_TF: 'F' }))
        .toBe('Shallow 1% flood hazard (<1 ft) · Zone X');
      expect(pickFeatureTitle({ FLD_ZONE: 'VE', ZONE_SUBTY: '', SFHA_TF: 'T' }))
        .toBe('Coastal wave hazard (very high risk) · Zone VE');
    });
  });

  describe('B6: SNAP & Farmers Market classification', () => {
    it('excludes Not Reported rows from SNAP count and excludes Sprouts supermarket from farmers markets', () => {
      const rows = [
        {
          source_dataset: 'USDA SNAP Retailer',
          name: 'H-E-B #1',
          store_type: 'Supermarket',
          snap_authorized: 'Yes',
          bbox: { xmin: -97.497, xmax: -97.497, ymin: 25.902, ymax: 25.902 }
        },
        {
          source_dataset: 'USDA SNAP Retailer',
          name: 'Sprouts Farmers Market 161',
          store_type: 'Supermarket',
          snap_authorized: 'Yes',
          bbox: { xmin: -97.498, xmax: -97.498, ymin: 25.903, ymax: 25.903 }
        },
        {
          source_dataset: 'USDA Farmers Market',
          name: 'Brownsville Farmers Market',
          store_type: '',
          snap_authorized: 'Not Reported',
          bbox: { xmin: -97.49, xmax: -97.49, ymin: 25.91, ymax: 25.91 }
        }
      ];
      const res = summarizeSnapMarketRows(rows, -97.497, 25.902);
      expect(res.snapWithin2Mi).toBe(2);
      expect(res.farmersMarkets).toHaveLength(1);
      expect(res.farmersMarkets[0].name).toBe('Brownsville Farmers Market');
    });
  });

  describe('B4, B10, P0-9: Crime & Safety partial-year UCR and clean report text', () => {
    it('renders municipal crime charts with partial-year caveat and no ZIP truncation', async () => {
      const model = buildReportModel({
        location: { label: 'Port Isabel', lat: 26.0778, lon: -97.2072 },
        briefing: {
          coverage: 'suburban',
          zip: null,
          zoning: { base: 'C-2', zoning: 'C-2', baseDescription: 'General Commercial' },
          floodZone: { zone: 'VE', subtype: '', highRisk: true }
        },
        templateId: 'crime-safety',
        extras: {
          municipalCrime: {
            municipality: 'Port Isabel',
            jurisdictionType: 'Municipality',
            isUnincorporated: false,
            isSanAntonio: false,
            agencyName: 'PORT ISABEL PD',
            agencyLabel: 'Port Isabel PD',
            year: 2025,
            population: 5100,
            offenses: 5,
            ratePer100k: 98.0,
            clearances: 1,
            clearancePct: 20,
            arrests: 1,
            monthsReported: 5,
            tcoleStops: 120,
            reportingStatus: 'Partial DPS UCR (5 mo)',
            offenseItems: [{ label: 'Larceny / Theft', n: 3 }],
            offenseOther: 2
          },
          sapdOffenses: {
            zip: '78578',
            total: 420,
            windowLabel: '2023–2026 · ZIP 78578',
            items: [{ label: 'Theft', n: 150 }],
            other: 270
          },
          bcso30d: { total1Mi: 4, totalQuarterMi: 1, windowLabel: 'rolling 30 days · 1 mi', items: [], other: 0 },
          severeCrashes: { totalHalfMi: 2, fatal: 0, serious: 2, pedOrBike: 0, topRoads: [], otherRoads: 0 }
        }
      });

      const pdfBlob = await buildPdfBlob(model, { snapshot3d: null, contextMap: null });
      expect(pdfBlob.size).toBeGreaterThan(2000);

      const pptxBlob = await buildPptxBlob(model, { snapshot3d: null, contextMap: null });
      expect(pptxBlob.size).toBeGreaterThan(5000);
      const JSZip = (await import('jszip')).default;
      const zip = await JSZip.loadAsync(await pptxBlob.arrayBuffer());
      let allSlideXml = '';
      for (const name of Object.keys(zip.files)) {
        if (name.startsWith('ppt/slides/slide') && name.endsWith('.xml')) {
          allSlideXml += await zip.files[name].async('string');
        }
      }
      expect(allSlideXml).not.toContain('ZIP Not m');
      expect(allSlideXml).toContain('Port Isabel 2025 Crime Profile');
      expect(allSlideXml).toContain('5 mo partial');
    });
  });

  describe('P0-1: Tainted canvas recovery allocates a fresh canvas', () => {
    it('recovers from SecurityError on canvas.toDataURL using a fresh clean canvas', async () => {
      const canvases = [];
      const origCreate = document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation(tag => {
        const el = origCreate(tag);
        if (tag === 'canvas') {
          const idx = canvases.length;
          canvases.push(el);
          el.getContext = () => ({
            fillStyle: '',
            strokeStyle: '',
            lineWidth: 1,
            font: '',
            textAlign: 'left',
            textBaseline: 'alphabetic',
            shadowColor: '',
            shadowBlur: 0,
            shadowOffsetY: 0,
            fillRect: () => {},
            strokeRect: () => {},
            beginPath: () => {},
            moveTo: () => {},
            lineTo: () => {},
            arc: () => {},
            arcTo: () => {},
            quadraticCurveTo: () => {},
            closePath: () => {},
            fill: () => {},
            stroke: () => {},
            save: () => {},
            restore: () => {},
            setLineDash: () => {},
            fillText: () => {},
            measureText: t => ({ width: String(t).length * 7 }),
            drawImage: () => {}
          });
          el.toDataURL = () => {
            if (idx === 0) {
              throw new DOMException('Tainted canvases may not be exported.', 'SecurityError');
            }
            return 'data:image/png;base64,CLEAN_FALLBACK';
          };
        }
        return el;
      });
      const origImage = globalThis.Image;
      globalThis.Image = class FakeImage {
        set src(_) {
          setTimeout(() => this.onerror?.(), 0);
        }
      };
      try {
        const plot = await renderContextMapPlot({ lat: 26.0778, lon: -97.2072, label: 'Point Isabel Lighthouse' });
        expect(canvases.length).toBe(2);
        expect(plot.usedFallback).toBe(true);
        expect(plot.dataUrl).toBe('data:image/png;base64,CLEAN_FALLBACK');
      }
      finally {
        globalThis.Image = origImage;
      }
    });
  });

  describe('P0-3: Out-of-Cameron ?at= & Photon city-centroid / label dedup', () => {
    it('returns kind out-of-bounds instead of falling through to place text', () => {
      expect(parseLocationQuery({ at: '40.7128,-74.0060', place: 'New York' })).toEqual({
        kind: 'out-of-bounds',
        rawAt: '40.7128,-74.0060',
        label: 'New York',
        lens: 'neighborhood'
      });
    });

    it('normalizes accented and punctuated queries per stac-gazetteer nfd-strip-marks-lower/1', () => {
      expect(normalizeGazetteerQuery('1001 E. Elízabeth St., Brownsville!')).toBe('1001 e elizabeth st brownsville');
      expect(normalizeGazetteerQuery("  McCoy's   Amigoland  ")).toBe("mccoy's amigoland");
    });

    it('returns empty hits with zero external API calls when gazetteer collection is unreachable', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false, status: 404 });
      const hits = await geocodeAddress('NonexistentPlace99999');
      expect(hits).toEqual([]);
      for (const [url] of fetchSpy.mock.calls) {
        expect(String(url)).not.toContain('geocode.arcgis.com');
        expect(String(url)).not.toContain('photon.komoot.io');
      }
    });
  });

  describe('P0-7: Schema.org bare ?query= alias in StacBrowser.parseQuery', () => {
    it('routes bare query param to state.query instead of localRequest', () => {
      const committed = [];
      const ctx = {
        historyMode: 'hash',
        stateQueryParameters: { query: null },
        $store: {
          commit: (type, payload) => committed.push({ type, payload })
        },
        switchLocale: vi.fn(),
        $router: { replace: vi.fn() }
      };
      StacBrowser.methods.parseQuery.call(ctx, { query: { query: 'zoning' }, hash: '' });
      expect(committed).toEqual([
        { type: 'setQueryParameter', payload: { type: 'state', key: 'query', value: 'zoning' } }
      ]);
    });
  });

  describe('P0-8: MapView rapid switch & mid-load unmount cleanup', () => {
    it('removes map if unmounted while createMap is awaiting', async () => {
      let resolveCreate;
      const fakeMap = { remove: vi.fn(), on: vi.fn(), isStyleLoaded: () => true };
      const ctx = {
        ...MapView.data(),
        $refs: { map: {} },
        stac: { id: 'a' },
        basemaps: [],
        _showSeq: 0,
        _showingStacLayer: false,
        _pendingReload: false,
        _unmounted: false,
        _pulseIntervals: new Set(),
        clearInspectedFeature: vi.fn(),
        _clearPulseIntervals: MapView.methods._clearPulseIntervals,
        createMap: vi.fn(() => new Promise(resolve => {
          resolveCreate = () => {
            ctx.map = fakeMap;
            resolve();
          };
        })),
        _addExpandControl: vi.fn(),
        addStacLayer: vi.fn()
      };
      const p = MapView.methods.showStacLayer.call(ctx);
      ctx._unmounted = true;
      resolveCreate();
      await p;
      expect(fakeMap.remove).toHaveBeenCalledTimes(1);
      expect(ctx.map).toBeNull();
      expect(ctx.addStacLayer).not.toHaveBeenCalled();
    });
  });

  describe('P0-10 & P1-2: coverage detection, municipal zoning, bytesByKey & zero-dep constants', () => {
    it('builds bytesByKey from Cameron entries and exposes numeric DEFAULT_BYTES', () => {
      expect(typeof DEFAULT_BYTES.buildings).toBe('number');
      expect(buildBytesByKey([
        { id: 'usa-structures-buildings', bytes: 20436337 },
        { id: 'cob-bmetro-stops', bytes: 33136 }
      ])).toEqual({
        buildings: 20436337,
        via: 33136
      });
    });

    it('does not misclassify Brownsville streets containing other municipality names', () => {
      const quietScene = { pins: [], buildings: [], target: { building: -1 }, stats: { buildings: 50 } };
      expect(detectCoverage(quietScene, '123 Port Isabel Rd, Brownsville')).toEqual({ coverage: 'county', city: null });
      expect(detectCoverage(quietScene, '456 Los Fresnos Dr, Brownsville')).toEqual({ coverage: 'county', city: null });
      expect(detectCoverage(quietScene, '100 Main St', { briefingCoverage: 'cosa' })).toEqual({ coverage: 'cosa', city: null });
      expect(detectCoverage(quietScene, 'Port Isabel, TX', { briefingCoverage: 'suburban' })).toEqual({ coverage: 'suburban', city: 'Port Isabel' });
    });

    it('formats municipal zoning with municipality label cleanly', () => {
      const parsed = zoningPlain('R-1', { baseDescription: 'Single Family', municipality: 'Harlingen' });
      expect(parsed.base.family).toBe('Harlingen');
      expect(parsed.base.meaning).toContain('Harlingen');
    });

    it('exports zero-dep SHARE_QUERY_KEYS and isInStLouisCity from saConstants', () => {
      expect(SHARE_QUERY_KEYS.has('at')).toBe(true);
      expect(isInStLouisCity(-90.1994, 38.6031)).toBe(true);
      expect(isInStLouisCity(-90.303, 38.6556)).toBe(true);
      expect(isInStLouisCity(-98.4861, 29.426)).toBe(false);
      expect(isInStLouisCity(-74.006, 40.7128)).toBe(false);
    });
  });

  describe('80-collection catalog wiring and real places', () => {
    it('wires every starterId and datasetCopy key to a real collection in index-fallback.json', () => {
      const idx = JSON.parse(readFileSync(resolve(process.cwd(), 'scripts/index-fallback.json'), 'utf8'));
      expect(idx.collection_count).toBe(80);
      expect(idx.collections).toHaveLength(80);
      expect(idx.subcatalogs).toHaveLength(10);

      const byId = new Map(idx.collections.map(c => [c.id, c]));
      for (const id of homeConfig.starterIds) {
        expect(byId.has(id), `starterId "${id}" missing from index-fallback.json`).toBe(true);
      }
      for (const id of Object.keys(homeConfig.datasetCopy)) {
        expect(byId.has(id), `datasetCopy "${id}" missing from index-fallback.json`).toBe(true);
      }

      // TEMPLATE_SOURCE_IDS (saReportEnrich.js report-builder templates),
      // NB_PATHS/DEFAULT_BYTES (saNeighborhood3d.js 3D voxel engine), and the
      // Cameron-specific broadband/colonia/zoning-by-municipality enrichment
      // they drive are NOT re-wired to St. Louis dataset ids in this
      // mechanical rebrand -- that's a separate, larger St. Louis data-wiring
      // pass (same bucket as the voxel hero/diorama art). They're left
      // pointed at the old 956maps ids on purpose; see AGENTS.md.
      expect(Object.keys(TEMPLATE_SOURCE_IDS).length).toBeGreaterThan(0);
      expect(Object.keys(NB_PATHS).length).toBeGreaterThan(0);
      expect(DEFAULT_BYTES.buildings).toBeGreaterThan(0);
    });

    it('derives FCC broadband percentages from raw BSL counts and maps NOAA SLR coastal inundation levels', () => {
      const hit = normalizeBroadbandHit({
        TotalBSLs: 100,
        ServedBSLs: 94,
        ServedBSLsFiber: 62,
        UniqueProviders: 4,
        UniqueProvidersFiber: 2
      });
      expect(hit).toEqual({
        totalBsls: 100,
        servedPct: 94,
        fiberPct: 62,
        providers: 4,
        fiberProviders: 2,
        tier: 'High Fiber'
      });
      expect(stormSurgePlain('+1 ft above MHHW (0.46 m NAVD88)').level).toBe(3);
      expect(stormSurgePlain('+6 ft above MHHW (1.99 m NAVD88)').level).toBe(2);
      expect(stormSurgePlain('+10 ft above MHHW (3.21 m NAVD88)').level).toBe(1);
    });

    it('bundles 10 neighborhoods, 10 landmarks, and 17 St. Louis city ZIPs in stl_places.json', () => {
      const places = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/stl_places.json'), 'utf8'));
      const neighborhoods = places.filter(p => p.k === 'neighborhood');
      const landmarks = places.filter(p => p.k === 'landmark');
      const zips = places.filter(p => p.k === 'zip');
      expect(neighborhoods).toHaveLength(10);
      expect(neighborhoods.some(n => n.id === 'soulard')).toBe(true);
      expect(landmarks).toHaveLength(10);
      expect(landmarks.some(l => l.id === 'gateway-arch')).toBe(true);
      expect(zips).toHaveLength(17);
      expect(zips.every(z => /^63\d{3}$/.test(z.n))).toBe(true);
    });

    // TODO(design-pass): scripts/stl_neighborhoods_summary.json is a real
    // but functional-placeholder data snapshot (see AGENTS.md); its
    // integrity is covered by scripts/verify-314maps.mjs and the build step,
    // not by hardcoded Cameron-place assertions here.

    it('loads a decodable St. Louis hero voxel scene with real downtown landmarks', () => {
      const voxel = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/stl_hero_voxel.json'), 'utf8'));
      const decoded = decodeScene(voxel);
      expect(decoded.W).toBe(144);
      expect(decoded.H).toBe(144);
      expect(decoded.landmarks.some(l => l.slug === 'gateway-arch')).toBe(true);
      expect(decoded.landmarks.some(l => l.slug === 'mississippi-river')).toBe(true);
      expect(decoded.ground.includes(4)).toBe(true);
      expect(decoded.ground.includes(5)).toBe(true);
    });
  });
});
