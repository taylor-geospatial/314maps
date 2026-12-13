<template>
  <div ref="root" class="sa-search-wrap">
    <form
      class="sa-search-shell"
      :class="{ 'is-focused': focused }"
      role="search"
      @submit.prevent="onSubmit"
    >
      <div class="sa-search-core">
        <label for="sa-search-input" class="visually-hidden">{{ $t('sa.home.searchLabel') }}</label>
        <BIconSearch class="sa-search-icon" aria-hidden="true" />
        <input
          id="sa-search-input"
          ref="input"
          :value="modelValue"
          type="search"
          autocomplete="off"
          enterkeyhint="search"
          role="combobox"
          aria-autocomplete="list"
          :aria-expanded="showIsland ? 'true' : 'false'"
          aria-controls="sa-search-island"
          :aria-activedescendant="activeOptionId"
          :placeholder="$t('sa.home.searchPlaceholder')"
          @focus="onFocus"
          @input="onInput"
          @keydown="onKeydown"
        >

        <div class="sa-search-actions">
          <button
            v-if="modelValue"
            type="button"
            class="sa-search-icon-btn"
            :aria-label="$t('sa.home.clearSearch')"
            @click="clear"
          >
            &times;
          </button>
          <button
            v-if="canGeolocate"
            type="button"
            class="sa-search-icon-btn sa-search-geo"
            :class="{ 'is-busy': locating }"
            :title="$t('sa.home.useMyLocation')"
            :aria-label="$t('sa.home.useMyLocation')"
            :disabled="locating"
            @click="useCurrentLocation"
          >
            <BIconGeoAlt aria-hidden="true" />
          </button>
          <kbd v-if="!modelValue && !focused" class="sa-search-kbd" aria-hidden="true">/</kbd>
        </div>
      </div>
    </form>

    <p v-if="geoSuggestion" class="sa-search-hint" role="status">
      <button
        type="button"
        class="sa-search-didyoumean"
        @click="choosePlace(geoSuggestion)"
      >
        {{ $t('sa.home.didYouMean', { place: geoSuggestion.label }) }}
      </button>
    </p>
    <p v-else-if="geoError" class="sa-search-hint" role="alert">{{ geoError }}</p>

    <transition name="sa-island">
      <div
        v-if="showIsland"
        id="sa-search-island"
        class="sa-cmd-island"
        role="listbox"
        :aria-label="$t('sa.home.searchLabel')"
      >
        <div v-if="placeItems.length > 0 || searchingRemote" class="sa-cmd-group">
          <div class="sa-cmd-label">
            <span>{{ $t('sa.home.placesGroup') }}</span>
            <span v-if="searchingRemote" class="sa-cmd-status">{{ $t('sa.home.searchingPlaces') }}</span>
          </div>
          <button
            v-for="(item, idx) in placeItems"
            :id="`sa-opt-${idx}`"
            :key="item.key"
            type="button"
            role="option"
            class="sa-cmd-row"
            :class="{ 'is-active': activeIndex === idx }"
            :aria-selected="activeIndex === idx ? 'true' : 'false'"
            @mousedown.prevent="choosePlace(item.place)"
            @mouseenter="activeIndex = idx"
          >
            <span class="sa-cmd-ico sa-cmd-ico-place" aria-hidden="true">
              <BIconGeoAltFill />
            </span>
            <span class="sa-cmd-body">
              <span class="sa-cmd-title">{{ item.place.label }}</span>
              <span v-if="item.place.subtitle" class="sa-cmd-sub">{{ item.place.subtitle }}</span>
            </span>
            <span class="sa-cmd-badge sa-cmd-badge-place">{{ item.place.kindLabel }}</span>
          </button>
        </div>

        <div v-if="suggestionItems.length > 0" class="sa-cmd-group sa-cmd-group-suggest">
          <div class="sa-cmd-label">
            <span>{{ $t('sa.home.didYouMeanGroup') }}</span>
          </div>
          <button
            v-for="(item, idx) in suggestionItems"
            :id="`sa-opt-${placeItems.length + idx}`"
            :key="item.key"
            type="button"
            role="option"
            class="sa-cmd-row"
            :class="{ 'is-active': activeIndex === placeItems.length + idx }"
            :aria-selected="activeIndex === placeItems.length + idx ? 'true' : 'false'"
            @mousedown.prevent="choosePlace(item.place)"
            @mouseenter="activeIndex = placeItems.length + idx"
          >
            <span class="sa-cmd-ico sa-cmd-ico-suggest" aria-hidden="true">
              <BIconGeoAltFill />
            </span>
            <span class="sa-cmd-body">
              <span class="sa-cmd-title">{{ item.place.label }}</span>
              <span v-if="item.place.subtitle" class="sa-cmd-sub">{{ item.place.subtitle }}</span>
            </span>
            <span class="sa-cmd-badge sa-cmd-badge-suggest">{{ item.place.kindLabel }}</span>
          </button>
        </div>

        <div v-if="datasetItems.length > 0" class="sa-cmd-group">
          <div class="sa-cmd-label">
            <span>{{ $t('sa.home.datasetsGroup') }}</span>
          </div>
          <button
            v-for="(item, idx) in datasetItems"
            :id="`sa-opt-${placeItems.length + suggestionItems.length + idx}`"
            :key="item.key"
            type="button"
            role="option"
            class="sa-cmd-row"
            :class="{ 'is-active': activeIndex === placeItems.length + suggestionItems.length + idx }"
            :aria-selected="activeIndex === placeItems.length + suggestionItems.length + idx ? 'true' : 'false'"
            @mousedown.prevent="chooseDataset(item.entry)"
            @mouseenter="activeIndex = placeItems.length + suggestionItems.length + idx"
          >
            <span class="sa-cmd-ico" :class="item.entry.spatial ? 'sa-cmd-ico-map' : 'sa-cmd-ico-table'" aria-hidden="true">
              <BIconMap v-if="item.entry.spatial" />
              <BIconTable v-else />
            </span>
            <span class="sa-cmd-body">
              <span class="sa-cmd-title">{{ item.entry.title }}</span>
              <span v-if="item.entry.groupTitle" class="sa-cmd-sub">{{ item.entry.groupTitle }}</span>
            </span>
            <span class="sa-cmd-badge" :class="item.entry.spatial ? 'sa-cmd-badge-map' : 'sa-cmd-badge-table'">
              {{ item.entry.spatial ? $t('sa.home.typeMap') : $t('sa.home.typeTable') }}
            </span>
          </button>
        </div>
      </div>
    </transition>
  </div>
