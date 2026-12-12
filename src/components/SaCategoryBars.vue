<template>
  <div class="sa-bars-col">
    <div class="sa-bars-head">
      <div class="sa-bars-title-line">
        <span class="sa-bars-title">{{ title }}</span>
        <span v-if="windowLabel" class="sa-bars-window">&middot; {{ windowLabel }}</span>
      </div>
      <div class="sa-bars-figure-line">
        <span class="sa-bars-total">{{ formattedTotal }}</span>
        <span v-if="totalDetail" class="sa-bars-detail">{{ totalDetail }}</span>
      </div>
    </div>

    <ul v-if="barRows.length > 0" class="sa-bars-list">
      <li
        v-for="row in barRows"
        :key="row.key"
        class="sa-bar-row"
        :class="{
          'is-other': row.isOther,
          'is-active': !row.isOther && activeCategory && activeCategory === row.rawLabel
        }"
        @mouseenter="onHover(row)"
        @mouseleave="onLeave"
        @click="onClick(row)"
      >
        <span class="sa-bar-label" :title="row.label">{{ row.label }}</span>
        <span class="sa-bar-track" aria-hidden="true">
          <span class="sa-bar-fill" :style="{ width: `${row.pct}%` }" />
        </span>
        <span class="sa-bar-num">{{ row.n.toLocaleString() }}</span>
      </li>
    </ul>

    <div v-if="entry" class="sa-bars-foot">
      <StacLink
        :data="entry.link"
        :title="entry.title"
        :state="entry.spatial ? mapState : null"
        class="sa-bars-open"
        hideIcon
      >
        {{ $t('sa.home.location.openMap') }} &rsaquo;
      </StacLink>
    </div>
  </div>
</template>

<script>
import { defineComponent } from 'vue';
import StacLink from './StacLink.vue';

export default defineComponent({
  name: 'SaCategoryBars',
  components: {
    StacLink
  },
  props: {
    title: {
      type: String,
      required: true
    },
    windowLabel: {
      type: String,
      default: ''
    },
    total: {
      type: Number,
      default: 0
    },
    totalDetail: {
      type: String,
      default: ''
    },
    items: {
      type: Array,
      default: () => []
    },
    other: {
      type: Number,
      default: 0
    },
    kind: {
      type: String,
      default: ''
    },
    activeCategory: {
      type: String,
      default: null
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
  emits: ['highlight', 'pinHighlight'],
  computed: {
    formattedTotal() {
      return Number.isFinite(this.total) ? this.total.toLocaleString() : '0';
    },
    barRows() {
      const clean = (this.items || []).filter(item => item && item.n > 0).slice(0, 4);
      const rows = clean.map((item, idx) => ({
        key: `${idx}-${item.rawLabel || item.label}`,
        label: item.label,
        rawLabel: item.rawLabel || item.label,
        n: item.n,
        isOther: false
      }));
      if (this.other > 0) {
        rows.push({
          key: '__other',
          label: this.$t('sa.home.location.other'),
          rawLabel: null,
          n: this.other,
          isOther: true
        });
      }
      const max = Math.max(1, ...rows.map(r => r.n));
      return rows.map(r => ({
        ...r,
        pct: Math.max(4, Math.round((r.n / max) * 100))
      }));
    }
  },
  methods: {
    onHover(row) {
      if (!row.isOther && this.kind) {
        this.$emit('highlight', { kind: this.kind, category: row.rawLabel });
      }
    },
    onLeave() {
      if (this.kind) {
        this.$emit('highlight', null);
      }
    },
    onClick(row) {
      if (!row.isOther && this.kind) {
        this.$emit('pinHighlight', { kind: this.kind, category: row.rawLabel });
      }
    }
  }
});
</script>

<style lang="scss">
@import "../theme/variables.scss";

.sa-bars-col {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.sa-bars-head {
  margin-bottom: 0.6rem;
}

.sa-bars-title-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.3rem;
  font-size: 0.81rem;
  line-height: 1.3;
}

.sa-bars-title {
  color: $sa-ink;
  font-weight: 600;
}

.sa-bars-window {
  color: $sa-muted;
}

.sa-bars-figure-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.45rem;
  margin-top: 0.15rem;
}

.sa-bars-total {
  color: $sa-ink;
  font-family: $sa-font-display;
  font-size: 1.7rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums lining-nums;
  line-height: 1.1;
  letter-spacing: -0.02em;
}

.sa-bars-detail {
  color: $sa-muted;
  font-size: 0.82rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums lining-nums;
}

.sa-bars-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.38rem;
}

.sa-bar-row {
  display: grid;
  grid-template-columns: minmax(0, 7.6rem) minmax(42px, 1fr) 2.8rem;
  align-items: center;
  gap: 0.5rem;
  padding: 2px 3px;
  border-radius: 4px;
  font-size: 0.8rem;
  cursor: pointer;
  transition: background-color $sa-dur-quick $sa-ease-ui;

  &:not(.is-other):hover,
  &.is-active {
    background-color: rgba($sa-clay-tint, 0.7);

    .sa-bar-fill {
      background-color: $sa-bar-hover;
    }

    .sa-bar-label {
      color: $sa-clay-dark;
    }
  }

  &.is-other {
    cursor: default;

    .sa-bar-label {
      color: $sa-muted;
    }

    .sa-bar-fill {
      background-color: $sa-bar-other;
      background-image: repeating-linear-gradient(
        -45deg,
        transparent,
        transparent 3px,
        rgba($sa-ink, 0.08) 3px,
        rgba($sa-ink, 0.08) 5px
      );
    }
  }
}

.sa-bar-label {
  overflow: hidden;
  color: $sa-ink-soft;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sa-bar-track {
  display: block;
  width: 100%;
  height: $sa-bar-height;
  border-radius: 2px;
  background-color: rgba($sa-sand, 0.55);
  overflow: hidden;
}

.sa-bar-fill {
  display: block;
  height: 100%;
  border-radius: 2px;
  background-color: $sa-bar;
  transition: background-color $sa-dur-quick $sa-ease-ui, width $sa-dur-fast $sa-ease-out;
}

.sa-bar-num {
  color: $sa-muted;
  font-size: 0.78rem;
  font-variant-numeric: tabular-nums lining-nums;
  text-align: right;
}

.sa-bars-foot {
  margin-top: auto;
  padding-top: 0.55rem;
  text-align: right;
}

.sa-bars-open {
  color: $sa-teal;
  font-size: 0.79rem;
  font-weight: 600;
  text-decoration: none;

  &:hover {
    color: $sa-clay-dark;
    text-decoration: underline;
  }
}
</style>
