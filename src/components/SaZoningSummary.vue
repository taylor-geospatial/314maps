<template>
  <div class="sa-zoning-summary">
    <div class="sa-zoning-head">
      <span class="sa-zoning-k">Zoning</span>
      <span class="sa-zoning-code">{{ baseCode }}</span>
      <span class="sa-zoning-name">{{ baseName }}</span>
      <StacLink
        v-if="entry"
        :data="entry.link"
        :title="entry.title"
        :state="mapState"
        class="sa-zoning-open"
        hideIcon
      >
        {{ $t('sa.home.location.openMap') }} &rsaquo;
      </StacLink>
    </div>

    <p v-if="meaning" class="sa-zoning-meaning">{{ meaning }}</p>

    <div v-if="visibleOverlays.length > 0" class="sa-zoning-overlays">
      <span
        v-for="ov in visibleOverlays"
        :key="ov.code"
        class="sa-zoning-chip"
        :title="ov.meaning"
      >
        {{ ov.name }}
      </span>
      <span
        v-if="extraOverlayCount > 0"
        class="sa-zoning-chip is-more"
        :title="extraOverlayTitle"
      >
        +{{ extraOverlayCount }} more
      </span>
    </div>
  </div>
</template>

<script>
import { defineComponent } from 'vue';
import StacLink from './StacLink.vue';

export default defineComponent({
  name: 'SaZoningSummary',
  components: {
    StacLink
  },
  props: {
    parsed: {
      type: Object,
      default: null
    },
    rawCode: {
      type: String,
      default: ''
    },
    fallbackMeaning: {
      type: String,
      default: ''
    },
    entry: {
      type: Object,
      default: null
    },
    mapState: {
      type: Object,
      default: null
    }
  },
  computed: {
    baseCode() {
      return this.parsed?.base?.code || this.rawCode || '';
    },
    baseName() {
      return this.parsed?.base?.name || '';
    },
    meaning() {
      return this.parsed?.base?.meaning || this.fallbackMeaning || '';
    },
    overlays() {
      // Suppress citywide AHOD from chips per UX review §2.4 (still in tooltip/sources).
      return (this.parsed?.overlays || []).filter(ov => ov && ov.code !== 'AHOD');
    },
    visibleOverlays() {
      return this.overlays.slice(0, 3);
    },
    extraOverlayCount() {
      return Math.max(0, this.overlays.length - 3);
    },
    extraOverlayTitle() {
      return this.overlays.slice(3).map(ov => `${ov.name}: ${ov.meaning}`).join(' · ');
    }
  }
});
</script>

<style lang="scss">
@import "../theme/variables.scss";

.sa-zoning-summary {
  padding-top: 0.75rem;
  margin-top: 0.35rem;
  border-top: 1px solid $sa-line;
}

.sa-zoning-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
}

.sa-zoning-k {
  color: $sa-ink;
  font-size: 0.86rem;
  font-weight: 600;
  min-width: 5.5rem;
}

.sa-zoning-code {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: $sa-radius-sm;
  background-color: $sa-sand;
  color: $sa-ink;
  font-family: $sa-font-mono;
  font-size: 0.78rem;
  font-weight: 600;
}

.sa-zoning-name {
  color: $sa-ink;
  font-size: 0.9rem;
  font-weight: 600;
}

.sa-zoning-open {
  margin-left: auto;
  color: $sa-teal;
  font-size: 0.8rem;
  font-weight: 600;
  text-decoration: none;

  &:hover {
    color: $sa-clay-dark;
    text-decoration: underline;
  }
}

.sa-zoning-meaning {
  margin: 0.35rem 0 0;
  color: $sa-ink-soft;
  font-size: 0.86rem;
  line-height: 1.5;
}

.sa-zoning-overlays {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin-top: 0.5rem;
}

.sa-zoning-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: $sa-radius-sm;
  background-color: $sa-canvas;
  border: 1px solid $sa-line;
  color: $sa-ink-soft;
  font-size: 0.75rem;
  font-weight: 500;

  &.is-more {
    color: $sa-muted;
  }
}
</style>
