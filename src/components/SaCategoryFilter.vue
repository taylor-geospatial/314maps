<template>
  <div class="sa-filters-wrap">
    <div class="sa-filters" role="tablist" :aria-label="$t('sa.home.categoryFilter')">
      <button
        type="button"
        role="tab"
        class="sa-filter"
        :aria-selected="!selected ? 'true' : 'false'"
        @click="$emit('select', null)"
      >
        <span>{{ $t('sa.home.allCategories') }}</span>
        <span v-if="total !== null" class="sa-filter-count">{{ total }}</span>
      </button>
      <button
        v-for="group in groups"
        :key="group.key"
        type="button"
        role="tab"
        class="sa-filter"
        :aria-selected="selected === group.id ? 'true' : 'false'"
        @click="$emit('select', selected === group.id ? null : group.id)"
      >
        <span>{{ group.title }}</span>
        <span v-if="group.loaded" class="sa-filter-count">{{ group.entries.length }}</span>
      </button>
    </div>
  </div>
</template>

<script>
import { defineComponent } from 'vue';

export default defineComponent({
  name: 'SaCategoryFilter',
  props: {
    groups: {
      type: Array,
      default: () => []
    },
    selected: {
      type: String,
      default: null
    },
    total: {
      type: Number,
      default: null
    }
  },
  emits: ['select']
});
</script>

<style lang="scss">
@import "../theme/variables.scss";

.sa-filters-wrap {
  margin-bottom: 1rem;
  border-bottom: 1px solid $sa-line;
}

.sa-filters {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 0.25rem;
  overflow-x: auto;
  scrollbar-width: none;
  padding-right: 1.5rem;
  -webkit-mask-image: linear-gradient(to right, black 94%, transparent 100%);
  mask-image: linear-gradient(to right, black 94%, transparent 100%);

  &::-webkit-scrollbar {
    display: none;
  }
}

.sa-filter {
  position: relative;
  display: inline-flex;
  align-items: baseline;
  gap: 0.35rem;
  padding: 0.5rem 0.65rem 0.62rem;
  border: 0;
  background: transparent;
  color: $sa-muted;
  font-size: 0.85rem;
  font-weight: 500;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
  transition: color $sa-dur-quick $sa-ease-ui;

  &::after {
    content: "";
    position: absolute;
    right: 0.5rem;
    bottom: 0;
    left: 0.5rem;
    height: 2px;
    border-radius: 2px 2px 0 0;
    background-color: transparent;
    transition: background-color $sa-dur-quick $sa-ease-ui;
  }

  &:hover {
    color: $sa-ink;
  }

  &[aria-selected="true"] {
    color: $sa-ink;
    font-weight: 600;

    &::after {
      background-color: $sa-clay;
    }

    .sa-filter-count {
      color: $sa-clay-dark;
    }
  }

  &:focus-visible {
    outline: none;
    box-shadow: inset 0 0 0 2px $sa-clay;
    border-radius: $sa-radius-sm;
  }
}

.sa-filter-count {
  color: $sa-muted;
  font-size: 0.76rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums lining-nums;
}
</style>
