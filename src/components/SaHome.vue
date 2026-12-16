<template>
  <div class="sa-home">
    <section
      class="sa-intro"
      :class="{ 'is-compact': Boolean(activeLocation) }"
      aria-labelledby="sa-home-title"
    >
      <div class="sa-hero-copy">
        <h1 v-show="!activeLocation" id="sa-home-title">{{ $t('sa.home.title') }}</h1>
        <p v-show="!activeLocation" class="sa-intro-lead">{{ lead }}</p>

        <SaSearchBox
          :modelValue="query"
          :entries="entries"
          @update:model-value="setQuery"
          @submit="onSearchSubmit"
          @focus-search="onSearchFocus"
          @place-preview="previewPlace = $event"
          @select-place="selectLocation"
          @select-dataset="openDataset"
        />

        <div
          v-if="!activeLocation && starterPlaces.length > 0"
          class="sa-try-row"
          :class="{ 'is-hidden': Boolean(query) }"
          :aria-label="$t('sa.home.quickTopicsLabel')"
        >
          <span class="sa-try-label">{{ $t('sa.home.tryLabel') }}</span>
          <template v-for="(place, idx) in starterPlaces" :key="place.label">
            <span v-if="idx > 0" class="sa-try-sep" aria-hidden="true">&middot;</span>
            <button
              type="button"
              class="sa-try-link"
              @mouseenter="prewarmLookup"
              @focus="prewarmLookup"
              @click="selectLocation(place)"
            >
              {{ place.label }}
            </button>
          </template>
          <template v-for="topic in starterTopics" :key="`topic-${topic.label}`">
            <span class="sa-try-sep" aria-hidden="true">&middot;</span>
            <button
              type="button"
              class="sa-try-link is-topic"
              @click="selectTopic(topic)"
            >
              {{ topic.label }}
            </button>
          </template>
        </div>

        <p v-if="!activeLocation" class="sa-query-link">
          Open data access:
          <a :href="catalogRootUrl" target="_blank" rel="noopener">Data catalog</a>
          &middot;
          <a :href="llmsUrl">AI query guide (llms.txt)</a>
        </p>
      </div>

      <div v-if="!activeLocation" class="sa-hero-visual">
        <SaVoxelHero
          @interact="prewarmLookup"
          @select-place="selectLocation"
        />
      </div>
    </section>

    <div v-if="locationNotice && !activeLocation" class="sa-location-notice" role="status">
      <span>{{ locationNotice }}</span>
      <button
        type="button"
        class="sa-location-notice-dismiss"
        aria-label="Dismiss notice"
        @click="locationNotice = ''"
      >
        Dismiss
      </button>
    </div>

    <SaAgentQuestions
      v-if="!activeLocation"
      :entries="entries"
      @open-dataset="openDataset"
    />

    <SaLocationBriefing
      v-if="activeLocation"
      :location="activeLocation"
      :briefing="briefing"
      :loading="briefingLoading"
      :error="briefingError"
      :entries="entries"
      :mapState="mapLinkState"
      :lens="activeLens"
      :shareUrl="shareUrl"
      @lens-change="onLensChange"
      @clear="clearLocation"
    />

    <section class="sa-datasets" aria-labelledby="sa-list-heading">
      <h2 id="sa-list-heading" class="visually-hidden">{{ $t('sa.home.listHeading') }}</h2>

      <SaCategoryFilter
        v-if="themeGroups.length > 1"
        :groups="themeGroups"
        :selected="selectedCategory"
        :total="ready ? entries.length : null"
        @select="setCategory"
      />

      <p v-if="activeGroup && activeGroupBlurb" class="sa-category-note">
        {{ activeGroupBlurb }}
        <StacLink :data="activeGroup.link" :title="activeGroup.title" hideIcon>
          {{ $t('sa.home.openCategory', { category: activeGroup.title }) }}
        </StacLink>
      </p>

      <div class="sa-list-bar">
        <div class="sa-list-bar-left">
          <p class="sa-list-summary" role="status">{{ summary }}</p>
          <div
            v-if="activeLocation"
            class="sa-seg sa-seg-sm"
            role="group"
            :style="scopeSegStyle"
          >
            <span class="sa-seg-thumb" aria-hidden="true" />
            <button
              type="button"
              class="sa-seg-btn"
              :aria-pressed="locationOnly ? 'true' : 'false'"
              @click="locationOnly = true"
            >
              {{ $t('sa.home.location.inArea') }}
            </button>
            <button
              type="button"
              class="sa-seg-btn"
              :aria-pressed="!locationOnly ? 'true' : 'false'"
              @click="locationOnly = false"
            >
              {{ $t('sa.home.typeFilter.all') }}
            </button>
          </div>
        </div>

        <div class="sa-list-controls">
          <div
            class="sa-seg"
            role="group"
            :aria-label="$t('sa.home.columns.dataset')"
            :style="typeSegStyle"
          >
            <span class="sa-seg-thumb" aria-hidden="true" />
            <button
              v-for="opt in typeOptions"
              :key="opt"
              type="button"
              class="sa-seg-btn"
              :aria-pressed="typeFilter === opt ? 'true' : 'false'"
              @click="typeFilter = opt"
            >
              {{ $t(`sa.home.typeFilter.${opt}`) }}
            </button>
          </div>

          <label class="sa-sort" for="sa-sort-select">
            <span>{{ $t('sa.home.sortLabel') }}</span>
            <select id="sa-sort-select" v-model="sortKey">
              <option value="">{{ query ? $t('sa.home.sort.relevance') : $t('sa.home.sort.popular') }}</option>
              <option value="updated">{{ $t('sa.home.sort.updated') }}</option>
              <option value="rows">{{ $t('sa.home.sort.rows') }}</option>
              <option value="title">{{ $t('sa.home.sort.title') }}</option>
            </select>
          </label>
        </div>
      </div>

      <p v-if="failed.length > 0 && !indexReady" class="sa-load-warning" role="alert">
        {{ $t('sa.home.loadFailed', { count: failed.length }, failed.length) }}
      </p>

      <div v-if="shown.length > 0" class="sa-list" :class="{ 'sa-list-cats': showCategory }">
        <div class="sa-list-head" aria-hidden="true">
          <span />
          <span>{{ $t('sa.home.columns.dataset') }}</span>
          <span v-if="showCategory">{{ $t('sa.home.columns.category') }}</span>
          <span class="sa-list-head-num">{{ $t('sa.home.columns.updated') }}</span>
          <span />
        </div>
        <ul ref="list">
          <li v-for="item in shown" :key="item.url">
            <SaDatasetRow
              :entry="item"
              :showCategory="showCategory"
              :locationBadge="badgeFor(item)"
              :locationAnswer="answerFor(item)"
              :linkState="item.spatial ? mapLinkState : null"
              :deferMedia="briefingLoading"
            />
          </li>
        </ul>
      </div>
      <div v-else-if="settled && previewPlace" class="sa-place-hint">
        <button type="button" class="sa-place-hint-btn" @click="selectLocation(previewPlace)">
          {{ $t('sa.home.pressEnterPlace', { place: previewPlace.label }) }} &rarr;
        </button>
      </div>
      <div v-else-if="settled" class="sa-empty">
        <p>{{ $t('sa.home.noMatches') }}</p>
        <button type="button" class="sa-btn" @click="resetFilters">
          {{ $t('sa.home.resetFilters') }}
        </button>
      </div>

      <p v-if="listed.length > pageSize" class="sa-more">
        <button type="button" class="sa-btn" @click="expanded = !expanded">
          {{ expanded ? $t('sa.home.showLess') : $t('sa.home.showMore', { count: listed.length }) }}
        </button>
      </p>
    </section>

    <SaCodeAccess :example="example" />
  </div>