</template>

<script>
import { defineComponent } from 'vue';
import BIconGeoAlt from '~icons/bi/geo-alt';
import BIconGeoAltFill from '~icons/bi/geo-alt-fill';
import BIconMap from '~icons/bi/map';
import BIconSearch from '~icons/bi/search';
import BIconTable from '~icons/bi/table';
import { isInStLouisRegion } from '../utils/saConstants';
import {
  geocodeAddress,
  hasCachedAddressLookup,
  loadLocalPlaces,
  looksLikeAddressQuery,
  searchLocalPlaces,
  suggestAddresses,
  warmGazetteer
} from '../utils/saGeocoder';
import { filterEntries } from '../utils/saHome';

const REMOTE_DEBOUNCE_MS = 85;

// Gazetteer hits carry a `match` class (see MATCH_CONFIDENCE in saGazetteer.js).
// These two are below the bar for resolving a briefing on the visitor's behalf:
// a 'suggestion' is a different street name than the one that was typed ("Page
// Blvd" for "Page Ave"), and a 'directional' is one side of a street that only
// exists as a N/S or E/W pair -- picking a side would be a worse failure than
// the not-found was. Both are offered as "Did you mean ...?" instead.
// 'exact' and 'interpolated' resolve normally.
const SUGGESTION_MATCHES = new Set(['suggestion', 'directional']);

function isSuggestionPlace(place) {
  return SUGGESTION_MATCHES.has(place?.match);
}

