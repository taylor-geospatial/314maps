import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import homeConfig from '../../config/home.config.js';
import MapView from '../../src/components/MapView.vue';
import StacBrowser from '../../src/StacBrowser.vue';
import { SHARE_QUERY_KEYS, isInStLouisCity } from '../../src/utils/saConstants';
import { rowAnswerFor } from '../../src/utils/saDuckdb';
import { formatFieldValue, humanizeFieldName, pickFeatureTitle } from '../../src/utils/saFeatureFormat';
import { geocodeAddress, normalizeGazetteerQuery, searchLocalPlaces } from '../../src/utils/saGeocoder';
import { DEFAULT_BYTES, NB_PATHS, buildBytesByKey, detectCoverage } from '../../src/utils/saNeighborhood3d';
import { floodPlain, holcPlain, vacancyPlain, zoningPlain } from '../../src/utils/saPlainLanguage';
import {
  TEMPLATE_SOURCE_IDS,
  normalizeBroadbandHit,
  pointToWkbDistanceMiles4326,
  queryBroadband,
  summarizeFoodRetailRows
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
  describe('B1: queryBroadband via PMTiles point-in-polygon', () => {
    it('returns the containing ACS block group from PMTiles rather than the first bbox overlap', async () => {
      const mockQueryPoint = vi.fn().mockResolvedValue([
        {
          geoid: '295101097002',
          pct_no_internet: 31.2,
          pct_no_computer: 18.4,
          pct_hh_no_vehicle: 29.9,
          pct_work_from_home: 3.2
        }
      ]);
      const result = await queryBroadband(
        'https://data.source.coop/tge-labs/st-louis-open-data-mirror',
        new Map(),
        -90.211,
        38.6774,
        mockQueryPoint
      );
      expect(mockQueryPoint).toHaveBeenCalledWith(
        'https://data.source.coop/tge-labs/st-louis-open-data-mirror/demographics/acs-block-groups/acs-block-groups.pmtiles',
        -90.211,
        38.6774,
        { limit: 1, maxZoom: 14 }
      );
      expect(result).toEqual({
        geoid: '295101097002',
        pctNoInternet: 31.2,
        pctNoComputer: 18.4,
        pctNoVehicle: 29.9,
        pctWorkFromHome: 3.2,
        tier: 'Severe digital divide'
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

  describe('B5: city floodplain FLD_ZONE / FLOOD_TYPE combinations', () => {
    it('labels the city layer\'s own value combinations consistently across saPlainLanguage, saDuckdb, and saFeatureFormat', () => {
      // The city publishes the hazard text in FLD_ZONE and 100/500-year in FLOOD_TYPE.
      const fp = floodPlain('0.2 PCT ANNUAL CHANCE FLOOD HAZARD', '500 Year', 'F');
      expect(fp.level).toBe(1);
      expect(fp.short).toBe('500-year floodplain');

      expect(rowAnswerFor('floodplain', {
        floodZone: { zone: 'AE', subtype: '100 Year', highRisk: true }
      })).toBe('Zone AE · 100-year floodplain');

      expect(rowAnswerFor('floodplain', {
        floodZone: { zone: '0.2 PCT ANNUAL CHANCE FLOOD HAZARD', subtype: '500 Year', highRisk: false }
      })).toBe('Zone 0.2 PCT ANNUAL CHANCE FLOOD HAZARD · 500-year floodplain');

      expect(rowAnswerFor('floodplain', {
        floodZone: { zone: 'AE', subtype: 'FLOODWAY 100 Year', highRisk: true }
      })).toBe('Zone AE · floodway');

      expect(pickFeatureTitle({ FLD_ZONE: 'AE', FLOOD_TYPE: '100 Year', SFHA_TF: 'T' }))
        .toBe('100-year floodplain · Zone AE');
      expect(pickFeatureTitle({ FLD_ZONE: 'AE', FLOODWAY: 'FLOODWAY', FLOOD_TYPE: '100 Year', SFHA_TF: 'T' }))
        .toBe('Floodway (very high risk) · Zone AE');
      expect(pickFeatureTitle({ FLD_ZONE: 'X PROTECTED BY LEVEE', FLOOD_TYPE: '500 Year', SFHA_TF: 'F' }))
        .toBe('Behind a levee · X Protected By Levee');
    });
  });

  describe('B6: Overture food-retail classification', () => {
    it('counts only full groceries within half a mile and excludes restaurants entirely', () => {
      const rows = [
        {
          names: { primary: 'Culinaria' },
          basic_category: 'grocery_store',
          bbox: { xmin: -90.1996, xmax: -90.1996, ymin: 38.6274, ymax: 38.6274 }
        },
        {
          names: { primary: 'Corner Mart' },
          basic_category: 'convenience_store',
          bbox: { xmin: -90.2, xmax: -90.2, ymin: 38.628, ymax: 38.628 }
        },
        {
          names: { primary: 'Imo\'s Pizza' },
          basic_category: 'pizza_restaurant',
          bbox: { xmin: -90.1998, xmax: -90.1998, ymin: 38.6278, ymax: 38.6278 }
        }
      ];
      const res = summarizeFoodRetailRows(rows, -90.1994, 38.627);
      // The convenience store is food retail but not a full grocery; the pizza
      // restaurant is not food retail at all.
      expect(res.groceryWithinHalfMi).toBe(1);
      expect(res.groceries).toHaveLength(1);
      expect(res.groceries[0].name).toBe('Culinaria');
      expect(res.nearestRetailers.some(r => /Imo/.test(r.name))).toBe(false);
    });
  });

  describe('B4, B10, P0-9: Crime & Safety report charts and clean report text', () => {
    it('renders SLMPD crime charts with the incident window and no truncated field labels', async () => {
      const model = buildReportModel({
        location: { label: 'College Hill', lat: 38.6774, lon: -90.211 },
        briefing: {
          coverage: 'city',
          municipality: 'City of St. Louis',
          zip: null,
          neighborhoods: [{ name: 'College Hill', type: 'Neighborhood' }],
          zoning: { base: 'B', zoning: 'B' },
          floodZone: { zone: 'AE', subtype: '100 Year', highRisk: true }
        },
        templateId: 'crime-safety',
        extras: {
          cityCrime: {
            scope: 'College Hill, St. Louis',
            agencyLabel: 'St. Louis Metropolitan Police Department (SLMPD)',
            radiusMiles: 0.5,
            windowMonths: 12,
            total: 39,
            violent: 12,
            property: 18,
            society: 9,
            firearmInvolved: 5,
            district: '6',
            neighborhood: 'College Hill',
            offenseItems: [{ label: 'Weapons violation', n: 11 }],
            offenseOther: 28
          },
          policeDistrict: { district: '6', agency: 'SLMPD', patrolRole: 'SLMPD District 6', isPrimary: true },
          crimeOffenses: {
            scope: '\u00bd mi radius',
            total: 147,
            windowLabel: '2023\u20132026 \u00b7 \u00bd mi radius',
            items: [{ label: 'Theft from vehicle', n: 40 }],
            other: 107,
            byAgainst: { Property: 90, Person: 40, Society: 17 }
          },
          csb311: {
            radiusMiles: 0.25,
            windowMonths: 12,
            total: 67,
            open: 11,
            medianDaysToClose: 18.2,
            windowLabel: 'last 12 months \u00b7 \u00bc mi',
            items: [{ label: 'Block of streetlights out', n: 8 }],
            other: 59
          },
          tornado2025: {
            radiusMiles: 0.5,
            total: 2,
            worstEfScale: 'EF1',
            maxWindMph: 95,
            items: [{ label: 'EF0', n: 1 }, { label: 'EF1', n: 1 }],
            other: 0,
            nearest: { efScale: 'EF1', damage: 'Warehouse Building', degreeOfDamage: 'Roof loss', windMph: 95, miles: 0.18 }
          },
          nearestSiren: {
            name: 'WPS-2800-7',
            address: '5600 Prescott Avenue',
            model: 'WPS-2800-7',
            working: true,
            lastTested: '2026-10-01',
            miles: 0.3
          },
          vacancyArea: { radiusMiles: 0.25, total: 19, vacantBuildings: 5, condemned: 0, lraOwned: 3, items: [], other: 0, worst: null },
          landBank: { radiusMiles: 0.25, total: 5, sideLotEligible: 2, nearest: [] }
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
      expect(allSlideXml).toContain('SLMPD Incident Profile');
      expect(allSlideXml).toContain('College Hill');
      expect(allSlideXml).toContain('firearm-involved');
    });
  });

  describe('Export silent-zeros guard: Building Permits wiring & unavailable-section labeling', () => {
    // 4100 Delmar-shaped fixture: a busy corridor where the Activity fetch for
    // Crime Incidents failed (net::ERR_ABORTED, after the one retry saNeighborhood3d.js
    // now attempts). The export must show a real nonzero 311/permits count and must
    // label Crime Incidents "unavailable", never a confident zero.
    const overviewModel = buildReportModel({
      location: { label: '4100 Delmar', lat: 38.6361, lon: -90.2412 },
      briefing: {
        coverage: 'city',
        municipality: 'City of St. Louis',
        zip: '63108',
        neighborhoods: [{ name: 'Central West End', type: 'Neighborhood' }],
        zoning: { base: 'I', zoning: 'I' },
        nearby311: {
          total: 42,
          open: 9,
          radiusM: 150,
          windowMonths: 12,
          items: [{ label: 'Graffiti on public property', n: 15 }],
          other: 27
        },
        permits: { count: 8, radiusM: 150, fromYear: 2024, toYear: 2025, recentKind: 'electrical', recentYear: 2025 },
        // The fetch for this section failed (post-retry) -- null, not a count.
        recentCrime: null
      },
      templateId: 'overview'
    });

    it('builds a model where a real count and an unavailable section coexist correctly', () => {
      expect(overviewModel.activity.calls311.total).toBe(42);
      expect(overviewModel.activity.calls311.unavailable).toBe(false);
      expect(overviewModel.activity.permits.total).toBe(8);
      expect(overviewModel.activity.permits.unavailable).toBe(false);
      expect(overviewModel.activity.police.unavailable).toBe(true);
      expect(overviewModel.activity.police.total).toBe(0);
    });

    it('PPTX text shows the real 311 and permits counts and labels crime data unavailable, never 0', async () => {
      const pptxBlob = await buildPptxBlob(overviewModel, { snapshot3d: null, contextMap: null });
      const JSZip = (await import('jszip')).default;
      const zip = await JSZip.loadAsync(await pptxBlob.arrayBuffer());
      let allSlideXml = '';
      for (const name of Object.keys(zip.files)) {
        if (name.startsWith('ppt/slides/slide') && name.endsWith('.xml')) {
          allSlideXml += await zip.files[name].async('string');
        }
      }
      expect(allSlideXml).toContain('42');
      expect(allSlideXml).toContain('8');
      expect(allSlideXml).toContain('Building Permits');
      expect(allSlideXml).toContain('Data unavailable at export time');
    });

    it('PDF renders without error for the same mixed real/unavailable activity data', async () => {
      const pdfBlob = await buildPdfBlob(overviewModel, { snapshot3d: null, contextMap: null });
      expect(pdfBlob.size).toBeGreaterThan(2000);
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
    it('builds bytesByKey from St. Louis entries and exposes numeric DEFAULT_BYTES', () => {
      expect(typeof DEFAULT_BYTES.buildings).toBe('number');
      expect(buildBytesByKey([
        { id: 'overture-buildings', bytes: 27246275 },
        { id: 'csb-311-requests', bytes: 83652949 }
      ])).toEqual({
        buildings: 27246275,
        calls311: 83652949
      });
    });

    it('does not misclassify city streets that contain a county municipality name', () => {
      const quietScene = { pins: [], buildings: [], target: { building: -1 }, stats: { buildings: 50 } };
      // "Clayton Ave" and "Kirkwood Rd" are city streets, not the municipalities.
      expect(detectCoverage(quietScene, '4100 Clayton Ave, St. Louis')).toEqual({ coverage: 'region', city: null });
      expect(detectCoverage(quietScene, '200 Kirkwood Rd, St. Louis')).toEqual({ coverage: 'region', city: null });
      expect(detectCoverage(quietScene, '100 Main St', { briefingCoverage: 'city' })).toEqual({ coverage: 'city', city: null });
      expect(detectCoverage(quietScene, 'Clayton, MO', { briefingCoverage: 'municipal' })).toEqual({ coverage: 'suburban', city: 'Clayton' });
    });

    it('formats county municipal zoning with the municipality label cleanly', () => {
      const parsed = zoningPlain('R-3', { baseDescription: 'Single Family', municipality: 'Clayton' });
      expect(parsed.base.family).toBe('Clayton');
      expect(parsed.base.meaning).toContain('Clayton');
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

      // TEMPLATE_SOURCE_IDS (saReportEnrich.js report-builder templates) and
      // NB_PATHS (saNeighborhood3d.js 3D voxel engine) are now wired to real
      // St. Louis collection ids, so every id they name must exist in the
      // published index.
      for (const [tplId, ids] of Object.entries(TEMPLATE_SOURCE_IDS)) {
        for (const id of ids) {
          expect(byId.has(id), `${tplId} source "${id}" missing from index-fallback.json`).toBe(true);
        }
      }
      const NB_ID_FOR_PATH = {
        buildings: 'overture-buildings',
        parcels: 'parcels',
        flood: 'floodplain',
        water: 'overture-water',
        parks: 'parks',
        vacancy: 'vacancy-composite',
        calls311: 'csb-311-requests',
        crime: 'crime'
      };
      for (const key of Object.keys(NB_PATHS)) {
        const id = NB_ID_FOR_PATH[key];
        expect(id, `NB_PATHS key "${key}" has no expected collection id`).toBeTruthy();
        expect(byId.has(id), `NB_PATHS "${key}" -> "${id}" missing from index-fallback.json`).toBe(true);
        // The relative path must name the same collection as the id.
        expect(NB_PATHS[key]).toContain(`/${id}/${id}.parquet`);
      }
      expect(DEFAULT_BYTES.buildings).toBeGreaterThan(0);
    });

    it('tiers ACS household connectivity and scales the vacancy & redlining risk meters', () => {
      const hit = normalizeBroadbandHit({
        geoid: '295101255002',
        pct_no_internet: 21.4,
        pct_no_computer: 12.2,
        pct_hh_no_vehicle: 31.5,
        pct_work_from_home: 14.8
      });
      expect(hit).toEqual({
        geoid: '295101255002',
        pctNoInternet: 21.4,
        pctNoComputer: 12.2,
        pctNoVehicle: 31.5,
        pctWorkFromHome: 14.8,
        tier: 'High share offline'
      });
      expect(vacancyPlain({ count: 0, radiusM: 150 }).level).toBe(0);
      expect(vacancyPlain({ count: 19, vacantBuildings: 5, radiusM: 150 }).level).toBe(3);
      expect(holcPlain({ grade: 'D', category: 'Hazardous' }).level).toBe(3);
      expect(holcPlain({ grade: 'A' }).level).toBe(0);
      expect(holcPlain(null).level).toBeNull();
    });

    it('bundles all 88 neighborhoods, all 14 wards, 47 landmarks, and 17 St. Louis city ZIPs in stl_places.json', () => {
      const places = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/stl_places.json'), 'utf8'));
      const neighborhoods = places.filter(p => p.k === 'neighborhood');
      const wards = places.filter(p => p.k === 'ward');
      const landmarks = places.filter(p => p.k === 'landmark');
      const zips = places.filter(p => p.k === 'zip');
      const REGION_BBOX = [-90.75, 38.35, -89.95, 38.95];

      expect(neighborhoods).toHaveLength(88);
      expect(neighborhoods.some(n => n.id === 'soulard')).toBe(true);
      expect(wards).toHaveLength(14);
      expect(wards.every(w => /^Ward (?:1[0-4]|[1-9])$/.test(w.n))).toBe(true);
      expect(landmarks).toHaveLength(47);
      expect(landmarks.some(l => l.id === 'gateway-arch')).toBe(true);
      expect(landmarks.some(l => l.id === 'forest-park')).toBe(true);
      expect(landmarks.some(l => l.id === 'citypark')).toBe(true);
      expect(zips).toHaveLength(17);
      expect(zips.every(z => /^63\d{3}$/.test(z.n))).toBe(true);

      // Every place's id is unique, and every centroid/bbox sits inside the
      // city/region bbox and is internally consistent (centroid inside its
      // own bbox) -- a cheap guard against a bad parquet-derived row.
      const ids = places.map(p => p.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const p of places) {
        const [lon, lat] = p.c;
        const [minx, miny, maxx, maxy] = p.b;
        expect(lon).toBeGreaterThanOrEqual(REGION_BBOX[0]);
        expect(lon).toBeLessThanOrEqual(REGION_BBOX[2]);
        expect(lat).toBeGreaterThanOrEqual(REGION_BBOX[1]);
        expect(lat).toBeLessThanOrEqual(REGION_BBOX[3]);
        expect(lon).toBeGreaterThanOrEqual(minx);
        expect(lon).toBeLessThanOrEqual(maxx);
        expect(lat).toBeGreaterThanOrEqual(miny);
        expect(lat).toBeLessThanOrEqual(maxy);
      }

      // File stays well under the 50KB budget for an inlined local index.
      const bytes = Buffer.byteLength(readFileSync(resolve(process.cwd(), 'public/data/stl_places.json')));
      expect(bytes).toBeLessThan(50 * 1024);
    });

    it('resolves the local tier-0 places index for a sample of real St. Louis queries', () => {
      const places = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/stl_places.json'), 'utf8'));
      const cases = [
        ['arch', 'gateway-arch'],
        ['zoo', 'saint-louis-zoo'],
        ['botanical garden', 'missouri-botanical-garden'],
        ['soulard market', 'soulard-market'],
        ['the grove', 'the-grove'],
        ['cwe', 'central-west-end'],
        ['63110', '63110'],
        ['ward 8', 'ward-8'],
        ['forest park', 'forest-park'],
        ['city museum', 'city-museum'],
        ['union station', 'union-station'],
        ['city hall', 'city-hall'],
        ['busch stadium', 'busch-stadium'],
        ['old courthouse', 'old-courthouse'],
        ['fox theatre', 'fox-theatre'],
        ['enterprise center', 'enterprise-center'],
        ['citypark', 'citypark'],
        ['powell hall', 'powell-hall'],
        ['cathedral basilica', 'cathedral-basilica'],
        ['old cathedral', 'old-cathedral'],
        ['harris-stowe', 'harris-stowe-state-university'],
        ['cortex', 'cortex'],
        ["laclede's landing", 'lacledes-landing'],
        ['kiener plaza', 'kiener-plaza'],
        ['ballpark village', 'ballpark-village']
      ];
      for (const [query, expectedId] of cases) {
        const hits = searchLocalPlaces(places, query, 5);
        expect(hits.some(h => h.id === expectedId), `"${query}" should surface "${expectedId}", got [${hits.map(h => h.id).join(', ')}]`).toBe(true);
      }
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