</template>

<script>
import { defineAsyncComponent, defineComponent } from 'vue';
import { mapGetters, mapState } from 'vuex';
import homeConfig from '../../config/home.config';
import { getCachedCatalogGroups, loadCatalogIndex } from '../utils/saCatalogIndex';
import {
  allEntries,
  civicInterestScore,
  cleanBlurb,
  closeMatches,
  filterEntries,
  homeGroups,
  parquetSource,
  sortEntries
} from '../utils/saHome';
import {
  DEFAULT_LENS,
  buildLocationRouteQuery,
  buildShareUrl,
  locationNavMode,
  normalizeLens,
  parseLocationQuery,
  parseSearchLocationQuery,
  resolvePlaceFromText,
  sameQueryObject
} from '../utils/saShareUrl';
import SaAgentQuestions from './SaAgentQuestions.vue';
import SaCategoryFilter from './SaCategoryFilter.vue';
import SaCodeAccess from './SaCodeAccess.vue';
import SaDatasetRow from './SaDatasetRow.vue';
import SaSearchBox from './SaSearchBox.vue';
import SaVoxelHero from './SaVoxelHero.vue';
import StacLink from './StacLink.vue';

const SaLocationBriefing = defineAsyncComponent(() => import('./SaLocationBriefing.vue'));

const PAGE_SIZE = 30;
const LOAD_POOL = 12;
const TYPE_OPTIONS = ['all', 'map', 'table'];
const NEIGHBORHOOD_ID_TO_KEY = {
  'overture-buildings': 'buildings',
  parcels: 'parcels',
  floodplain: 'flood',
  'overture-water': 'water',
  parks: 'parks',
  'csb-311-requests': 'calls311',
  crime: 'crime'
};

let duckdbModPromise = null;
function loadDuckdbModule() {
  if (!duckdbModPromise) {
    duckdbModPromise = import('../utils/saDuckdb').catch(err => {
      duckdbModPromise = null;
      throw err;
    });
  }
  return duckdbModPromise;
}