export default defineComponent({
  name: 'SaSearchBox',
  components: {
    BIconGeoAlt,
    BIconGeoAltFill,
    BIconMap,
    BIconSearch,
    BIconTable
  },
  props: {
    modelValue: {
      type: String,
      default: ''
    },
    entries: {
      type: Array,
      default: () => []
    }
  },
  emits: ['update:modelValue', 'submit', 'selectPlace', 'selectDataset', 'focusSearch', 'placePreview'],
  data() {
    return {
      focused: false,
      localPlaces: [],
      remoteSuggestions: [],
      searchingRemote: false,
      activeIndex: -1,
      locating: false,
      geoError: '',
      geoSuggestion: null
    };
  },
  computed: {
    canGeolocate() {
      return typeof navigator !== 'undefined' && Boolean(navigator.geolocation);
    },
    trimmedQuery() {
      return (this.modelValue || '').trim();
    },
    localMatches() {
      if (this.trimmedQuery.length < 2) {
        return [];
      }
      return searchLocalPlaces(this.localPlaces, this.trimmedQuery, 4);
    },
    confidentRemote() {
      return this.remoteSuggestions.filter(p => !isSuggestionPlace(p));
    },
    belowThresholdRemote() {
      return this.remoteSuggestions.filter(isSuggestionPlace);
    },
    placeItems() {
      const seen = new Set();
      const out = [];
      const add = (place, prefix) => {
        const norm = (place.label || '').toLowerCase().trim();
        if (!norm || seen.has(norm)) {
          return;
        }
        seen.add(norm);
        out.push({ key: `${prefix}-${norm}`, type: 'place', place });
      };
      // Prefer remote street-address suggestions first when query begins with a street number.
      const streetFirst = /^\d{1,5}\s+[a-z]/i.test(this.trimmedQuery);
      if (streetFirst) {
        for (const p of this.confidentRemote) {
          add(p, 'remote');
        }
        for (const p of this.localMatches) {
          add(p, 'local');
        }
      }
      else {
        for (const p of this.localMatches) {
          add(p, 'local');
        }
        for (const p of this.confidentRemote) {
          add(p, 'remote');
        }
      }
      return out.slice(0, 5);
    },
    // Sub-threshold candidates, rendered as their own "Did you mean?" group
    // rather than mixed in with places the engine actually matched.
    suggestionItems() {
      const taken = new Set(this.placeItems.map(item => (item.place.label || '').toLowerCase().trim()));
      const out = [];
      for (const place of this.belowThresholdRemote) {
        const norm = (place.label || '').toLowerCase().trim();
        if (!norm || taken.has(norm)) {
          continue;
        }
        taken.add(norm);
        out.push({ key: `suggest-${norm}`, type: 'place', place });
      }
      return out.slice(0, 4);
    },
    datasetItems() {
      if (this.trimmedQuery.length < 2 || !Array.isArray(this.entries) || this.entries.length === 0) {
        return [];
      }
      return filterEntries(this.entries, { query: this.trimmedQuery })
        .slice(0, 5)
        .map(entry => ({ key: `ds-${entry.url}`, type: 'dataset', entry }));
    },
    allOptions() {
      return [...this.placeItems, ...this.suggestionItems, ...this.datasetItems];
    },
    showIsland() {
      return this.focused && this.trimmedQuery.length >= 2 && (this.allOptions.length > 0 || this.searchingRemote);
    },
    activeOptionId() {
      return this.activeIndex >= 0 && this.activeIndex < this.allOptions.length
        ? `sa-opt-${this.activeIndex}`
        : undefined;
    }
  },
  watch: {
    trimmedQuery(value) {
      this.activeIndex = -1;
      this.geoError = '';
      this.geoSuggestion = null;
      this.scheduleRemoteSuggest(value);
    },
    placeItems: {
      immediate: true,
      handler(items) {
        this.$emit('placePreview', items[0]?.place || null);
      }
    }
  },
  mounted() {
    loadLocalPlaces().then(places => {
      this.localPlaces = places;
    });
    this._warmTimer = setTimeout(() => {
      warmGazetteer();
    }, 600);
    this._onDocPointerDown = event => {
      if (this.$refs.root && !this.$refs.root.contains(event.target)) {
        this.focused = false;
      }
    };
    this._onGlobalKey = event => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      const tag = event.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || event.target?.isContentEditable) {
        return;
      }
      event.preventDefault();
      this.$refs.input?.focus();
    };
    document.addEventListener('pointerdown', this._onDocPointerDown);
    document.addEventListener('keydown', this._onGlobalKey);
  },
  beforeUnmount() {
    clearTimeout(this._suggestTimer);
    clearTimeout(this._warmTimer);
    this._suggestController?.abort();
    this._geocodeController?.abort();
    document.removeEventListener('pointerdown', this._onDocPointerDown);
    document.removeEventListener('keydown', this._onGlobalKey);
  },
  methods: {
    onFocus() {
      this.focused = true;
      this.$emit('focusSearch');
      warmGazetteer();
      if (this.trimmedQuery.length >= 3 && this.remoteSuggestions.length === 0) {
        this.scheduleRemoteSuggest(this.trimmedQuery);
      }
    },
    onInput(event) {
      this.focused = true;
      this.$emit('update:modelValue', event.target.value);
    },
    clear() {
      this._geocodeController?.abort();
      this.remoteSuggestions = [];
      this.geoError = '';
      this.geoSuggestion = null;
      this.$emit('update:modelValue', '');
      this.$refs.input?.focus();
    },
    scheduleRemoteSuggest(query) {
      clearTimeout(this._suggestTimer);
      this._suggestController?.abort();
      this.searchingRemote = false;

      if (!query || query.length < 3 || (!looksLikeAddressQuery(query) && this.localMatches.length >= 4)) {
        this.remoteSuggestions = [];
        return;
      }

      const delay = hasCachedAddressLookup(query) ? 0 : REMOTE_DEBOUNCE_MS;
      this._suggestTimer = setTimeout(async () => {
        const controller = new AbortController();
        this._suggestController = controller;
        this.searchingRemote = delay > 0;
        try {
          const hits = await suggestAddresses(query, controller.signal);
          if (!controller.signal.aborted) {
            this.remoteSuggestions = hits;
          }
        }
        catch {
          if (!controller.signal.aborted) {
            this.remoteSuggestions = [];
          }
        }
        finally {
          if (!controller.signal.aborted) {
            this.searchingRemote = false;
          }
        }
      }, delay);
    },
    onKeydown(event) {
      if (event.key === 'Escape') {
        this.focused = false;
        this.activeIndex = -1;
        return;
      }
      if (!this.showIsland || this.allOptions.length === 0) {
        return;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        this.activeIndex = (this.activeIndex + 1) % this.allOptions.length;
      }
      else if (event.key === 'ArrowUp') {
        event.preventDefault();
        this.activeIndex = this.activeIndex <= 0 ? this.allOptions.length - 1 : this.activeIndex - 1;
      }
    },
    async onSubmit() {
      if (this.activeIndex >= 0 && this.activeIndex < this.allOptions.length) {
        const chosen = this.allOptions[this.activeIndex];
        if (chosen.type === 'place') {
          await this.choosePlace(chosen.place);
        }
        else {
          this.chooseDataset(chosen.entry);
        }
        return;
      }

      // If the user typed an address and pressed Enter right away, resolve it directly.
      if (looksLikeAddressQuery(this.trimmedQuery)) {
        if (this.placeItems.length > 0 && this.datasetItems.length === 0) {
          await this.choosePlace(this.placeItems[0].place);
          return;
        }
        if (/^\d{1,5}\s+[a-z]/i.test(this.trimmedQuery)) {
          this._geocodeController?.abort();
          const controller = new AbortController();
          this._geocodeController = controller;
          this.searchingRemote = true;
          try {
            const hits = await geocodeAddress(this.trimmedQuery, null, controller.signal);
            if (!controller.signal.aborted && hits.length > 0) {
              // A sub-threshold candidate is offered, not resolved: the visitor
              // gets a clickable "Did you mean ...?" where the flat not-found
              // used to be, and the island stays open with the alternatives.
              if (isSuggestionPlace(hits[0])) {
                this.geoError = '';
                this.geoSuggestion = hits[0];
                this.remoteSuggestions = hits;
                return;
              }
              this.focused = false;
              this.geoError = '';
              this.geoSuggestion = null;
              this.$emit('selectPlace', hits[0]);
              return;
            }
            if (!controller.signal.aborted && this.datasetItems.length === 0) {
              this.geoError = `Could not find "${this.trimmedQuery}" in the St. Louis region.`;
            }
          }
          catch {
            // Fall through to dataset search
          }
          finally {
            if (!controller.signal.aborted) {
              this.searchingRemote = false;
            }
          }
        }
      }

      this.focused = false;
      this.$emit('submit');
    },
    async choosePlace(place) {
      this._geocodeController?.abort();
      this.focused = false;
      this.activeIndex = -1;
      this.geoError = '';
      this.geoSuggestion = null;
      if (Number.isFinite(place.lon) && Number.isFinite(place.lat)) {
        this.$emit('selectPlace', place);
        return;
      }
      const controller = new AbortController();
      this._geocodeController = controller;
      this.searchingRemote = true;
      try {
        const hits = await geocodeAddress(place.label, place.magicKey || null, controller.signal);
        if (!controller.signal.aborted && hits.length > 0) {
          this.$emit('selectPlace', hits[0]);
        }
        else if (!controller.signal.aborted) {
          this.geoError = `Could not find "${place.label}" in the St. Louis region.`;
        }
      }
      catch {
        // Ignore aborted or failed lookup
      }
      finally {
        if (!controller.signal.aborted) {
          this.searchingRemote = false;
        }
      }
    },
    chooseDataset(entry) {
      this.focused = false;
      this.activeIndex = -1;
      this.$emit('selectDataset', entry);
    },
    useCurrentLocation() {
      if (!this.canGeolocate) {
        return;
      }
      this.locating = true;
      this.geoError = '';
      navigator.geolocation.getCurrentPosition(
        pos => {
          this.locating = false;
          const lon = pos.coords.longitude;
          const lat = pos.coords.latitude;
          if (!isInStLouisRegion(lon, lat)) {
            this.geoError = 'Your current location is outside the St. Louis region. Try searching a St. Louis address or neighborhood.';
            return;
          }
          this.focused = false;
          this.$emit('selectPlace', {
            kind: 'address',
            kindLabel: 'My location',
            label: `Current location (${lat.toFixed(4)}, ${lon.toFixed(4)})`,
            subtitle: 'St. Louis, MO',
            lon,
            lat,
            source: 'geolocation'
          });
        },
        () => {
          this.locating = false;
          this.geoError = 'Location permission was declined. Enter a St. Louis address, neighborhood, or landmark instead.';
        },
        { enableHighAccuracy: false, timeout: 8000 }
      );
    }
  }
});
</script>

