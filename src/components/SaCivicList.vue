<template>
  <dl class="sa-civic-dl">
    <component
      :is="rowTag(row)"
      v-for="row in rows"
      :key="row.key"
      v-bind="rowBindings(row)"
      class="sa-civic-row"
      :class="{
        'is-link': Boolean(row.entry) || Boolean(row.href),
        'is-wide': Boolean(row.incomeScale),
        'is-muted': Boolean(row.muted),
        'is-external': Boolean(row.href) && !isInAppHref(row.href)
      }"
    >
      <dt class="sa-civic-k">{{ row.label }}</dt>
      <dd class="sa-civic-v">
        <span class="sa-civic-val" :title="row.tooltip || row.value">{{ row.value }}</span>
        <span v-if="row.detail" class="sa-civic-detail">{{ row.detail }}</span>
        <span v-if="row.incomeScale" class="sa-income-scale" :title="row.incomeScale.title">
          <span class="sa-income-rail">
            <span class="sa-income-median" :style="{ left: `${row.incomeScale.medianPct}%` }" />
            <span class="sa-income-dot" :style="{ left: `${row.incomeScale.dotPct}%` }" />
          </span>
          <!-- "SA median" said nothing: the mark is the City of St. Louis
               median, and "SA" was a leftover prefix, not a statistic. -->
          <span class="sa-income-ref">City median {{ row.incomeScale.medianLabel }}</span>
        </span>
      </dd>
    </component>
  </dl>
</template>

<script>
import { defineComponent } from 'vue';
import StacLink from './StacLink.vue';

export default defineComponent({
  name: 'SaCivicList',
  components: {
    StacLink
  },
  props: {
    rows: {
      type: Array,
      default: () => []
    },
    mapState: {
      type: Object,
      default: null
    }
  },
  methods: {
    isInAppHref(href) {
      return String(href || '').startsWith('#');
    },
    rowTag(row) {
      // A row can point at a catalog dataset (StacLink, in-app), at an outside
      // page such as a city ward profile (a plain anchor), or at nothing.
      if (row?.href) {
        return 'a';
      }
      return row?.entry ? 'StacLink' : 'div';
    },
    rowBindings(row) {
      if (row?.href) {
        // A hash href stays inside this single-page app (the router picks the
        // change up in place), so it must not open a new tab the way an
        // outside page such as a city ward profile does.
        if (this.isInAppHref(row.href)) {
          return { href: row.href };
        }
        return { href: row.href, target: '_blank', rel: 'noopener noreferrer' };
      }
      if (row?.entry) {
        return {
          data: row.entry.link,
          title: row.entry.title,
          state: row.spatial ? this.mapState : null,
          hideIcon: true
        };
      }
      return {};
    }
  }
});
</script>

<style lang="scss">
@import 'bootstrap/scss/mixins';
@import "../theme/variables.scss";

.sa-civic-dl {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 2rem;

  @include media-breakpoint-down(md) {
    grid-template-columns: minmax(0, 1fr);
  }
}

#stac-browser .sa-civic-row {
  display: grid;
  grid-template-columns: 8.75rem minmax(0, 1fr);
  align-items: baseline;
  gap: 0.75rem;
  padding: 0.5rem 0.25rem;
  border-bottom: 1px solid rgba($sa-ink, 0.06);
  color: $sa-ink;
  text-decoration: none;
  transition: background-color $sa-dur-quick $sa-ease-ui;

  &.is-link:hover {
    background-color: rgba($sa-canvas, 0.75);

    .sa-civic-val {
      color: $sa-teal-dark;
      text-decoration: underline;
    }
  }

  &.is-wide {
    grid-column: 1 / -1;
  }

  // Leaving the site is worth a mark; the arrow is decorative, the rel/target
  // pair on the anchor is what actually matters.
  &.is-external .sa-civic-val::after {
    content: " \2197";
    color: $sa-muted;
    font-weight: 400;
  }

  // A coverage statement, not a measurement: it reads as prose and is allowed to
  // wrap, because truncating "City of St. Louis schools only" to an ellipsis is
  // how a caveat turns back into a claim.
  &.is-muted .sa-civic-val {
    color: $sa-muted;
    font-weight: 400;
    font-style: italic;
    white-space: normal;
    overflow: visible;
    text-overflow: clip;
  }
}

.sa-civic-k {
  margin: 0;
  color: $sa-muted;
  font-size: 0.81rem;
  font-weight: 500;
}

.sa-civic-v {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.2rem 0.55rem;
  min-width: 0;
  font-size: 0.86rem;
  font-variant-numeric: tabular-nums lining-nums;
}

.sa-civic-val {
  color: $sa-ink;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}

.sa-civic-detail {
  color: $sa-muted;
  font-size: 0.81rem;
}

.sa-income-scale {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  margin-left: 0.25rem;
}

.sa-income-rail {
  position: relative;
  display: inline-block;
  width: 112px;
  height: 4px;
  border-radius: 2px;
  background-color: $sa-sand;
}

.sa-income-median {
  position: absolute;
  top: -3px;
  width: 2px;
  height: 10px;
  background-color: $sa-line-strong;
  transform: translateX(-50%);
}

.sa-income-dot {
  position: absolute;
  top: 50%;
  width: 9px;
  height: 9px;
  border-radius: $sa-radius-pill;
  background-color: $sa-teal;
  border: 1.5px solid $sa-paper;
  transform: translate(-50%, -50%);
}

.sa-income-ref {
  color: $sa-muted;
  font-size: 0.76rem;
  white-space: nowrap;
}

@include media-breakpoint-down(sm) {
  #stac-browser .sa-civic-row {
    grid-template-columns: 7.5rem minmax(0, 1fr);
    gap: 0.5rem;
  }
}
</style>