export default defineComponent({
  name: 'SaHome',
  components: {
    SaAgentQuestions,
    SaCategoryFilter,
    SaCodeAccess,
    SaDatasetRow,
    SaLocationBriefing,
    SaSearchBox,
    SaVoxelHero,
    StacLink
  },
  data() {
    return {
      expanded: false,
      pageSize: PAGE_SIZE,
      sortKey: '',
      typeFilter: 'all',
      typeOptions: TYPE_OPTIONS,
      indexGroups: null,
      indexAttempted: false,
      failed: [],
      activeLocation: null,
      activeLens: DEFAULT_LENS,
      briefing: null,
      briefingLoading: false,
      briefingError: '',
      locationNotice: '',
      locationRelevanceFn: null,
      locationOnly: true,
      previewPlace: null
    };
  },
  computed: {
    ...mapState(['stateQueryParameters', 'catalogTitle']),
    ...mapGetters(['catalogs', 'getStac', 'root', 'toBrowserPath']),
    catalogBaseUrl() {
      const rootUrl = this.root?.getAbsoluteUrl?.();
      if (typeof rootUrl === 'string' && rootUrl.includes('catalog.json')) {
        return rootUrl.replace(/\/catalog\.json(?:[?#].*)?$/i, '');
      }
      return homeConfig.catalogBaseUrl;
    },
    catalogRootUrl() {
      return `${this.catalogBaseUrl}/catalog.json`;
    },
    llmsUrl() {
      return homeConfig.llmsUrl;
    },
    query() {
      return typeof this.stateQueryParameters.query === 'string' ? this.stateQueryParameters.query : '';
    },
    selectedCategory() {
      return typeof this.stateQueryParameters.category === 'string' ? this.stateQueryParameters.category : null;
    },
    indexReady() {
      return Array.isArray(this.indexGroups) && this.indexGroups.length > 0;
    },
    groups() {
      if (this.indexReady) {
        return this.indexGroups;
      }
      return homeGroups(this.catalogs, this.getStac);
    },
    themeGroups() {
      return this.groups.filter(group => group.key);
    },
    entries() {
      return allEntries(this.groups);
    },
    ready() {
      return this.indexReady || (this.groups.length > 0 && this.groups.every(group => group.loaded));
    },
    settled() {
      return this.indexReady || (this.ready && this.entries.every(entry => entry.loaded || this.failed.includes(entry.url)));
    },
    lead() {
      if (!this.ready) {
        return this.$t('sa.home.leadLoading');
      }
      const datasets = this.$t('sa.home.datasetCount', { count: this.entries.length }, this.entries.length);
      return this.$t('sa.home.lead', { datasets });
    },
    starterPlaces() {
      return Array.isArray(homeConfig.starterPlaces) ? homeConfig.starterPlaces : [];
    },
    starterTopics() {
      return Array.isArray(homeConfig.starterTopics) ? homeConfig.starterTopics : [];
    },
    activeGroup() {
      return this.selectedCategory
        ? this.themeGroups.find(group => group.id === this.selectedCategory) || null
        : null;
    },
    activeGroupBlurb() {
      return this.activeGroup ? cleanBlurb(this.activeGroup.description, 220) : '';
    },
    showCategory() {
      return !this.selectedCategory && this.themeGroups.length > 1;
    },
    filters() {
      return [this.query, this.selectedCategory, this.typeFilter, this.sortKey, this.activeLocation?.label, this.locationOnly];
    },
    routeLocationSignature() {
      const q = this.$route?.query || {};
      return JSON.stringify([q.at || '', q.place || '', q.label || '', q.lens || '']);
    },
    shareUrl() {
      if (!this.activeLocation) {
        return '';
      }
      const href = typeof window !== 'undefined' ? window.location.href : `${homeConfig.siteUrl}/`;
      return buildShareUrl(href, this.activeLocation, this.activeLens);
    },
    mapLinkState() {
      if (!this.activeLocation) {
        return null;
      }
      return {
        lat: Number(this.activeLocation.lat).toFixed(5),
        lon: Number(this.activeLocation.lon).toFixed(5),
        z: 15,
        pin: this.activeLocation.label
      };
    },
    neighborhoodBytesByKey() {
      const out = {};
      for (const entry of this.entries) {
        const key = NEIGHBORHOOD_ID_TO_KEY[entry.id];
        if (key && Number.isFinite(entry.bytes) && entry.bytes > 0) {
          out[key] = entry.bytes;
        }
      }
      return Object.keys(out).length > 0 ? out : null;
    },
    relevanceMap() {
      const map = new Map();
      if (!this.activeLocation || typeof this.locationRelevanceFn !== 'function') {
        return map;
      }
      for (const entry of this.entries) {
        map.set(entry.id, this.locationRelevanceFn(entry, this.activeLocation, this.briefing));
      }
      return map;
    },
    baseEntries() {
      if (!this.activeLocation) {
        return this.entries;
      }
      const pool = this.locationOnly
        ? this.entries.filter(entry => this.relevanceMap.get(entry.id)?.relevant !== false)
        : this.entries;
      return [...pool].sort((a, b) => {
        const ra = this.relevanceMap.get(a.id)?.rank ?? 50;
        const rb = this.relevanceMap.get(b.id)?.rank ?? 50;
        return (ra - rb) || (civicInterestScore(b) - civicInterestScore(a)) || (a.order - b.order);
      });
    },
    exact() {
      return filterEntries(this.baseEntries, {
        category: this.selectedCategory,
        type: this.typeFilter,
        query: this.query
      });
    },
    close() {
      return this.query && this.settled && this.exact.length === 0
        ? closeMatches(this.baseEntries, {
          category: this.selectedCategory,
          type: this.typeFilter,
          query: this.query
        })
        : [];
    },
    listed() {
      const items = this.exact.length > 0 ? this.exact : this.close;
      const effectiveSort = this.sortKey || (!this.query.trim() && !this.activeLocation ? 'popular' : '');
      return sortEntries(items, effectiveSort);
    },
    shown() {
      return this.expanded ? this.listed : this.listed.slice(0, this.pageSize);
    },
    summary() {
      const count = this.listed.length;
      if (this.close.length > 0) {
        return this.$t('sa.home.summaryClose', { query: this.query.trim(), count }, count);
      }
      if (count === 0 && !this.settled) {
        return this.$t('sa.home.leadLoading');
      }
      if (this.activeLocation && this.locationOnly && !this.query.trim() && !this.selectedCategory && this.typeFilter === 'all') {
        return this.$t('sa.home.summaryLocation', { count, place: this.activeLocation.label }, count);
      }
      if (this.query.trim() || this.selectedCategory || this.typeFilter !== 'all') {
        return this.$t('sa.home.summaryFiltered', { count }, count);
      }
      return this.$t('sa.home.summaryAll', { count }, count);
    },
    typeSegStyle() {
      return {
        '--n': this.typeOptions.length,
        '--idx': Math.max(0, this.typeOptions.indexOf(this.typeFilter))
      };
    },
    scopeSegStyle() {
      return {
        '--n': 2,
        '--idx': this.locationOnly ? 0 : 1
      };
    },
    example() {
      for (const entry of [...this.shown, ...this.entries]) {
        if (entry.dataUrl && !entry.raster) {
          return {
            entry,
            source: { url: entry.dataUrl, spatial: Boolean(entry.spatial), raster: false, crs: entry.crs || null }
          };
        }
        const source = entry.loaded ? parquetSource(entry.stac) : null;
        if (source && !source.raster) {
          return { entry, source };
        }
      }
      return null;
    }
  },
  watch: {
    groups: {
      immediate: true,
      handler(groups) {
        if (this.indexReady || !this.indexAttempted) {
          return;
        }
        this.enqueueCrawl(groups);
      }
    },
    filters() {
      this.expanded = false;
    },
    routeLocationSignature() {
      const parsed = parseLocationQuery(this.$route?.query);
      if (!parsed && this.activeLocation) {
        this.clearLocation({ skipRoute: true });
      }
      else if (parsed) {
        this.syncLocationFromRoute();
      }
    },
    // An open address/place briefing never changes `$route.name` or loads a
    // STAC entity (it's all client-side state on the same home route), so
    // SaHeader.vue's own document.title watcher -- which only reacts to the
    // STAC `title` getter -- has nothing to key off and leaves the tab
    // reading the generic site title the entire time a briefing is open.
    // Safe to set independently here: SaHeader's watcher only re-fires on
    // an actual STAC-entity/root change, neither of which this transition
    // causes, so the two never race for the last write.
    'activeLocation.label'(label) {
      if (label) {
        const title = this.$t('sa.pageTitle', { title: label });
        document.title = title;
        this.setOgTitle(title);
      }
      else {
        const title = this.catalogTitle || '314maps';
        document.title = title;
        this.setOgTitle(title);
      }
    }
  },
  async mounted() {
    await this.loadIndex();
    this.syncLocationFromRoute();
  },
  beforeUnmount() {
    this.pending = [];
    this._resolveController?.abort();
    this._lookupController?.abort();
  },
  methods: {
    // Mirrors SaHeader.vue's own private setMeta() -- duplicated rather than
    // exported from there because that module-scoped helper isn't exposed,
    // and this is the one other place in the app that needs to update the
    // og:title share-preview tag outside of a STAC-entity page change.
    setOgTitle(title) {
      document.getElementById('og-title')?.setAttribute('content', title);
    },
    async loadIndex() {
      const base = this.catalogBaseUrl.replace(/\/+$/, '');
      const cached = getCachedCatalogGroups(base);
      if (cached && cached.length > 0) {
        this.indexGroups = cached;
        this.indexAttempted = true;
        return;
      }
      const hydrated = await loadCatalogIndex(base);
      if (hydrated && hydrated.length > 0) {
        this.indexGroups = hydrated;
        this.indexAttempted = true;
        return;
      }
      this.indexAttempted = true;
      this.enqueueCrawl(this.groups);
    },
    enqueueCrawl(groups) {
      if (!this.queued) {
        this.queued = new Set();
        this.pending = [];
        this.inFlight = 0;
      }
      const urls = [
        ...groups.filter(group => group.key && !group.loaded).map(group => group.key),
        ...allEntries(groups).filter(entry => !entry.loaded).map(entry => entry.url)
      ];
      for (const url of urls) {
        if (!this.queued.has(url)) {
          this.queued.add(url);
          this.pending.push(url);
        }
      }
      this.pump();
    },
    pump() {
      while (this.inFlight < LOAD_POOL && this.pending.length > 0) {
        const url = this.pending.shift();
        this.inFlight += 1;
        this.$store.dispatch('load', { url, omitApi: true })
          .catch(() => null)
          .finally(() => {
            this.inFlight -= 1;
            if (!this.getStac(url)) {
              this.failed.push(url);
            }
            this.pump();
          });
      }
    },
    prewarmLookup() {
      loadDuckdbModule()
        .then(mod => {
          if (typeof mod.locationRelevance === 'function') {
            this.locationRelevanceFn = mod.locationRelevance;
          }
          mod.warmDuckDB?.();
        })
        .catch(() => null);
      import('../utils/saNeighborhood3d')
        .then(mod => {
          mod.prefetchNeighborhoodFooters?.({
            bytesByKey: this.neighborhoodBytesByKey
          });
        })
        .catch(() => null);
    },
    onSearchFocus() {
      this.prewarmLookup();
    },
    onSearchSubmit() {
      if (this.previewPlace && this.exact.length === 0) {
        this.selectLocation(this.previewPlace);
        return;
      }
      this.focusList();
    },
    async syncRouteLocation(place, lens = DEFAULT_LENS) {
      if (!this.$router) {
        return;
      }
      const seq = (this._routeSeq || 0) + 1;
      this._routeSeq = seq;
      // Wait for StacBrowser's stateQueryParameters watcher to flush first (e.g. after clearing .query)
      await this.$nextTick();
      if (this._routeSeq !== seq) {
        return;
      }
      const current = this.$router.currentRoute?.value || this.$route;
      const nextQuery = buildLocationRouteQuery(current?.query || {}, place, lens);
      if (!this.query) {
        delete nextQuery['.query'];
      }
      if (!this.selectedCategory) {
        delete nextQuery['.category'];
      }
      if (sameQueryObject(current?.query || {}, nextQuery)) {
        return;
      }
      const mode = locationNavMode(current?.query || {}, nextQuery);
      const target = { path: current?.path || '/', query: nextQuery };
      await (mode === 'push' ? this.$router.push(target) : this.$router.replace(target)).catch(() => null);
    },
    onLensChange(nextLens) {
      const normalized = normalizeLens(nextLens);
      if (normalized === this.activeLens) {
        return;
      }
      this.activeLens = normalized;
      if (this.activeLocation) {
        this.syncRouteLocation(this.activeLocation, normalized);
      }
    },
    async syncLocationFromRoute() {
      const routeQuery = this.$route?.query || {};
      let parsed = parseLocationQuery(routeQuery);
      let fromWindowSearch = false;

      if (!parsed && typeof window !== 'undefined' && window.location.search) {
        parsed = parseSearchLocationQuery(window.location.search);
        fromWindowSearch = Boolean(parsed);
      }
      if (!parsed) {
        return;
      }

      if (fromWindowSearch && typeof window !== 'undefined' && window.history?.replaceState) {
        const cleanUrl = `${window.location.origin}${window.location.pathname}${window.location.hash || '#/'}`;
        window.history.replaceState(window.history.state, '', cleanUrl);
      }

      if (parsed.kind === 'out-of-bounds') {
        this.locationNotice = '314maps covers the St. Louis region. Try a local street address, neighborhood, or landmark.';
        return;
      }

      if (parsed.kind === 'coords') {
        const sameCoords = this.activeLocation
          && Math.abs(this.activeLocation.lat - parsed.lat) < 0.00005
          && Math.abs(this.activeLocation.lon - parsed.lon) < 0.00005
          && (this.activeLocation.label || '').trim() === (parsed.label || '').trim();
        if (sameCoords) {
          this.activeLens = parsed.lens;
          return;
        }
        const hasLegacyLabel = Boolean(routeQuery.label && !routeQuery.place);
        await this.selectLocation({
          kind: 'address',
          kindLabel: 'Location',
          label: parsed.label,
          lon: parsed.lon,
          lat: parsed.lat,
          source: 'url'
        }, {
          skipRoute: !fromWindowSearch && !hasLegacyLabel,
          lens: parsed.lens
        });
        return;
      }

      if (parsed.kind === 'place') {
        this._resolveController?.abort();
        const controller = new AbortController();
        this._resolveController = controller;
        try {
          const resolved = await resolvePlaceFromText(parsed.query, {
            starterPlaces: this.starterPlaces,
            signal: controller.signal
          });
          if (!controller.signal.aborted) {
            if (resolved) {
              await this.selectLocation(resolved, { lens: parsed.lens });
            }
            else {
              this.locationNotice = `Could not find "${parsed.query}" in the St. Louis region.`;
            }
          }
        }
        catch (err) {
          if (!controller.signal.aborted && err?.name !== 'AbortError') {
            console.warn('Could not resolve shared place URL:', err);
            this.locationNotice = `Could not find "${parsed.query}" in the St. Louis region.`;
          }
        }
      }
    },
    async selectLocation(place, { skipRoute = false, lens = DEFAULT_LENS } = {}) {
      if (!place || !Number.isFinite(place.lon) || !Number.isFinite(place.lat)) {
        return;
      }
      this._resolveController?.abort();
      this._lookupController?.abort();
      const controller = new AbortController();
      this._lookupController = controller;

      this.activeLocation = place;
      this.activeLens = normalizeLens(lens);
      this.briefing = null;
      this.briefingError = '';
      this.locationNotice = '';
      this.briefingLoading = true;
      this.locationOnly = true;
      this.previewPlace = null;

      if (this.query) {
        this.setQuery(null);
      }

      if (!skipRoute) {
        this.syncRouteLocation(place, this.activeLens);
      }

      try {
        const duckdbMod = await loadDuckdbModule();
        if (typeof duckdbMod.locationRelevance === 'function') {
          this.locationRelevanceFn = duckdbMod.locationRelevance;
        }
        const result = await duckdbMod.lookupLocation(place, {
          entries: this.entries,
          signal: controller.signal,
          onStage: stageData => {
            if (!controller.signal.aborted) {
              this.briefing = stageData;
            }
          }
        });
        if (!controller.signal.aborted) {
          this.briefing = result;
        }
      }
      catch (err) {
        if (!controller.signal.aborted) {
          console.warn('Location briefing failed:', err);
          this.briefingError = this.$t('sa.home.location.error');
        }
      }
      finally {
        if (!controller.signal.aborted) {
          this.briefingLoading = false;
        }
      }
    },
    clearLocation({ skipRoute = false } = {}) {
      this._resolveController?.abort();
      this._lookupController?.abort();
      this.activeLocation = null;
      this.activeLens = DEFAULT_LENS;
      this.briefing = null;
      this.briefingLoading = false;
      this.briefingError = '';
      this.locationNotice = '';
      if (!skipRoute) {
        this.syncRouteLocation(null);
      }
    },
    badgeFor(entry) {
      if (!this.activeLocation) {
        return null;
      }
      return this.relevanceMap.get(entry.id)?.badge || null;
    },
    answerFor(entry) {
      if (!this.activeLocation) {
        return null;
      }
      return this.relevanceMap.get(entry.id)?.answer || null;
    },
    openDataset(entry) {
      if (!entry?.link) {
        return;
      }
      const path = this.toBrowserPath(entry.link);
      const normalized = path.startsWith('/') ? path : `/${path || ''}`;
      if (entry.spatial && this.mapLinkState) {
        const query = {};
        for (const [k, v] of Object.entries(this.mapLinkState)) {
          query[`.${k}`] = v;
        }
        this.$router.push({ path: normalized, query });
      }
      else {
        this.$router.push(normalized);
      }
    },
    // A topic chip searches datasets rather than opening a briefing: it fills
    // the search box, which is also what typing the word would do.
    selectTopic(topic) {
      const text = typeof topic?.query === 'string' ? topic.query : '';
      if (!text) {
        return;
      }
      this.clearLocation();
      this.setQuery(text);
    },
    setQuery(value) {
      const cleaned = typeof value === 'string' && value.length > 0 ? value : null;
      if (cleaned) {
        this.locationNotice = '';
      }
      this.$store.commit('updateState', { type: 'query', value: cleaned });
    },
    setCategory(id) {
      this.$store.commit('updateState', { type: 'category', value: id || null });
    },
    resetFilters() {
      this.setQuery(null);
      this.setCategory(null);
      this.typeFilter = 'all';
      this.clearLocation();
    },
    focusList() {
      this.$refs.list?.querySelector('a')?.focus();
    }
  }
});
</script>

<style lang="scss">
@import 'bootstrap/scss/mixins';
@import "../theme/variables.scss";

#stac-browser .sa-home {
  padding-bottom: 2rem;
}

.sa-intro {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.12fr);
  align-items: start;
  gap: 1.75rem 2.25rem;
  padding: 2rem 0 2rem;
  text-align: left;

  &.is-compact {
    grid-template-columns: minmax(0, 1fr);
    padding: 1rem 0 1.1rem;

    .sa-search-wrap {
      max-width: 680px;
    }
  }

  @include media-breakpoint-down(lg) {
    grid-template-columns: minmax(0, 1fr);
    gap: 1.25rem;
    padding: 1.35rem 0 1.35rem;
  }
}

.sa-hero-copy {
  min-width: 0;
  padding-top: 0.35rem;

  .sa-intro.is-compact & {
    padding-top: 0;
  }

  .sa-search-wrap {
    margin: 0;
  }
}

.sa-hero-visual {
  min-width: 0;
}

#stac-browser .sa-intro h1 {
  margin: 0 0 0.65rem;
  color: $sa-ink;
  font-family: $sa-font-display;
  font-size: clamp(1.85rem, 3.1vw, 2.45rem);
  font-weight: 700;
  line-height: 1.14;
  letter-spacing: -0.025em;
}

