<template>
  <b-offcanvas
    initial-animation
    id="sidebar"
    :model-value="modelValue"
    @update:model-value="emit"
    :title="$t('browse')"
    teleport-to="#stac-browser"
    footer-class="offcanvas-footer"
  >
    <template #default>
      <nav v-if="useInstantNav" class="sa-sidebar-nav" :aria-label="$t('sa.browseTree')">
        <router-link
          to="/"
          class="sa-sb-home"
          :class="{ 'is-active': isRoot }"
          @click="emit(false)"
        >
          <BIconGridFill class="sa-sb-home-ico" aria-hidden="true" />
          <span>{{ $t('sa.home.allCategories') }}</span>
          <span class="sa-sb-count">{{ totalDatasets }}</span>
        </router-link>

        <ul class="sa-sb-groups">
          <li
            v-for="group in sidebarCategories"
            :key="group.id"
            class="sa-sb-group"
            :class="{ 'is-open': isExpanded(group.id) }"
          >
            <button
              type="button"
              class="sa-sb-cat-btn"
              :class="{ 'is-current': isGroupActive(group) }"
              :aria-expanded="isExpanded(group.id) ? 'true' : 'false'"
              :aria-controls="`sa-sb-panel-${group.id}`"
              @click="toggleGroup(group.id)"
            >
              <BIconChevronRight class="sa-sb-chev" aria-hidden="true" />
              <span class="sa-sb-cat-title">{{ group.title }}</span>
              <span class="sa-sb-count">{{ group.entries.length }}</span>
            </button>

            <ul
              v-if="isExpanded(group.id)"
              :id="`sa-sb-panel-${group.id}`"
              class="sa-sb-items"
            >
              <li class="sa-sb-item sa-sb-item-overview">
                <StacLink
                  :data="group.link"
                  :title="group.title"
                  class="sa-sb-link sa-sb-overview-link"
                  hideIcon
                >
                  <span>{{ $t('sa.home.openCategory', { category: group.title }) }}</span>
                  <span aria-hidden="true">&rsaquo;</span>
                </StacLink>
              </li>
              <li
                v-for="entry in group.entries"
                :key="entry.id"
                class="sa-sb-item"
              >
                <StacLink
                  :data="entry.link"
                  :title="entry.title"
                  class="sa-sb-link"
                  :class="{ 'is-active': isEntryActive(entry) }"
                  hideIcon
                >
                  <span
                    class="sa-sb-dot"
                    :class="entry.spatial ? 'is-map' : 'is-table'"
                    :title="entry.raster ? $t('sa.home.typeImagery') : (entry.spatial ? $t('sa.home.typeMap') : $t('sa.home.typeTable'))"
                    aria-hidden="true"
                  />
                  <span class="sa-sb-item-title">{{ entry.title }}</span>
                </StacLink>
              </li>
            </ul>
          </li>
        </ul>
      </nav>
      <template v-else>
        <Loading v-if="loading" />
        <Tree v-else-if="root" :item="root" :path="parents" />
      </template>
    </template>
    <template v-if="allowSelectCatalog" #footer>
      <b-button class="switch-catalog" variant="light">
        <router-link to="/"><b-icon-arrow-left-right /> {{ $t('sidebar.switchCatalog') }}</router-link>
      </b-button>
    </template>
  </b-offcanvas>
</template>

<script>
import { BOffcanvas } from 'bootstrap-vue-next';
import { mapGetters, mapState } from 'vuex';
import BIconChevronRight from '~icons/bi/chevron-right';
import BIconGridFill from '~icons/bi/grid-fill';
import homeConfig from '../../config/home.config';
import {
  buildSidebarCategories,
  getCachedCatalogGroups,
  loadCatalogIndex
} from '../utils/saCatalogIndex';
import { hydrateFromIndex } from '../utils/saHome';
import Loading from './Loading.vue';
import StacLink from './StacLink.vue';
import Tree from './Tree.vue';