<style lang="scss">
@import "../theme/variables.scss";

.sa-search-wrap {
  position: relative;
  width: 100%;
  max-width: 42rem;
  margin: 0 auto;
}

.sa-search-shell {
  padding: 0;
  border: 1px solid $sa-line-strong;
  border-radius: $sa-radius;
  background-color: $sa-paper;
  box-shadow: none;
  transition:
    border-color $sa-dur-quick $sa-ease-ui,
    box-shadow $sa-dur-quick $sa-ease-ui;

  &.is-focused {
    border-color: $sa-clay;
    background-color: $sa-paper;
    box-shadow: $sa-focus-ring;
  }
}

.sa-search-core {
  position: relative;
  display: flex;
  align-items: center;
  border-radius: $sa-radius;
  background-color: $sa-paper;
  box-shadow: none;

  input {
    width: 100%;
    padding: 0.78rem 5.4rem 0.78rem 2.7rem;
    border: 0;
    border-radius: $sa-radius-lg;
    background: transparent;
    color: $sa-ink;
    font-size: 0.98rem;
    line-height: 1.4;
    text-overflow: ellipsis;

    &::placeholder {
      color: $sa-muted;
    }

    &::-webkit-search-cancel-button {
      display: none;
    }

    &:focus {
      outline: none;
    }
  }
}