.sa-intro-lead {
  max-width: 46ch;
  margin: 0 0 1.25rem;
  color: $sa-ink-soft;
  font-size: 0.98rem;
  line-height: 1.55;

  @include media-breakpoint-down(md) {
    display: none;
  }
}

// Reserved height prevents ~37px layout jump while typing an address.
.sa-try-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.2rem 0.45rem;
  min-height: 1.75rem;
  margin: 0.75rem 0 0;
  font-size: 0.85rem;
  color: $sa-muted;

  &.is-hidden {
    visibility: hidden;
  }
}

.sa-try-label {
  font-weight: 500;
  color: $sa-muted;
}

.sa-try-sep {
  color: $sa-line-strong;
}

.sa-try-link {
  padding: 0;
  border: 0;
  background: transparent;
  color: $sa-ink;
  font-size: 0.85rem;
  font-weight: 600;
  text-decoration: underline;
  text-decoration-color: rgba($sa-clay, 0.4);
  text-underline-offset: 3px;
  cursor: pointer;
  transition: color $sa-dur-quick $sa-ease-ui, text-decoration-color $sa-dur-quick $sa-ease-ui;

  &:hover {
    color: $sa-clay-dark;
    text-decoration-color: $sa-clay;
  }

  &:focus-visible {
    outline: 2px solid $sa-clay;
    outline-offset: 2px;
    border-radius: 3px;
  }

  // A topic chip searches datasets rather than opening a place, so it reads
  // as a subject (lower-case, teal rule) not a proper noun.
  &.is-topic {
    color: $sa-teal-dark;
    text-decoration-color: rgba($sa-teal, 0.45);

    &:hover {
      color: $sa-teal-dark;
      text-decoration-color: $sa-teal;
    }
  }
}

