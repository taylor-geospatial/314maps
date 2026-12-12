import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SaNeighborhood3d from '../../src/components/SaNeighborhood3d.vue';
import {
  F_HIGH,
  G_BRIDGE,
  G_LOT,
  G_PARK,
  G_PLAZA,
  G_STREET,
  G_VACANT,
  G_WATER,
  binActivityPins,
  buildReadyPayload,
  describeNeighborhoodEntity,
  detectCoverage,
  fillPolygon,
  formatBuildingSelection,
  makeMetricToGrid,
  makeFrame,
  parseWKB,
  pickHalfSize,
  sceneForLens,
  summarizeScene,
  toLegacyDioramaJSON,
  voxelizeNeighborhood
} from '../../src/utils/saNeighborhood3d';
import { projectPoint } from '../../src/utils/saProjections';
import { decodeScene } from '../../src/utils/saVoxelRenderer';

function encodePolygonWKB(rings, { le = true, hasZ = false, srid = null } = {}) {
  const dims = hasZ ? 3 : 2;
  let totalPts = 0;
  for (const r of rings) totalPts += r.length;
  const headerLen = 1 + 4 + (srid !== null ? 4 : 0) + 4;
  const buf = new ArrayBuffer(headerLen + rings.length * 4 + totalPts * dims * 8);
  const dv = new DataView(buf);
  let o = 0;
  dv.setUint8(o, le ? 1 : 0); o += 1;
  let type = 3;
  if (hasZ && srid !== null) type |= 0x80000000;
  else if (hasZ) type += 1000;
  if (srid !== null) type |= 0x20000000;
  dv.setUint32(o, type, le); o += 4;
  if (srid !== null) {
    dv.setUint32(o, srid, le); o += 4;
  }
  dv.setUint32(o, rings.length, le); o += 4;
  for (const ring of rings) {
    dv.setUint32(o, ring.length, le); o += 4;
    for (const pt of ring) {
      dv.setFloat64(o, pt[0], le); o += 8;
      dv.setFloat64(o, pt[1], le); o += 8;
      if (hasZ) {
        dv.setFloat64(o, pt[2] || 0, le); o += 8;
      }
    }
  }
  return new Uint8Array(buf);
}

function encodeMultiPolygonWKB(polys, opts = {}) {
  const le = opts.le !== false;
  const parts = polys.map(rings => encodePolygonWKB(rings, opts));
  const total = 1 + 4 + 4 + parts.reduce((s, p) => s + p.byteLength, 0);
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint8(0, le ? 1 : 0);
  dv.setUint32(1, 6, le);
  dv.setUint32(5, parts.length, le);
  let o = 9;
  for (const p of parts) {
    out.set(p, o);
    o += p.byteLength;
  }
  return out;
}