.sa-search-icon {
  position: absolute;
  left: 0.95rem;
  color: $sa-muted;
  font-size: 1rem;
  pointer-events: none;
  transition: color $sa-dur-quick $sa-ease-ui;

  .is-focused & {
    color: $sa-clay;
  }
}

.sa-search-actions {
  position: absolute;
  right: 0.5rem;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}

.sa-search-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: $sa-radius;
  background: transparent;
  color: $sa-muted;
  font-size: 1rem;
  line-height: 1;
  cursor: pointer;
  transition:
    background-color $sa-dur-quick $sa-ease-ui,
    color $sa-dur-quick $sa-ease-ui;

  &:hover:not(:disabled) {
    background-color: $sa-sand;
    color: $sa-ink;
  }

  &:focus-visible {
    outline: 2px solid $sa-clay;
    outline-offset: 1px;
  }

  &.is-busy {
    color: $sa-teal;
    opacity: 0.7;
  }
}

.sa-search-geo {
  font-size: 0.9rem;
}

.sa-search-kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 22px;
  padding: 0 6px;
  border-radius: $sa-radius-xs;
  background-color: $sa-canvas;
  box-shadow: inset 0 0 0 1px rgba($sa-ink, 0.1), 0 1px 0 rgba($sa-ink, 0.06);
  color: $sa-muted;
  font-family: $sa-font-mono;
  font-size: 0.72rem;
  font-weight: 500;
  pointer-events: none;
}

