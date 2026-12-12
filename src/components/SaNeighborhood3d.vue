<template>
  <div
    class="sa-nb3d"
    :class="{ 'is-live': isLiveMode, 'is-loading': loading }"
    @pointerenter="$emit('interact')"
  >
    <div class="sa-nb3d-frame">
      <div ref="stage" class="sa-nb3d-stage" />
      <div
        v-if="statusChip"
        class="sa-nb3d-status"
        role="status"
        aria-live="polite"
      >
        <span v-if="loading" class="sa-nb3d-spinner" aria-hidden="true" />
        <span>{{ statusChip }}</span>
      </div>
    </div>

    <div v-if="isLiveMode" class="sa-nb3d-under">
      <div
        class="sa-nb3d-lenses"
        role="tablist"
        aria-label="3D neighborhood lenses"
      >
        <button
          v-for="tab in lensTabs"
          :key="tab.id"
          type="button"
          role="tab"
          class="sa-nb3d-lens-btn"
          :class="{ 'is-active': activeLens === tab.id }"
          :aria-selected="activeLens === tab.id ? 'true' : 'false'"
          :disabled="tab.disabled"
          :title="tab.disabled ? tab.disabledReason : tab.hint"
          @click="selectLens(tab.id)"
        >
          {{ tab.label }}
        </button>
      </div>

      <div class="sa-nb3d-legend" aria-label="Model legend">
        <span
          v-for="item in legendItems"
          :key="item.label"
          class="sa-nb3d-legend-item"
        >
          <span
            class="sa-nb3d-swatch"
            :class="{ 'is-bordered': item.bordered, 'is-column': item.column }"
            :style="{ backgroundColor: item.color }"
            aria-hidden="true"
          />
          <span>{{ item.label }}</span>
        </span>
      </div>

      <p v-if="modelTakeaway" class="sa-nb3d-takeaway" aria-live="polite">
        {{ modelTakeaway }}
      </p>

      <div v-if="label" class="sa-nb3d-meta">
        <span class="sa-nb3d-pin-mark" aria-hidden="true" />
        <span>{{ label }} · {{ ringCaption }}</span>
      </div>
    </div>

    <p v-else class="sa-nb3d-caption">
      Every block is a real building from FEMA's footprint data. Search an address to build yours.
    </p>
  </div>
</template>

<script>
import { defineComponent } from 'vue';
import '../theme/saVoxel.css';
import {
  ACTIVITY_COLORS,
  NB_BASE,
  binActivityPins,
  describeNeighborhoodEntity,
  formatBuildingSelection,
  loadNeighborhood3d,
  sceneForLens,
  summarizeScene
} from '../utils/saNeighborhood3d';
import { isInStLouisCity } from '../utils/saProjections';
import {
  GROUND_COLORS,
  MATERIALS,
  createVoxelScene,
  decodeScene,
  loadDowntownDiorama
} from '../utils/saVoxelRenderer';

// Legend swatches read straight from the diorama palettes so the key can never
// drift from what the renderer paints. No color literals live in this component.
const LEGENDS = {
  neighborhood: [
    { label: 'Residential', color: MATERIALS[1][0], bordered: false },
    { label: 'Commercial', color: MATERIALS[4][0] },
    { label: 'Civic', color: MATERIALS[13][0] },
    { label: 'Industrial', color: MATERIALS[14][0] },
    { label: 'Park', color: GROUND_COLORS[3][0] },
    { label: 'Water', color: GROUND_COLORS[4][0] }
  ],
  flood: [
    { label: 'Minimal', color: GROUND_COLORS[0][0], bordered: true },
    { label: '500-yr', color: GROUND_COLORS[10][0] },
    { label: '100-yr', color: GROUND_COLORS[9][0] },
    { label: 'Floodway', color: GROUND_COLORS[8][0] }
  ],
  activity: [
    { label: 'Transit stops', color: ACTIVITY_COLORS.via.color, column: true },
    { label: 'Severe crashes', color: ACTIVITY_COLORS[311].color, column: true },
    { label: 'Permits · 12 months', color: ACTIVITY_COLORS.permit.color, column: true },
    { label: 'Fire / EMS', color: ACTIVITY_COLORS.sapd.color, column: true }
  ]
};