export default {
  name: 'Sidebar',
  components: {
    BIconChevronRight,
    BIconGridFill,
    BOffcanvas,
    Loading,
    StacLink,
    Tree
  },
  props: {
    modelValue: {
      type: Boolean,
      required: true
    }
  },
  emits: ['update:modelValue'],
  data() {
    return {
      loading: false,
      liveGroups: null,
      fallbackGroups: null,
      expandedGroups: {}
    };
  },
  computed: {
    ...mapState(['allowSelectCatalog', 'data', 'parents', 'url']),
    ...mapGetters(['isRoot', 'root']),
    catalogBaseUrl() {
      const rootUrl = this.root?.getAbsoluteUrl?.();
      if (typeof rootUrl === 'string' && rootUrl.includes('catalog.json')) {
        return rootUrl.replace(/\/catalog\.json(?:[?#].*)?$/i, '');
      }
      return homeConfig.catalogBaseUrl;
    },
    useInstantNav() {
      return !this.allowSelectCatalog;
    },
    activeGroups() {
      return this.liveGroups || getCachedCatalogGroups(this.catalogBaseUrl) || this.fallbackGroups || [];
    },
    sidebarCategories() {
      return buildSidebarCategories(this.activeGroups);
    },
    totalDatasets() {
      return this.sidebarCategories.reduce((sum, g) => sum + g.entries.length, 0);
    },
    currentUrl() {
      return this.data?.getAbsoluteUrl?.() || this.url || '';
    }
  },
  watch: {
    modelValue: {
      immediate: true,
      async handler(visible) {
        if (visible) {
          document.body.classList.add('sidebar');
          this.syncFromCache();
          this.expandCurrentCategory();
          if (this.useInstantNav) {
            this.refreshIndexInBackground();
          }
          else {
            try {
              this.loading = true;
              await this.$store.dispatch('loadParents');
            }
            finally {
              this.loading = false;
            }
          }
        }
        else {
          document.body.classList.remove('sidebar');
        }
      }
    },
    $route() {
      // Close sidebar when route changes
      this.emit(false);
    }
  },
  methods: {
    emit(value) {
      this.$emit('update:modelValue', value);
    },
    syncFromCache() {
      const cached = getCachedCatalogGroups(this.catalogBaseUrl);
      if (cached && cached !== this.liveGroups) {
        this.liveGroups = cached;
      }
    },
    async refreshIndexInBackground() {
      if (this.liveGroups || getCachedCatalogGroups(this.catalogBaseUrl)) {
        return;
      }
      this.loading = this.sidebarCategories.length === 0;
      try {
        const loaded = await loadCatalogIndex(this.catalogBaseUrl);
        if (loaded) {
          this.liveGroups = loaded;
          this.expandCurrentCategory();
          return;
        }
        if (!this.fallbackGroups) {
          const mod = await import('../../scripts/index-fallback.json');
          this.fallbackGroups = hydrateFromIndex(mod.default || mod, this.catalogBaseUrl);
          this.expandCurrentCategory();
        }
      }
      finally {
        this.loading = false;
      }
    },
    isExpanded(groupId) {
      return Boolean(this.expandedGroups[groupId]);
    },
    toggleGroup(groupId) {
      this.expandedGroups = {
        ...this.expandedGroups,
        [groupId]: !this.expandedGroups[groupId]
      };
    },
    isEntryActive(entry) {
      if (!entry) {
        return false;
      }
      if (this.data?.id && this.data.id === entry.id) {
        return true;
      }
      return Boolean(this.currentUrl && entry.url && this.currentUrl === entry.url);
    },
    isGroupActive(group) {
      if (!group) {
        return false;
      }
      if (this.data?.id && this.data.id === group.id) {
        return true;
      }
      return group.entries.some(entry => this.isEntryActive(entry));
    },
    expandCurrentCategory() {
      const match = this.sidebarCategories.find(group => this.isGroupActive(group));
      if (match && !this.expandedGroups[match.id]) {
        this.expandedGroups = {
          ...this.expandedGroups,
          [match.id]: true
        };
      }
    }
  }
};
</script>

<style lang="scss">
@import 'bootstrap/scss/mixins';
@import "../theme/variables.scss";

#stac-browser #sidebar {
  width: 380px;
  max-width: 92vw;
  padding-top: var(--sb-header-margin);
  background-color: $sa-canvas;
  border-right: 1px solid $sa-line;

  @include media-breakpoint-down(md) {
    width: 100%;
    max-width: 100%;
  }

  .offcanvas-header {
    padding: 0.75rem 1rem;
    border-bottom: 1px solid $sa-line;
    background-color: $sa-paper;

    .offcanvas-title {
      font-size: 1.05rem;
      font-weight: 700;
      letter-spacing: -0.01em;
      color: $sa-ink;
    }
  }

  .offcanvas-body {
    padding: 0.75rem 0.75rem 1.5rem;
  }

  .offcanvas-footer {
    border-top: 1px solid $sa-line;

    .switch-catalog {
      width: 100%;
      border-radius: 0;
    }
  }
}

.sa-sidebar-nav {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.sa-sb-home {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  padding: 0.55rem 0.75rem;
  border-radius: $sa-radius;
  background-color: $sa-paper;
  box-shadow: $sa-shadow-control;
  color: $sa-ink;
  font-size: 0.88rem;
  font-weight: 600;
  text-decoration: none;
  transition: background-color $sa-dur-quick $sa-ease-ui, color $sa-dur-quick $sa-ease-ui;

  &:hover {
    background-color: $sa-teal-tint;
    color: $sa-teal-dark;
  }

  &.is-active {
    background-color: $sa-teal;
    color: $sa-paper;
    box-shadow: $sa-shadow-teal;

    .sa-sb-count {
      background-color: rgba(255, 255, 255, 0.2);
      color: $sa-paper;
    }
  }
}

.sa-sb-home-ico {
  font-size: 0.9rem;
  flex-shrink: 0;
}

.sa-sb-groups {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.sa-sb-group {
  border-radius: $sa-radius;
  background-color: $sa-paper;
  box-shadow: $sa-shadow-control;
  overflow: hidden;
}

.sa-sb-cat-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  padding: 0.58rem 0.7rem;
  border: 0;
  background: transparent;
  color: $sa-ink;
  font-size: 0.87rem;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  transition: background-color $sa-dur-quick $sa-ease-ui, color $sa-dur-quick $sa-ease-ui;

  &:hover {
    background-color: rgba($sa-canvas, 0.9);
    color: $sa-clay-dark;
  }

  &:focus-visible {
    outline: none;
    box-shadow: inset 0 0 0 2px $sa-clay;
  }

  &.is-current {
    color: $sa-teal-dark;
  }
}

.sa-sb-chev {
  font-size: 0.78rem;
  color: $sa-muted;
  flex-shrink: 0;
  transition: transform $sa-dur-quick $sa-ease-ui, color $sa-dur-quick $sa-ease-ui;

  .sa-sb-group.is-open & {
    transform: rotate(90deg);
    color: $sa-teal;
  }
}

.sa-sb-cat-title {
  flex: 1 1 auto;
  min-width: 0;
  line-height: 1.3;
}

.sa-sb-count {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 19px;
  padding: 0 6px;
  border-radius: $sa-radius-pill;
  background-color: $sa-sand;
  color: $sa-muted;
  font-family: $sa-font-mono;
  font-size: 0.72rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.sa-sb-items {
  list-style: none;
  margin: 0;
  padding: 0.25rem 0 0.35rem;
  border-top: 1px solid $sa-line;
  background-color: rgba($sa-canvas, 0.45);
}

.sa-sb-item {
  margin: 0;
}

#stac-browser .sa-sb-link {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.38rem 0.75rem 0.38rem 1.45rem;
  color: $sa-ink-soft;
  font-size: 0.83rem;
  line-height: 1.32;
  text-decoration: none;
  transition: background-color $sa-dur-quick $sa-ease-ui, color $sa-dur-quick $sa-ease-ui;

  &:hover {
    background-color: $sa-teal-tint;
    color: $sa-teal-dark;
  }

  &.is-active {
    background-color: $sa-clay-tint;
    color: $sa-clay-dark;
    font-weight: 600;
  }
}

#stac-browser .sa-sb-overview-link {
  justify-content: space-between;
  padding-top: 0.32rem;
  padding-bottom: 0.4rem;
  margin-bottom: 0.15rem;
  border-bottom: 1px solid rgba($sa-ink, 0.06);
  color: $sa-teal;
  font-size: 0.78rem;
  font-weight: 600;
}

.sa-sb-dot {
  width: 6px;
  height: 6px;
  border-radius: $sa-radius-pill;
  flex-shrink: 0;

  &.is-map {
    background-color: $sa-teal;
  }

  &.is-table {
    background-color: $sa-muted;
  }
}

.sa-sb-item-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