.sa-search-hint {
  margin: 0.5rem 0 0;
  color: $sa-clay-dark;
  font-size: 0.82rem;
  text-align: center;
}

.sa-search-didyoumean {
  padding: 0;
  border: 0;
  background: none;
  color: $sa-clay-dark;
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;

  &:hover {
    color: $sa-clay;
  }

  &:focus-visible {
    outline: 2px solid $sa-clay;
    outline-offset: 2px;
    border-radius: $sa-radius-xs;
  }
}

.sa-cmd-island {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  left: 0;
  z-index: 40;
  overflow: hidden;
  border-radius: $sa-radius-lg;
  background-color: $sa-paper;
  box-shadow: $sa-shadow-menu;
  text-align: left;
}

.sa-cmd-group {
  padding: 0.35rem;

  & + & {
    border-top: 1px solid rgba($sa-ink, 0.06);
  }
}

.sa-cmd-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.35rem 0.65rem 0.25rem;
  color: $sa-muted;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.sa-cmd-status {
  color: $sa-teal;
  font-weight: 500;
  letter-spacing: 0;
  text-transform: none;
}

.sa-cmd-row {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  width: 100%;
  padding: 0.5rem 0.65rem;
  border: 0;
  border-radius: $sa-radius-md;
  background: transparent;
  color: $sa-ink;
  text-align: left;
  cursor: pointer;
  transition: background-color $sa-dur-quick $sa-ease-ui;

  &.is-active,
  &:hover {
    background-color: $sa-canvas;
  }

  &:focus-visible {
    outline: 2px solid $sa-clay;
    outline-offset: -2px;
  }
}

.sa-cmd-ico {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  border-radius: $sa-radius-sm;
  font-size: 0.85rem;
}

.sa-cmd-ico-place {
  background-color: $sa-clay-tint;
  color: $sa-clay;
}

.sa-cmd-ico-suggest {
  background-color: $sa-sand;
  color: $sa-clay-dark;
}

.sa-cmd-ico-map {
  background-color: $sa-teal-tint;
  color: $sa-teal;
}

.sa-cmd-ico-table {
  background-color: $sa-sand;
  color: $sa-ink-soft;
}

.sa-cmd-body {
  display: flex;
  flex-direction: column;
  gap: 0.06rem;
  min-width: 0;
  flex: 1 1 auto;
}

.sa-cmd-title {
  overflow: hidden;
  color: $sa-ink;
  font-size: 0.9rem;
  font-weight: 600;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sa-cmd-sub {
  overflow: hidden;
  color: $sa-muted;
  font-size: 0.78rem;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sa-cmd-badge {
  flex-shrink: 0;
  padding: 0.14rem 0.5rem;
  border-radius: $sa-radius-pill;
  font-size: 0.72rem;
  font-weight: 500;
  white-space: nowrap;
}

.sa-cmd-badge-place {
  background-color: $sa-clay-tint;
  color: $sa-clay-dark;
}

.sa-cmd-badge-suggest {
  background-color: $sa-sand;
  color: $sa-clay-dark;
}

.sa-cmd-badge-map {
  background-color: $sa-teal-tint;
  color: $sa-teal-dark;
}

.sa-cmd-badge-table {
  background-color: $sa-sand;
  color: $sa-ink-soft;
}

.sa-island-enter-active,
.sa-island-leave-active {
  transition: opacity $sa-dur-quick $sa-ease-out;
}

.sa-island-enter-from,
.sa-island-leave-to {
  opacity: 0;
}
</style>