export default defineComponent({
  name: 'SaNeighborhood3d',
  props: {
    center: {
      type: Object,
      default: null
    },
    label: {
      type: String,
      default: ''
    },
    lens: {
      type: String,
      default: 'neighborhood',
      validator: v => ['neighborhood', 'flood', 'activity'].includes(v)
    },
    highlight: {
      type: Object,
      default: null
    },
    radiusM: {
      type: Number,
      default: 400
    },
    compact: {
      type: Boolean,
      default: false
    },
    catalogBaseUrl: {
      type: String,
      default: NB_BASE
    },
    bytesByKey: {
      type: Object,
      default: null
    },
    briefingCoverage: {
      type: String,
      default: ''
    }
  },
  emits: ['lens-change', 'select-building', 'ready', 'select-place', 'interact'],
  data() {
    return {
      localLens: this.lens || 'neighborhood',
      loading: false,
      outOfCity: false,
      loadError: false,
      hasLiveScene: false,
      unavailable: {},
      coverage: 'cosa',
      suburbanCity: null,
      liveHalfM: 500,
      modelTakeaway: ''
    };
  },
  computed: {
    activeLens() {
      return this.localLens;
    },
    isLiveMode() {
      return Boolean(this.hasLiveScene && this.center && !this.outOfCity);
    },
    statusChip() {
      if (this.loading) return 'Building your block…';
      if (this.outOfCity) return '3D model covers the City of St. Louis';
      if (this.loadError && this.center) return 'Live 3D unavailable · showing St. Louis preview';
      return '';
    },
    legendItems() {
      return LEGENDS[this.activeLens] || LEGENDS.neighborhood;
    },
    lensTabs() {
      return [
        {
          id: 'neighborhood',
          label: 'Neighborhood',
          hint: 'Buildings by use, parks, streets, and the river',
          disabled: false,
          disabledReason: ''
        },
        {
          id: 'flood',
          label: 'Flood risk',
          hint: 'FEMA 100-year and 500-year floodplain and floodway',
          disabled: Boolean(this.unavailable.flood),
          disabledReason: 'Flood data unavailable right now'
        },
        {
          id: 'activity',
          label: 'Activity',
          hint: 'Nearby crashes, permits, transit stops, and emergency services',
          disabled: false,
          disabledReason: ''
        }
      ];
    },
    ringCaption() {
      const clamped = Math.min(this.radiusM, Math.max(80, this.liveHalfM - 20));
      if (Math.abs(clamped - 400) <= 25) return '¼-mile ring (5-min walk)';
      return `${Math.round(clamped)} m ring`;
    }
  },
  watch: {
    lens(next) {
      if (next && next !== this.localLens) {
        this.localLens = next;
        this.applyLensToRenderer();
      }
    },
    center: {
      deep: true,
      handler(next, prev) {
        const same =
          next &&
          prev &&
          Number(next.lon) === Number(prev.lon) &&
          Number(next.lat) === Number(prev.lat);
        if (!same) {
          this.syncCenter();
        }
      }
    },
    highlight: {
      deep: true,
      handler() {
        this.updateActivityOverlay();
      }
    },
    radiusM() {
      this.updateRingOverlay();
      this.refreshTakeaway();
    },
    label() {
      this.refreshBadgeAndAria();
    },
    briefingCoverage(next) {
      if (next === 'cosa' || next === 'suburban') {
        this.coverage = next;
        this.refreshBadgeAndAria();
        this.refreshTakeaway();
      }
    }
  },
  mounted() {
    this._mounted = true;
    this._renderer = null;
    this._downtownData = null;
    this._liveScene = null;
    this._abort = null;
    this.initRenderer();
  },
  beforeUnmount() {
    this._mounted = false;
    this._abort?.abort?.();
    this._abort = null;
    this._renderer?.destroy?.();
    this._renderer = null;
    this._liveScene = null;
  },
  methods: {
    async initRenderer() {
      // If center is already set on mount, start loading the live block immediately
      // and only use downtown JSON for landmark metadata (never clobber live renderer).
      if (this.center) {
        loadDowntownDiorama().then(data => {
          if (this._mounted && data) {
            this._downtownData = data;
          }
        });
        this.syncCenter();
        return;
      }

      const data = await loadDowntownDiorama();
      if (!this._mounted || !this.$refs.stage) return;
      this._downtownData = data;
      // If center arrived while awaiting downtown JSON, do not overwrite live renderer.
      if (this.center) {
        if (!this._liveScene && !this.loading) {
          this.syncCenter();
        }
        return;
      }
      if (data) {
        const decoded = decodeScene(data);
        this._renderer?.destroy?.();
        this._renderer = createVoxelScene(this.$refs.stage, decoded, {
          angle: 1,
          compact: this.compact,
          lens: this.activeLens,
          onExploreLandmark: lm => {
            if (!lm || !Number.isFinite(lm.lon) || !Number.isFinite(lm.lat)) return;
            this.$emit('select-place', {
              kind: 'landmark',
              kindLabel: lm.category || 'Landmark',
              label: lm.name,
              subtitle: lm.address || 'St. Louis, MO',
              lon: lm.lon,
              lat: lm.lat,
              source: 'diorama'
            });
          },
          onSelect: id => this.handleEntitySelect(id)
        });
      }
    },

    selectLens(nextLens) {
      if (nextLens === this.localLens) return;
      this.localLens = nextLens;
      this.$emit('lens-change', nextLens);
      this.applyLensToRenderer();
    },

    handleEntitySelect(id) {
      if (!this._liveScene || !id || id >= 0x10000) return;
      const b = this._liveScene.buildings[id - 1];
      if (!b) return;
      const payload = formatBuildingSelection(b);
      if (payload) {
        this.$emit('select-building', payload);
      }
    },

    restoreDowntown(morph = true) {
      this.hasLiveScene = false;
      this.loading = false;
      this.unavailable = {};
      this._liveScene = null;
      this.modelTakeaway = '';
      if (!this._renderer || !this._downtownData) return;
      const decoded = decodeScene(this._downtownData);
      this._renderer.setScene(decoded, {
        morph,
        describe: null,
        showPinsButton: true,
        lens: 'neighborhood',
        ring: null,
        targetBeacon: null,
        activityColumns: []
      });
      this._renderer.setShowPins(true);
      this._renderer.setBadge('Downtown St. Louis · 1.2 km preview');
      this._renderer.setAriaLabel(
        'Interactive isometric pixel-art diorama of Downtown St. Louis'
      );
    },

    async syncCenter() {
      this._abort?.abort?.();
      this._abort = null;

      if (!this.center || !Number.isFinite(Number(this.center.lon)) || !Number.isFinite(Number(this.center.lat))) {
        this.outOfCity = false;
        this.loadError = false;
        this.restoreDowntown(true);
        return;
      }

      const lon = Number(this.center.lon);
      const lat = Number(this.center.lat);
      if (!isInStLouisCity(lon, lat)) {
        this.outOfCity = true;
        this.loadError = false;
        this.loading = false;
        this.restoreDowntown(false);
        return;
      }

      this.outOfCity = false;
      this.loadError = false;
      this.loading = true;
      const controller = new AbortController();
      this._abort = controller;

      const landmarks = this._downtownData?.landmarks || [];
      let morphedFirst = false;

      try {
        const result = await loadNeighborhood3d(
          { lon, lat },
          {
            label: this.label,
            briefingCoverage: this.briefingCoverage || null,
            catalogBaseUrl: this.catalogBaseUrl,
            bytesByKey: this.bytesByKey,
            landmarks,
            signal: controller.signal,
            onFirstPaint: firstScene => {
              if (!this._mounted || controller.signal.aborted) return;
              this._liveScene = firstScene;
              this.liveHalfM = firstScene.halfM;
              this.hasLiveScene = true;
              morphedFirst = true;
              this.mountOrUpdateLiveScene(firstScene, { morph: true });
            }
          }
        );

        if (!this._mounted || controller.signal.aborted || result.aborted) return;

        if (result.outOfBounds) {
          this.outOfCity = true;
          this.loading = false;
          this.restoreDowntown(false);
          return;
        }

        this._liveScene = result.scene;
        this.liveHalfM = result.scene.halfM;
        this.unavailable = result.unavailable || {};
        this.coverage = result.ready.coverage;
        this.suburbanCity = result.ready.suburbanCity;
        this.hasLiveScene = true;
        this.loading = false;

        this.mountOrUpdateLiveScene(result.scene, { morph: !morphedFirst });
        this.$emit('ready', result.ready);
      } catch (err) {
        if (!this._mounted || controller.signal.aborted) return;
        console.warn('SaNeighborhood3d load failed:', err);
        this.loading = false;
        this.loadError = true;
        if (!this.hasLiveScene) {
          this.restoreDowntown(false);
        }
      }
    },

    buildRingPayload(scene) {
      if (!scene || this.activeLens === 'flood') return null;
      const clampedM = Math.min(this.radiusM, Math.max(80, scene.halfM - 20));
      const rCells = clampedM / scene.cell;
      return {
        gx: scene.target.gx,
        gy: scene.target.gy,
        rCells
      };
    },

    buildTargetBeaconPayload(scene) {
      if (!scene) return null;
      const tb =
        scene.target.building >= 0
          ? scene.buildings[scene.target.building]
          : null;
      return {
        gx: scene.target.gx,
        gy: scene.target.gy,
        z: tb ? tb.z : 2,
        label: this.label
      };
    },

    buildActivityColumnsPayload(scene) {
      if (!scene || this.activeLens !== 'activity') return [];
      return binActivityPins(scene, { highlight: this.highlight });
    },

    mountOrUpdateLiveScene(scene, { morph = false } = {}) {
      if (!this.$refs.stage) return;
      const rendered = sceneForLens(scene, this.activeLens);
      const describe = id => describeNeighborhoodEntity(this._liveScene, id);
      const ring = this.buildRingPayload(scene);
      const targetBeacon = this.buildTargetBeaconPayload(scene);
      const activityColumns = this.buildActivityColumnsPayload(scene);

      if (!this._renderer) {
        this._renderer = createVoxelScene(this.$refs.stage, rendered, {
          angle: 1,
          compact: this.compact,
          lens: this.activeLens,
          describe,
          showPinsButton: false,
          onSelect: id => this.handleEntitySelect(id)
        });
        this._renderer.setRing(ring);
        this._renderer.setTargetBeacon(targetBeacon);
        if (activityColumns.length > 0) {
          this._renderer.setActivityColumns(activityColumns);
        }
      } else {
        this._renderer.setScene(rendered, {
          morph,
          describe,
          showPinsButton: false,
          lens: this.activeLens,
          ring,
          targetBeacon,
          activityColumns
        });
      }

      this.refreshBadgeAndAria();
      this.refreshTakeaway();
    },

    applyLensToRenderer() {
      if (!this._liveScene || !this._renderer) return;
      const rendered = sceneForLens(this._liveScene, this.activeLens);
      const describe = id => describeNeighborhoodEntity(this._liveScene, id);
      this._renderer.setScene(rendered, {
        morph: false,
        describe,
        showPinsButton: false,
        lens: this.activeLens,
        ring: this.buildRingPayload(this._liveScene),
        targetBeacon: this.buildTargetBeaconPayload(this._liveScene),
        activityColumns: this.buildActivityColumnsPayload(this._liveScene)
      });
      this.refreshBadgeAndAria();
      this.refreshTakeaway();
    },

    updateRingOverlay() {
      if (!this._renderer || !this._liveScene) return;
      this._renderer.setRing(this.buildRingPayload(this._liveScene));
    },

    updateTargetOverlay() {
      if (!this._renderer || !this._liveScene) return;
      this._renderer.setTargetBeacon(this.buildTargetBeaconPayload(this._liveScene));
    },

    updateActivityOverlay() {
      if (!this._renderer || !this._liveScene) return;
      this._renderer.setActivityColumns(this.buildActivityColumnsPayload(this._liveScene));
    },

    refreshBadgeAndAria() {
      if (!this._renderer || !this._liveScene) return;
      const spanKm = ((this._liveScene.halfM * 2) / 1000).toFixed(1).replace(/\.0$/, '');
      const place = this.label || 'Selected area';
      this._renderer.setBadge(`${spanKm} km · ${this._liveScene.stats.buildings.toLocaleString('en-US')} buildings`);
      const summary = summarizeScene(this._liveScene, this.activeLens, {
        radiusM: this.radiusM,
        coverage: this.coverage,
        suburbanCity: this.suburbanCity
      });
      this._renderer.setAriaLabel(`3D model of ${spanKm} km around ${place}: ${summary}`);
    },

    refreshTakeaway() {
      if (!this._liveScene) {
        this.modelTakeaway = '';
        return;
      }
      this.modelTakeaway = summarizeScene(this._liveScene, this.activeLens, {
        radiusM: this.radiusM,
        coverage: this.coverage,
        suburbanCity: this.suburbanCity
      });
    },

    captureSnapshot({ preferredLens = null } = {}) {
      const stageEl = this.$refs.stage;
      const canvas = stageEl?.querySelector?.('canvas.sa-voxel-canvas') || stageEl?.querySelector?.('canvas');
      if (!canvas || !canvas.width || !canvas.height) {
        return null;
      }

      const prevLens = this.localLens;
      let switchedLens = false;
      const canUsePreferred = Boolean(
        preferredLens
        && preferredLens !== prevLens
        && this._liveScene
        && this._renderer
        && ['neighborhood', 'flood', 'activity'].includes(preferredLens)
        && !(preferredLens === 'flood' && this.unavailable?.flood)
      );

      try {
        if (canUsePreferred) {
          this.localLens = preferredLens;
          this.applyLensToRenderer();
          switchedLens = true;
        }

        const out = document.createElement('canvas');
        out.width = canvas.width;
        out.height = canvas.height;
        const octx = out.getContext('2d');
        let dataUrl = '';
        if (octx) {
          octx.fillStyle = GROUND_COLORS[0][0];
          octx.fillRect(0, 0, out.width, out.height);
          octx.imageSmoothingEnabled = false;
          octx.drawImage(canvas, 0, 0);
          dataUrl = out.toDataURL('image/png');
        }
        else {
          dataUrl = canvas.toDataURL('image/png');
        }

        if (!dataUrl || !dataUrl.startsWith('data:image/png')) {
          return null;
        }

        const lensUsed = switchedLens ? preferredLens : this.activeLens;
        const summary = this._liveScene
          ? summarizeScene(this._liveScene, lensUsed, {
              radiusM: this.radiusM,
              coverage: this.coverage,
              suburbanCity: this.suburbanCity
            })
          : this.modelTakeaway;

        return {
          dataUrl,
          width: canvas.width,
          height: canvas.height,
          isLive: this.isLiveMode,
          loading: this.loading,
          lens: lensUsed,
          summary,
          buildingCount: this._liveScene?.stats?.buildings || 0,
          spanKm: this._liveScene ? ((this._liveScene.halfM * 2) / 1000).toFixed(1).replace(/\.0$/, '') : '1'
        };
      }
      catch {
        return null;
      }
      finally {
        if (switchedLens) {
          this.localLens = prevLens;
          this.applyLensToRenderer();
        }
      }
    }
  }
});
</script>