describe('saNeighborhood3d engine', () => {
  describe('parseWKB', () => {
    const sq = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];
    const hole = [[3, 3], [7, 3], [7, 7], [3, 7], [3, 3]];

    it('decodes little-endian and big-endian polygons with holes', () => {
      for (const le of [true, false]) {
        const wkb = encodePolygonWKB([sq, hole], { le });
        const polys = parseWKB(wkb);
        expect(polys).toHaveLength(1);
        expect(polys[0]).toHaveLength(2);
        expect(Array.from(polys[0][0].slice(0, 6))).toEqual([0, 0, 10, 0, 10, 10]);
        expect(Array.from(polys[0][1].slice(0, 4))).toEqual([3, 3, 7, 3]);
      }
    });

    it('decodes ISO Z (1003), EWKB Z+SRID, and MultiPolygon', () => {
      const zPoly = encodePolygonWKB([sq.map(([x, y]) => [x, y, 42])], { hasZ: true });
      expect(parseWKB(zPoly)[0][0][2]).toBe(10);

      const ewkb = encodePolygonWKB([sq.map(([x, y]) => [x, y, 99])], { hasZ: true, srid: 4326 });
      expect(parseWKB(ewkb)[0][0][4]).toBe(10);

      const multi = encodeMultiPolygonWKB([[sq], [hole]]);
      expect(parseWKB(multi)).toHaveLength(2);
    });
  });

  describe('fillPolygon', () => {
    it('fills a square, polygon with hole, concave L-shape, sub-cell, and clipped huge polygon', () => {
      const sq = [new Float64Array([2, 2, 6, 2, 6, 6, 2, 6, 2, 2])];
      const cellsSq = [];
      expect(fillPolygon(sq, 20, 20, i => cellsSq.push(i))).toBe(16);

      const outer = new Float64Array([2, 2, 8, 2, 8, 8, 2, 8, 2, 2]);
      const inner = new Float64Array([4, 4, 6, 4, 6, 6, 4, 6, 4, 4]);
      expect(fillPolygon([outer, inner], 20, 20, () => {})).toBe(32);

      const lShape = [new Float64Array([0, 0, 4, 0, 4, 2, 2, 2, 2, 4, 0, 4, 0, 0])];
      expect(fillPolygon(lShape, 20, 20, () => {})).toBe(12);

      const tiny = [new Float64Array([0.05, 0.05, 0.3, 0.05, 0.2, 0.3, 0.05, 0.05])];
      expect(fillPolygon(tiny, 20, 20, () => {})).toBe(0);

      const huge = [new Float64Array([-5000, -5000, 5000, -5000, 5000, 5000, -5000, 5000, -5000, -5000])];
      expect(fillPolygon(huge, 10, 10, () => {})).toBe(100);
    });
  });

  describe('pickHalfSize', () => {
    it('selects 400m / 500m / 600m from built footprint coverage thresholds', () => {
      const lon = -90.1994;
      const lat = 38.627;
      const dense = [{ cx: lon, cy: lat, r: { sqft: 2700000 } }];
      expect(pickHalfSize(dense, lon, lat).halfM).toBe(400);

      const mid = [{ cx: lon, cy: lat, r: { sqft: 1615000 } }];
      expect(pickHalfSize(mid, lon, lat).halfM).toBe(500);

      const sparse = [{ cx: lon, cy: lat, r: { sqft: 320000 } }];
      expect(pickHalfSize(sparse, lon, lat).halfM).toBe(600);
    });
  });

  describe('makeMetricToGrid (EPSG:26915) accuracy', () => {
    it('round-trips EPSG:26915 coordinates to grid with < 0.5 m error across St. Louis', () => {
      const centers = [
        [-90.1994, 38.627],  // Downtown
        [-90.211, 38.6774],  // North City (College Hill)
        [-90.29, 38.59]      // Southwest (Southampton)
      ];
      for (const [lon, lat] of centers) {
        const frame = makeFrame(lon, lat, 500);
        const toGrid = makeMetricToGrid(frame);
        const offsets = [[0, 0], [0.003, 0.002], [-0.003, -0.0025]];
        for (const [dLon, dLat] of offsets) {
          const p = projectPoint(lon + dLon, lat + dLat);
          const [gx, gy] = toGrid(p.x26915, p.y26915);
          const errCells = Math.hypot(gx - frame.gx(lon + dLon), gy - frame.gy(lat + dLat));
          expect(errCells * frame.cell).toBeLessThan(0.5);
        }
      }
    });
  });

  describe('voxelizeNeighborhood, sceneForLens, activity bins & legacy decode', () => {
    const centerLon = -90.1994;
    const centerLat = 38.627;

    function boxRing(lon, lat, dLon, dLat) {
      return [[lon - dLon, lat - dLat], [lon + dLon, lat - dLat], [lon + dLon, lat + dLat], [lon - dLon, lat + dLat], [lon - dLon, lat - dLat]];
    }

    function buildFixtureScene() {
      const pTarget = projectPoint(centerLon, centerLat);
      const rows = {
        // Overture buildings: subtype / class / height / num_floors
        buildings: [
          {
            id: 'b-city-hall',
            occ: 'commercial',
            prim: 'retail',
            addr: '',
            h: 10,
            floors: null,
            wkb: encodePolygonWKB([boxRing(centerLon, centerLat, 0.00025, 0.0002)])
          },
          {
            id: 'b-house-no-height',
            occ: 'residential',
            prim: 'house',
            addr: '',
            h: null,
            floors: null,
            wkb: encodePolygonWKB([boxRing(centerLon + 0.001, centerLat, 0.00012, 0.00012)])
          },
          {
            id: 'b-civic-tower',
            occ: 'civic',
            prim: 'government',
            addr: '',
            h: 15,
            floors: null,
            wkb: encodePolygonWKB([boxRing(centerLon - 0.0012, centerLat - 0.0008, 0.0006, 0.0005)])
          }
        ],
        // City parcels: zoning letter + vacant-lot flag drive the ground classes
        parcels: [
          { lu: 'Commercial', wkb: encodePolygonWKB([boxRing(centerLon, centerLat, 0.0005, 0.0005)]) },
          { lu: 'Residential', wkb: encodePolygonWKB([boxRing(centerLon + 0.001, centerLat, 0.0004, 0.0004)]) },
          { lu: 'Vacant', wkb: encodePolygonWKB([boxRing(centerLon - 0.002, centerLat + 0.002, 0.0004, 0.0004)]) }
        ],
        parks: [
          {
            TEXT_: 'Lucas Park',
            NEW_CLASS: 'Neighborhood Park',
            polys: [[new Float64Array(boxRing(centerLon + 0.002, centerLat + 0.001, 0.0003, 0.0003).flat())]]
          }
        ],
        water: [
          {
            names: 'Mill Creek',
            subtype: 'river',
            lines: [new Float64Array([centerLon - 0.003, centerLat - 0.0015, centerLon + 0.003, centerLat - 0.0015])]
          }
        ],
        // City floodplain layer: FLD_ZONE + FLOOD_TYPE + FLOODWAY + SFHA_TF
        flood: [
          {
            FLD_ZONE: 'AE',
            SFHA_TF: 'T',
            FLOOD_TYPE: '100 Year',
            FLOODWAY: '',
            polys: [[new Float64Array(boxRing(centerLon + 0.001, centerLat, 0.00035, 0.00035).flat())]]
          },
          {
            FLD_ZONE: '0.2 PCT ANNUAL CHANCE FLOOD HAZARD',
            SFHA_TF: 'F',
            FLOOD_TYPE: '500 Year',
            FLOODWAY: '',
            polys: [[new Float64Array(boxRing(centerLon - 0.002, centerLat - 0.002, 0.00035, 0.00035).flat())]]
          }
        ],
        calls311: [
          { PLAIN_ENGLISH_NAME_FOR_PROBLEMCODE: 'Graffiti on public property', x: pTarget.x26915 + 100, y: pTarget.y26915 + 100 },
          { PLAIN_ENGLISH_NAME_FOR_PROBLEMCODE: 'Graffiti on public property', x: pTarget.x26915 + 120, y: pTarget.y26915 + 110 },
          { PLAIN_ENGLISH_NAME_FOR_PROBLEMCODE: 'Pothole in a residential street', x: pTarget.x26915 - 200, y: pTarget.y26915 + 50 }
        ],
        crime: [
          { NIBRSCategory: 'Simple Assault', x: pTarget.x26915 + 50, y: pTarget.y26915 - 80 },
          { NIBRSCategory: 'Motor Vehicle Theft', x: pTarget.x26915 - 90, y: pTarget.y26915 - 90 }
        ]
      };
      return voxelizeNeighborhood(rows, {
        lon: centerLon,
        lat: centerLat,
        projMetric: (lo, la) => {
          const p = projectPoint(lo, la);
          return [p.x26915, p.y26915];
        },
        landmarks: [
          { name: 'City Hall', lon: centerLon, lat: centerLat, height_ft: 34 },
          { name: 'Civil Courts Building', lon: centerLon - 0.0012, lat: centerLat - 0.0008, height_ft: 424 }
        ]
      });
    }

    it('voxelizes buildings, ground classes, missing height fallback, and 22m landmark capping', () => {
      const scene = buildFixtureScene();
      expect(scene.W).toBe(160);
      expect(scene.H).toBe(160);
      expect(scene.buildings).toHaveLength(3);
      expect(scene.target.building).toBe(0);
      expect(scene.buildings[0].name).toBe('City Hall');

      // Overture `class: house` with no height and no num_floors falls back to 5 m.
      const home = scene.buildings[1];
      expect(home.hM).toBe(5);
      expect(home.hEst).toBe(true);
      expect(home.flood).toBe(F_HIGH);
      const sel = formatBuildingSelection(home);
      expect(sel.heightEstimated).toBe(true);
      expect(sel.heightFt).toBe(16);
      expect(sel.floodZone).toBe('high');
      expect(sel.primOcc).toBe('House');

      const tip = describeNeighborhoodEntity(scene, 2);
      expect(tip.stat).toBe('~16 ft est.');

      const tower = scene.buildings[2];
      expect(tower.name).toBe('Civil Courts Building');
      const towerZs = new Set();
      for (let i = 0; i < scene.bIdx.length; i++) {
        if (scene.bIdx[i] === 2) towerZs.add(scene.topZ[i]);
      }
      expect(Math.min(...towerZs)).toBeLessThan(10);
      expect(Math.max(...towerZs)).toBeGreaterThan(30);

      const gSet = new Set(scene.ground);
      expect(gSet.has(G_STREET)).toBe(true);
      expect(gSet.has(G_PLAZA)).toBe(true);
      expect(gSet.has(G_LOT)).toBe(true);
      expect(gSet.has(G_PARK)).toBe(true);
      expect(gSet.has(G_VACANT)).toBe(true);
      expect(gSet.has(G_WATER) || gSet.has(G_BRIDGE)).toBe(true);
    });

    it('maps all 3 lenses in sceneForLens without mutating base scene', () => {
      const scene = buildFixtureScene();

      const nb = sceneForLens(scene, 'neighborhood');
      const fl = sceneForLens(scene, 'flood');
      const ac = sceneForLens(scene, 'activity');

      const targetCell = scene.bIdx.indexOf(0);
      expect(nb.cols[targetCell][0][2]).toBe(18);
      expect(fl.cols[targetCell][0][2]).toBe(18);
      expect(ac.cols[targetCell][0][2]).toBe(18);

      const homeCell = scene.bIdx.indexOf(1);
      expect(nb.cols[homeCell][0][2]).toBe(1);
      expect(fl.cols[homeCell][0][2]).toBe(15);
      expect(ac.cols[homeCell][0][2]).toBe(17);

      const civicCell = scene.bIdx.indexOf(2);
      expect(nb.cols[civicCell][0][2]).toBe(13);
      expect(fl.cols[civicCell][0][2]).toBe(17);

      expect(fl.ground.includes(9)).toBe(true);
      expect(fl.ground.includes(10)).toBe(true);
      expect(nb.ground.includes(9)).toBe(false);
    });

    it('bins activity pins and filters highlight by kind alias and category', () => {
      const scene = buildFixtureScene();
      const allCols = binActivityPins(scene);
      expect(allCols.length).toBeGreaterThanOrEqual(4);

      const hlCrime = binActivityPins(scene, { highlight: { kind: 'police', category: 'Simple Assault' } });
      expect(hlCrime.filter(c => c.highlighted)).toHaveLength(1);
      expect(hlCrime.find(c => c.highlighted).kind).toBe('crime');
      expect(hlCrime.filter(c => c.dimmed).length).toBe(hlCrime.length - 1);

      const hl311 = binActivityPins(scene, { highlight: { kind: '311', category: 'Graffiti on public property' } });
      expect(hl311.some(c => c.highlighted && c.kind === '311')).toBe(true);
    });

    it('detects city vs suburban coverage across St. Louis County municipalities and builds ready payload', () => {
      const scene = buildFixtureScene();
      const ready = buildReadyPayload(scene, '1200 Market St, St. Louis');
      expect(ready.coverage).toBe('region');
      expect(ready.buildings).toBe(3);
      expect(ready.floodHighBuildings).toBe(1);
      expect(ready.pins).toEqual({ 311: 3, crime: 2 });

      // 250 buildings but almost no city-only activity records reads as suburban.
      const subScene = { ...scene, pins: [{ kind: '311', gx: 80, gy: 80, row: {} }], stats: { ...scene.stats, buildings: 250 } };
      const subCov = detectCoverage(subScene, 'Clayton, MO');
      expect(subCov.coverage).toBe('suburban');
      expect(subCov.city).toBe('Clayton');

      const actSummary = summarizeScene(subScene, 'activity', {
        coverage: 'suburban',
        suburbanCity: 'Clayton'
      });
      expect(actSummary).toContain('county, state, and federal layers still apply');
      expect(actSummary).toContain('Clayton');
    });

    it('encodes toLegacyDioramaJSON that decodes cleanly via decodeScene', () => {
      const scene = buildFixtureScene();
      const legacy = toLegacyDioramaJSON(scene, 'neighborhood');
      const decoded = decodeScene(legacy);
      expect(decoded.W).toBe(160);
      expect(decoded.H).toBe(160);
      expect(decoded.ground.length).toBe(160 * 160);
      expect(decoded.topZ.some(z => z > 0)).toBe(true);
    });
  });

  describe('SaNeighborhood3d.vue component', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('renders default caption without center and emits lens-change when switching tabs in live mode', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: false,
        status: 404,
        json: async () => null
      });
      const wrapper = mount(SaNeighborhood3d, {
        props: {
          center: null,
          label: '',
          lens: 'neighborhood',
          radiusM: 400
        }
      });
      expect(wrapper.find('.sa-nb3d-caption').text()).toContain('Overture Maps');
      expect(wrapper.find('[role="tablist"]').exists()).toBe(false);

      await wrapper.setProps({ center: { lon: -90.1994, lat: 38.6031 }, label: 'Soulard' });
      wrapper.vm.hasLiveScene = true;
      wrapper.vm.loading = false;
      await wrapper.vm.$nextTick();

      // Flood is not offered unless the briefing says the address is in or beside a
      // mapped floodplain, so the default tablist is Neighborhood / Housing / Activity.
      const tabs = wrapper.findAll('[role="tab"]');
      expect(tabs).toHaveLength(3);
      expect(tabs.map(t => t.text())).toEqual(['Neighborhood', 'Housing', 'Activity']);
      expect(wrapper.find('.sa-nb3d-under .sa-nb3d-legend').exists()).toBe(true);
      expect(wrapper.find('.sa-nb3d-frame .sa-nb3d-legend').exists()).toBe(false);

      await tabs[1].trigger('click');
      expect(wrapper.emitted('lens-change')).toEqual([['housing']]);
      const housingLegend = wrapper.find('.sa-nb3d-legend').text();
      expect(housingLegend).toContain('Pre-1900');
      expect(housingLegend).toContain('1980+');
      expect(housingLegend).toContain('Vacant lot');
      expect(housingLegend).toContain('Vacant building');

      wrapper.unmount();
    });

    it('adds the flood lens as a fourth tab only for a floodplain-adjacent address', async () => {
      const wrapper = mount(SaNeighborhood3d, {
        props: {
          center: { lon: -90.1994, lat: 38.6031 },
          label: 'Soulard',
          radiusM: 400,
          floodRelevant: false
        }
      });
      wrapper.vm.hasLiveScene = true;
      wrapper.vm.loading = false;
      await wrapper.vm.$nextTick();
      expect(wrapper.findAll('[role="tab"]').map(t => t.text())).not.toContain('Flood risk');

      await wrapper.setProps({ floodRelevant: true });
      const tabs = wrapper.findAll('[role="tab"]');
      expect(tabs).toHaveLength(4);
      expect(tabs[3].text()).toBe('Flood risk');

      await tabs[3].trigger('click');
      expect(wrapper.emitted('lens-change')).toEqual([['flood']]);
      expect(wrapper.find('.sa-nb3d-legend').text()).toContain('Floodway');

      // Withdrawing the signal must not leave a selected tab that no longer exists.
      await wrapper.setProps({ floodRelevant: false });
      expect(wrapper.vm.activeLens).toBe('neighborhood');
      expect(wrapper.findAll('[role="tab"]')).toHaveLength(3);

      wrapper.unmount();
    });
  });
});