.sa-query-link {
  max-width: 54ch;
  margin: 0.65rem 0 0;
  color: $sa-muted;
  font-size: 0.81rem;
  line-height: 1.5;

  a {
    color: $sa-teal;
    font-weight: 500;
    text-decoration: underline;
    text-decoration-color: rgba($sa-teal, 0.35);
    text-underline-offset: 2px;
    transition: color $sa-dur-quick $sa-ease-ui, text-decoration-color $sa-dur-quick $sa-ease-ui;

    &:hover {
      color: $sa-teal-dark;
      text-decoration-color: $sa-teal-dark;
    }

    &:focus-visible {
      outline: 2px solid $sa-teal;
      outline-offset: 2px;
      border-radius: 3px;
    }
  }
}

#stac-browser .sa-category-note {
  max-width: 76ch;
  margin: 0 0 0.9rem;
  color: $sa-ink-soft;
  font-size: 0.9rem;
  line-height: 1.55;

  a {
    color: $sa-clay-dark;
    font-weight: 600;
    text-decoration: underline;
    white-space: nowrap;
  }
}

.sa-list-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem 1rem;
  margin-bottom: 0.75rem;
}

.sa-list-bar-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
}

.sa-list-summary {
  margin: 0;
  color: $sa-ink;
  font-size: 0.92rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums lining-nums;
}

