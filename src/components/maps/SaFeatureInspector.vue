<template>
  <aside
    v-if="activeFeature"
    class="sa-inspector"
    role="region"
    aria-label="Selected map feature details"
  >
    <div class="sa-inspector-head">
      <div class="sa-inspector-title-wrap">
        <span class="sa-inspector-eyebrow">{{ datasetTitle || 'Selected feature' }}</span>
        <h3 class="sa-inspector-title">{{ featureTitle }}</h3>
      </div>
      <div class="sa-inspector-actions">
        <div v-if="features.length > 1" class="sa-inspector-pager">
          <button
            type="button"
            class="sa-inspector-btn"
            aria-label="Previous overlapping feature"
            @click="$emit('step', -1)"
          >
            &lsaquo;
          </button>
          <span class="sa-inspector-count">{{ activeIndex + 1 }} / {{ features.length }}</span>
          <button
            type="button"
            class="sa-inspector-btn"
            aria-label="Next overlapping feature"
            @click="$emit('step', 1)"
          >
            &rsaquo;
          </button>
        </div>
        <button
          type="button"
          class="sa-inspector-btn"
          aria-label="Close feature details"
          @click="$emit('close')"
        >
          &times;
        </button>
      </div>
    </div>

    <div class="sa-inspector-body">
      <dl v-if="rows.length > 0" class="sa-inspector-list">
        <div v-for="row in rows" :key="row.key" class="sa-inspector-row">
          <dt>{{ row.label }}</dt>
          <dd>
            <a v-if="row.isUrl" :href="row.value" target="_blank" rel="noopener noreferrer">Open link</a>
            <span v-else>{{ row.value }}</span>
          </dd>
        </div>
      </dl>
      <p v-else class="sa-inspector-empty">No readable attributes attached to this feature.</p>

      <div class="sa-inspector-foot">
        <button
          v-if="formatted.technical.length > 0"
          type="button"
          class="sa-inspector-tech-toggle"
          @click="showTechnical = !showTechnical"
        >
          {{ showTechnical ? 'Hide technical fields' : `Show ${formatted.technical.length} technical fields` }}
        </button>
        <router-link
          v-if="snapshotRoute"
          :to="snapshotRoute"
          class="sa-inspector-here-link"
        >
          What&rsquo;s here? &rsaquo;
        </router-link>
      </div>
    </div>
  </aside>
</template>

<script>
import { defineComponent } from 'vue';
import { formatFeatureProperties, pickFeatureTitle } from '../../utils/saFeatureFormat';

export default defineComponent({
  name: 'SaFeatureInspector',
  props: {
    features: {
      type: Array,
      default: () => []
    },
    activeIndex: {
      type: Number,
      default: 0
    },
    datasetId: {
      type: String,
      default: ''
    },
    datasetTitle: {
      type: String,
      default: ''
    },
    coords: {
      type: Object,
      default: null
    }
  },
  emits: ['close', 'step'],
  data() {
    return {
      showTechnical: false
    };
  },
  computed: {
    activeFeature() {
      return this.features[this.activeIndex] || null;
    },
    featureTitle() {
      return pickFeatureTitle(this.activeFeature?.properties, this.datasetTitle || 'Selected feature');
    },
    formatted() {
      return formatFeatureProperties(this.activeFeature?.properties);
    },
    rows() {
      if (this.showTechnical) {
        return [...this.formatted.primary, ...this.formatted.technical];
      }
      return this.formatted.primary.length > 0 ? this.formatted.primary : this.formatted.technical;
    },
    snapshotRoute() {
      const lat = Number(this.coords?.lat);
      const lon = Number(this.coords?.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        return null;
      }
      return {
        path: '/',
        query: {
          at: `${lat.toFixed(5)},${lon.toFixed(5)}`,
          label: this.featureTitle
        }
      };
    }
  },
  watch: {
    activeFeature() {
      this.showTechnical = false;
    }
  }
});
</script>

<style lang="scss">
@import 'bootstrap/scss/mixins';
@import "../../theme/variables.scss";

.sa-inspector {
  position: absolute;
  right: 12px;
  bottom: 34px;
  z-index: 12;
  width: min(360px, calc(100% - 24px));
  max-height: min(360px, calc(100% - 76px));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: $sa-radius-lg;
  background-color: $sa-paper;
  box-shadow: $sa-shadow-menu;

  @include media-breakpoint-down(sm) {
    right: 8px;
    left: 8px;
    bottom: 8px;
    width: auto;
    max-height: 52%;
  }
}

.sa-inspector-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.65rem;
  padding: 0.72rem 0.85rem 0.62rem;
  border-bottom: 1px solid rgba($sa-ink, 0.08);
  background-color: rgba($sa-canvas, 0.72);
}

.sa-inspector-title-wrap {
  min-width: 0;
  flex: 1 1 auto;
}

.sa-inspector-eyebrow {
  display: block;
  color: $sa-muted;
  font-size: 0.74rem;
  font-weight: 600;
}

#stac-browser .sa-inspector-title {
  margin: 0.1rem 0 0;
  color: $sa-ink;
  font-family: $sa-font-display;
  font-size: 1.05rem;
  font-weight: 600;
  line-height: 1.25;
  word-break: break-word;
}

.sa-inspector-actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  flex-shrink: 0;
}

.sa-inspector-pager {
  display: inline-flex;
  align-items: center;
  gap: 0.15rem;
}

.sa-inspector-count {
  padding: 0 0.25rem;
  color: $sa-muted;
  font-size: 0.76rem;
  font-variant-numeric: tabular-nums;
}

.sa-inspector-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: $sa-radius-sm;
  background-color: $sa-paper;
  box-shadow: $sa-shadow-control;
  color: $sa-ink-soft;
  font-size: 1rem;
  line-height: 1;
  cursor: pointer;
  transition: background-color $sa-dur-quick $sa-ease-ui, color $sa-dur-quick $sa-ease-ui;

  &:hover {
    background-color: $sa-sand;
    color: $sa-ink;
  }

  &:focus-visible {
    outline: 2px solid $sa-clay;
    outline-offset: 1px;
  }
}

.sa-inspector-body {
  overflow-y: auto;
  padding: 0.6rem 0.85rem 0.75rem;
}

.sa-inspector-list {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.sa-inspector-row {
  display: grid;
  grid-template-columns: minmax(90px, 42%) minmax(0, 1fr);
  gap: 0.5rem;
  padding: 0.22rem 0;
  border-bottom: 1px solid rgba($sa-ink, 0.05);
  font-size: 0.8rem;
  line-height: 1.35;

  &:last-child {
    border-bottom: 0;
  }

  dt {
    margin: 0;
    color: $sa-muted;
    font-weight: 600;
  }

  dd {
    margin: 0;
    color: $sa-ink;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    word-break: break-word;

    a {
      color: $sa-teal;
      text-decoration: underline;
    }
  }
}

.sa-inspector-empty {
  margin: 0.2rem 0;
  color: $sa-muted;
  font-size: 0.82rem;
}

.sa-inspector-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-top: 0.55rem;
}

.sa-inspector-tech-toggle {
  padding: 0.2rem 0;
  border: 0;
  background: transparent;
  color: $sa-muted;
  font-size: 0.75rem;
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;

  &:hover {
    color: $sa-clay-dark;
  }
}

.sa-inspector-here-link {
  margin-left: auto;
  color: $sa-teal;
  font-size: 0.78rem;
  font-weight: 600;
  text-decoration: none;

  &:hover {
    color: $sa-clay-dark;
    text-decoration: underline;
  }
}
</style>