<style lang="scss" scoped>
@import "../theme/variables.scss";

.sa-nb3d {
  width: 100%;
  min-width: 0;
  font-family: "Public Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

.sa-nb3d-frame {
  position: relative;
  width: 100%;
}

.sa-nb3d-stage {
  width: 100%;
}

.sa-nb3d-status {
  position: absolute;
  top: 12px;
  left: 12px;
  z-index: 10;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 10px;
  border-radius: 4px;
  background: $sa-paper;
  border: 1px solid $sa-line;
  color: $sa-ink;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.25;
}

.sa-nb3d-spinner {
  width: 11px;
  height: 11px;
  border: 2px solid $sa-line;
  border-top-color: $sa-clay;
  border-radius: 50%;
  animation: sa-nb3d-spin 0.8s linear infinite;
}

@keyframes sa-nb3d-spin {
  to {
    transform: rotate(360deg);
  }
}

.sa-nb3d-under {
  margin-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sa-nb3d-lenses {
  display: inline-flex;
  align-self: flex-start;
  padding: 3px;
  border-radius: 4px;
  background: $sa-sand;
  border: 1px solid $sa-line;
  gap: 2px;
}

.sa-nb3d-lens-btn {
  padding: 5px 11px;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: $sa-ink-soft;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.2;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;

  &:hover:not(:disabled) {
    color: $sa-ink;
  }

  &.is-active {
    background: $sa-paper;
    color: $sa-ink;
    box-shadow: 0 0 0 1px $sa-line;
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid $sa-clay;
    outline-offset: 1px;
  }
}

.sa-nb3d-legend {
  min-height: 28px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  padding: 4px 0;
  border-top: 1px solid $sa-line;
  border-bottom: 1px solid $sa-line;
  color: $sa-ink-soft;
  font-size: 12px;
  line-height: 1.3;
}

.sa-nb3d-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}

.sa-nb3d-swatch {
  width: 10px;
  height: 10px;
  border-radius: 2px;
  flex-shrink: 0;

  &.is-bordered {
    border: 1px solid $sa-line-strong;
  }

  &.is-column {
    width: 6px;
    height: 12px;
    border-radius: 1px;
  }
}

.sa-nb3d-takeaway {
  margin: 0;
  color: $sa-ink-soft;
  font-size: 13px;
  line-height: 1.45;
  font-variant-numeric: tabular-nums;
}

.sa-nb3d-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  color: $sa-muted;
  font-size: 12px;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
}

.sa-nb3d-pin-mark {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: $sa-clay;
  box-shadow: 0 0 0 2px $sa-clay-tint;
  flex-shrink: 0;
}

.sa-nb3d-caption {
  margin: 8px 0 0;
  color: $sa-muted;
  font-size: 12.5px;
  line-height: 1.45;
}

@media (max-width: 575.98px) {
  .sa-nb3d-lenses {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    align-self: stretch;
  }

  .sa-nb3d-lens-btn {
    text-align: center;
    padding: 7px 6px;
    font-size: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .sa-nb3d-spinner {
    animation: none;
  }

  .sa-nb3d-lens-btn {
    transition: none;
  }
}
</style>