.sa-list-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
}

.sa-seg {
  position: relative;
  display: inline-grid;
  grid-template-columns: repeat(var(--n, 3), minmax(0, 1fr));
  padding: 3px;
  border-radius: $sa-radius-md;
  background-color: $sa-sand;
  box-shadow: inset 0 0 0 1px rgba($sa-ink, 0.06);
}

.sa-seg-thumb {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc((100% - 6px) / var(--n, 3));
  border-radius: $sa-radius-sm;
  background-color: $sa-paper;
  box-shadow: $sa-shadow-control;
  transform: translateX(calc(var(--idx, 0) * 100%));
  transition: transform $sa-dur-mid $sa-ease-spring;
  pointer-events: none;
}

.sa-seg-btn {
  position: relative;
  z-index: 1;
  min-width: 62px;
  padding: 0.3rem 0.65rem;
  border: 0;
  border-radius: $sa-radius-sm;
  background: transparent;
  color: $sa-ink-soft;
  font-size: 0.8rem;
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
  cursor: pointer;
  transition: color $sa-dur-quick $sa-ease-ui;

  &[aria-pressed="true"] {
    color: $sa-ink;
  }

  &:focus-visible {
    outline: 2px solid $sa-clay;
    outline-offset: 1px;
  }
}

.sa-seg-sm .sa-seg-btn {
  min-width: 82px;
  padding: 0.24rem 0.55rem;
  font-size: 0.76rem;
}

.sa-sort {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  margin: 0;
  color: $sa-muted;
  font-size: 0.82rem;
  font-weight: 500;

  select {
    max-width: 100%;
    padding: 0.36rem 0.65rem;
    border: 1px solid $sa-line;
    border-radius: $sa-radius;
    background-color: $sa-paper;
    color: $sa-ink;
    font-size: 0.82rem;
    font-weight: 500;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid $sa-clay;
      outline-offset: 1px;
    }
  }
}

.sa-location-notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem 1rem;
  margin: 0 0 1.25rem;
  padding: 0.7rem 1rem;
  border-radius: $sa-radius;
  border: 1px solid $sa-line;
  border-left: 3px solid $sa-clay;
  background-color: $sa-paper;
  color: $sa-ink;
  font-size: 0.86rem;
}

.sa-location-notice-dismiss {
  padding: 0.24rem 0.6rem;
  border: 1px solid $sa-line;
  border-radius: $sa-radius-sm;
  background-color: $sa-canvas;
  color: $sa-ink-soft;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    background-color: $sa-sand;
    color: $sa-ink;
  }

  &:focus-visible {
    outline: 2px solid $sa-clay;
    outline-offset: 2px;
  }
}

.sa-load-warning {
  margin: 0 0 0.75rem;
  padding: 0.55rem 0.85rem;
  border-radius: $sa-radius;
  border-left: 3px solid $sa-danger;
  background-color: $sa-paper;
  border: 1px solid $sa-line;
  color: $sa-danger;
  font-size: 0.85rem;
}

.sa-list {
  overflow: hidden;
  border-radius: $sa-radius-lg;
  background-color: $sa-paper;
  border: 1px solid $sa-line;

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li + li {
    border-top: 1px solid rgba($sa-ink, 0.06);
  }
}

.sa-list-head {
  display: grid;
  grid-template-columns: $sa-row-columns-nocat;
  gap: 0 0.9rem;
  padding: 0.52rem 0.95rem;
  border-bottom: 1px solid $sa-line;
  background-color: rgba($sa-canvas, 0.6);
  color: $sa-muted;
  font-size: 0.78rem;
  font-weight: 600;

  .sa-list-cats & {
    grid-template-columns: $sa-row-columns;
  }

  @include media-breakpoint-down(lg) {
    display: none;
  }
}

.sa-list-head-num {
  text-align: right;
}

.sa-place-hint {
  padding: 1.15rem 1.25rem;
  border-radius: $sa-radius-lg;
  background-color: $sa-paper;
  border: 1px solid $sa-line;
  text-align: center;
}

.sa-place-hint-btn {
  padding: 0.45rem 0.9rem;
  border: 0;
  border-radius: $sa-radius;
  background-color: $sa-clay-tint;
  color: $sa-clay-dark;
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    background-color: $sa-clay;
    color: $sa-paper;
  }
}

.sa-empty {
  padding: 2rem 1.5rem;
  border-radius: $sa-radius-lg;
  background-color: $sa-paper;
  border: 1px solid $sa-line;
  color: $sa-ink-soft;
  text-align: center;

  p {
    margin: 0 0 0.9rem;
  }
}

#stac-browser .sa-more {
  margin: 1.1rem 0 0;
  text-align: center;
}

.sa-btn {
  min-height: 2.35rem;
  padding: 0.42rem 1rem;
  border: 1px solid $sa-line;
  border-radius: $sa-radius;
  background-color: $sa-paper;
  color: $sa-clay-dark;
  font-size: 0.86rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color $sa-dur-quick $sa-ease-ui,
    color $sa-dur-quick $sa-ease-ui,
    border-color $sa-dur-quick $sa-ease-ui;

  &:hover {
    background-color: $sa-clay;
    border-color: $sa-clay;
    color: $sa-paper;
  }

  &:focus-visible {
    outline: 2px solid $sa-clay;
    outline-offset: 2px;
  }
}
</style>
