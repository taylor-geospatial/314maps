<template>
  <section class="sa-snapshot" aria-labelledby="sa-snap-title">
    <header class="sa-snap-head">
      <div class="sa-snap-ident">
        <!-- The place name is the H1: a screen-reader user arriving on a
             briefing used to hear the site's generic tagline and never be told
             which address they were looking at. The home page's tagline H1 is
             display:none while a briefing is open, so only this one is exposed.
             (The static /places/ pages already use the place name -- see
             generate-seo.mjs -- and question pages keep H1 = the finding.) -->
        <h1 id="sa-snap-title" class="sa-snap-place">{{ location.label }}</h1>
        <!-- A block-interpolated hit (the typed house number fell inside a
             scanned street segment, not an exact parcel match) must never
             read with the same confidence as an exact address. This is
             independent of placeSubtitle below, which deliberately suppresses
             itself for every address kind -- that suppression is wrong for
             exactly this one case, where the subtitle is the only place this
             fact is stated. -->
        <p v-if="approximateNote" class="sa-snap-approx">{{ approximateNote }}</p>
        <!-- A landmark or neighborhood briefing's title is a name, not a
             location: "Gateway Arch" alone never says where it is. The
             gazetteer/places row already carries the resolved descriptor. -->
        <p v-if="placeSubtitle" class="sa-snap-subtitle">{{ placeSubtitle }}</p>
        <p class="sa-snap-meta">
          <template v-if="metaSegments.length > 0">
            <template v-for="(seg, idx) in metaSegments" :key="seg.key">
              <span v-if="idx > 0" class="sa-snap-sep" aria-hidden="true">&middot;</span>
              <StacLink
                v-if="seg.entry"
                :data="seg.entry.link"
                :title="seg.entry.title"
                :state="seg.spatial ? mapState : null"
                class="sa-snap-meta-link"
                hideIcon
              >
                {{ seg.text }}
              </StacLink>
              <span v-else>{{ seg.text }}</span>
            </template>
          </template>
          <span v-else>{{ statusText }}</span>
        </p>
      </div>

      <div class="sa-snap-actions">
        <button
          type="button"
          class="sa-snap-btn sa-snap-copy"
          :class="{ 'is-copied': copiedLink }"
          :aria-label="copiedLink ? 'Link copied to clipboard' : 'Copy link to this address'"
          @click="copyShareLink"
        >
          <BIconCheck2 v-if="copiedLink" class="sa-snap-btn-icon" aria-hidden="true" />
          <BIconLink45deg v-else class="sa-snap-btn-icon" aria-hidden="true" />
          <span aria-live="polite">{{ copiedLink ? 'Copied' : 'Copy link' }}</span>
        </button>

        <div ref="exportWrap" class="sa-export-wrap">
          <button
            type="button"
            class="sa-snap-btn sa-snap-export"
            :class="{ 'is-open': exportMenuOpen, 'is-busy': Boolean(exportingFormat) || !exportReady }"
            :aria-expanded="exportMenuOpen ? 'true' : 'false'"
            aria-haspopup="dialog"
            :disabled="Boolean(exportingFormat) || !exportReady"
            :title="!exportReady ? 'Preparing data…' : ''"
            :aria-label="!exportReady ? 'Preparing data, export not ready yet' : 'Export'"
            @click="toggleExportMenu"
          >
            <span v-if="exportingFormat || !exportReady" class="sa-export-spinner" aria-hidden="true" />
            <BIconDownload v-else class="sa-snap-btn-icon" aria-hidden="true" />
            <span>{{ exportingFormat ? 'Exporting…' : (!exportReady ? 'Preparing data…' : 'Export') }}</span>
            <BIconChevronDown class="sa-export-caret" :class="{ 'is-open': exportMenuOpen }" aria-hidden="true" />
          </button>

          <div
            v-if="exportMenuOpen"
            class="sa-export-popover"
            role="dialog"
            aria-label="Export address report"
          >
            <div class="sa-export-head">
              <span class="sa-export-title">Export briefing</span>
              <span class="sa-export-sub">Choose a report template</span>
            </div>

            <div class="sa-export-templates" role="radiogroup" aria-label="Report template">
              <button
                v-for="tpl in reportTemplates"
                :key="tpl.id"
                type="button"
                role="radio"
                class="sa-export-tpl"
                :class="{ 'is-selected': selectedTemplate === tpl.id }"
                :aria-checked="selectedTemplate === tpl.id ? 'true' : 'false'"
                :disabled="Boolean(exportingFormat)"
                @click="selectedTemplate = tpl.id"
              >
                <span class="sa-export-radio" aria-hidden="true" />
                <span class="sa-export-tpl-body">
                  <span class="sa-export-tpl-name">{{ tpl.title }}</span>
                  <span class="sa-export-tpl-desc">{{ tpl.description }}</span>
                </span>
              </button>
            </div>

            <p v-if="exportError" class="sa-export-error" role="alert">{{ exportError }}</p>

            <div class="sa-export-foot">
              <button
                type="button"
                class="sa-export-action is-primary"
                :disabled="Boolean(exportingFormat)"
                @click="runExport('pptx')"
              >
                <span v-if="exportingFormat === 'pptx'" class="sa-export-spinner is-light" aria-hidden="true" />
                <span>{{ exportingFormat === 'pptx' ? 'Building PPTX…' : 'PowerPoint (.pptx)' }}</span>
              </button>
              <button
                type="button"
                class="sa-export-action"
                :disabled="Boolean(exportingFormat)"
                @click="runExport('pdf')"
              >
                <span v-if="exportingFormat === 'pdf'" class="sa-export-spinner" aria-hidden="true" />
                <span>{{ exportingFormat === 'pdf' ? 'Building PDF…' : 'PDF (.pdf)' }}</span>
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          class="sa-snap-btn sa-snap-close"
          :aria-label="$t('sa.home.location.clear')"
          @click="$emit('clear')"
        >
          &times;
        </button>
      </div>
    </header>

    <p v-if="error" class="sa-snap-error" role="status">{{ error }}</p>

    <!-- Collapsed entirely when there is neither a takeaway nor a load in
         flight: the reserved min-height is there to stop the card jumping while
         the sentence loads, not to leave a band of white space on a card that
         will never have one. -->
    <div v-if="takeawayText || loading" class="sa-snap-takeaway-wrap">
      <p v-if="takeawayText" class="sa-snap-takeaway">{{ takeawayText }}</p>
      <div v-else-if="loading" class="sa-snap-takeaway-skel" aria-busy="true">
        <span class="sa-skel sa-skel-line-1" />
        <span class="sa-skel sa-skel-line-2" />
      </div>

      <!-- Late arrivals get their own line rather than being appended to a
           sentence the reader has already finished reading. -->
      <ul v-if="takeawayNotes.length > 0" class="sa-snap-takeaway-notes" aria-live="polite">
        <li v-for="note in takeawayNotes" :key="note.id" class="sa-snap-takeaway-note">
          {{ note.text }}
        </li>
      </ul>
    </div>

    <!-- With no model to show, the two-column split would leave a tall empty
         well beside the meters. The section goes single-column instead: the
         note sits above, full width, and the meters get the whole card. -->
    <div class="sa-snap-main" :class="{ 'is-flat': isOutsideCity }">
      <div class="sa-snap-visual">
        <SaNeighborhood3d
          ref="nb3d"
          :center="centerPoint"
          :label="location.label"
          :lens="currentLens"
          :highlight="effectiveHighlight"
          :radiusM="400"
          :bytesByKey="bytesByKey"
          :briefingCoverage="briefing?.coverage || ''"
          :outsideLabel="outsideCityLabel"
          :floodRelevant="showFloodRow"
          @lens-change="onLensChange"
          @ready="onModelReady"
        />
      </div>

      <div class="sa-snap-land">
        <h2 class="sa-band-title">{{ $t('sa.home.location.bands.land') }}</h2>

        <div v-if="showLandSkeleton" class="sa-land-skel" aria-busy="true">
          <span v-for="n in 4" :key="n" class="sa-skel sa-skel-meter" />
          <span class="sa-skel sa-skel-zoning" />
        </div>

        <template v-else>
          <!-- One list, built by buildRiskMeterRows, so the page, the PDF and the
               PPTX can no longer drift apart. Order, the conditional Flood row and
               the outside-the-city "city data only" handling all live there. -->
          <div class="sa-meters-group">
            <SaRiskMeter
              v-for="row in meterRows"
              :key="row.key"
              :label="row.label"
              :level="row.info.level"
              :word="row.info.word"
              :code="row.info.code || row.info.short"
              :meaning="row.info.meaning"
              :extraNote="row.extraNote"
              :cityOnly="row.cityOnly"
              :cityOnlyNote="row.cityOnlyNote"
              :linkData="entryMap.get(row.datasetId)?.link || null"
              :linkTitle="entryMap.get(row.datasetId)?.title || row.linkTitle"
              :mapState="mapState"
              :clickableLens="row.key === 'flood' && !row.cityOnly"
              @select-lens="activateFloodLens"
            />
          </div>

          <SaZoningSummary
            v-if="briefing?.zoning?.zoning"
            :parsed="parsedZoning"
            :rawCode="briefing.zoning.zoning"
            :fallbackMeaning="briefing.zoning.baseDescription || briefing.zoning.specDistrictDescription || ''"
            :entry="zoningEntry"
            :mapState="mapState"
          />
        </template>
      </div>
    </div>

    <div v-if="civicRows.length > 0" class="sa-snap-band">
      <div class="sa-civic-desktop">
        <h2 class="sa-band-title">{{ $t('sa.home.location.bands.civic') }}</h2>
        <SaCivicList :rows="civicRows" :mapState="mapState" />
      </div>

      <details class="sa-civic-mobile">
        <summary class="sa-band-summary">
          {{ $t('sa.home.location.bands.civic') }} ({{ civicRows.length }})
        </summary>
        <SaCivicList :rows="civicRows" :mapState="mapState" />
      </details>
    </div>

    <div v-if="showActivityBand" class="sa-snap-band">
      <h2 class="sa-band-title">{{ $t('sa.home.location.bands.activity') }}</h2>

      <p v-if="isSuburbanCoverage && !hasAnyActivity" class="sa-snap-suburban-note">
        {{ $t('sa.home.location.cityOnly', { city: suburbanCityName }) }}
      </p>

      <!-- Unlabelled skeletons read as a broken section on the ~6s cold tail.
           The grid holds two charts, so it skeletons two, not three. -->
      <div v-else-if="showActivitySkeleton" class="sa-activity-loading">
        <p class="sa-activity-loading-label" role="status">
          {{ $t('sa.home.location.activityLoading') }}
        </p>
        <div class="sa-activity-grid" aria-hidden="true">
          <div v-for="n in 2" :key="n" class="sa-activity-skel">
            <span class="sa-skel sa-skel-bar-head" />
            <span class="sa-skel sa-skel-bar-row" />
            <span class="sa-skel sa-skel-bar-row" />
            <span class="sa-skel sa-skel-bar-row" />
          </div>
        </div>
      </div>

      <div v-else class="sa-activity-grid">
        <SaCategoryBars
          v-if="policeBars"
          title="Crime incidents"
          :windowLabel="policeBars.windowLabel"
          :total="policeBars.total"
          :items="policeBars.items"
          :other="policeBars.other"
          kind="police"
          :activeCategory="pinnedHighlight?.kind === 'police' ? pinnedHighlight.category : null"
          :entry="entryMap.get('crime') || null"
          :mapState="mapState"
          @highlight="onBarHover"
          @pin-highlight="onBarPin"
        />
        <!-- The fetch itself failed post-settle (net::ERR_ABORTED, after the
             one retry saNeighborhood3d.js attempts) -- distinct from a
             confirmed-quiet corridor, which simply has no card to show. -->
        <p v-else-if="policeUnavailable" class="sa-activity-unavailable" role="status">
          {{ $t('sa.home.location.activityUnavailable', { title: 'Crime incidents' }) }}
        </p>
        <SaCategoryBars
          v-if="calls311Bars"
          title="311 requests"
          :windowLabel="calls311Bars.windowLabel"
          :total="calls311Bars.total"
          :totalDetail="calls311Bars.openLabel"
          :items="calls311Bars.items"
          :other="calls311Bars.other"
          kind="311"
          :activeCategory="pinnedHighlight?.kind === '311' ? pinnedHighlight.category : null"
          :entry="entryMap.get('csb-311-requests') || null"
          :mapState="mapState"
          @highlight="onBarHover"
          @pin-highlight="onBarPin"
        />
        <p v-else-if="calls311Unavailable" class="sa-activity-unavailable" role="status">
          {{ $t('sa.home.location.activityUnavailable', { title: '311 requests' }) }}
        </p>
      </div>
    </div>

    <SaSnapshotSources
      :location="location"
      :briefing="briefing"
      :entries="entries"
    />
  </section>
</template>

<script>
import { defineComponent } from 'vue';
import BIconCheck2 from '~icons/bi/check2';
import BIconChevronDown from '~icons/bi/chevron-down';
import BIconDownload from '~icons/bi/download';
import BIconLink45deg from '~icons/bi/link-45deg';
import homeConfig from '../../config/home.config.js';
import { buildBytesByKey } from '../utils/saNeighborhood3d';
import {
  approximateLocationNote,
  buildTakeaway,
  callTypePlain,
  floodPlain,
  floodReadingFor,
  formatDistance,
  holcPlain,
  humanCase,
  leadPlain,
  marketPlain,
  medianIncomePlain,
  placeCategoryPlain,
  placeSlug,
  takeawayLateNotes,
  vacancyPlain,
  wardPageUrl,
  zoningPlain
} from '../utils/saPlainLanguage';
import { buildRiskMeterRows, buildSchoolRows, DEFAULT_REPORT_TEMPLATE, REPORT_TEMPLATES } from '../utils/saReportMeta';
import SaCategoryBars from './SaCategoryBars.vue';
import SaCivicList from './SaCivicList.vue';
import SaNeighborhood3d from './SaNeighborhood3d.vue';
import SaRiskMeter from './SaRiskMeter.vue';
import SaSnapshotSources from './SaSnapshotSources.vue';
import SaZoningSummary from './SaZoningSummary.vue';
import StacLink from './StacLink.vue';

// Median of the 104 City of St. Louis census tract median household incomes
// (ACS 2020-2024 5-year estimates, demographics/acs-tracts) -- a reference
// line on the income scale, not a true population-weighted city median.
const ST_LOUIS_MEDIAN_INCOME = 50703;
const INCOME_SCALE_MAX = 150000;

function formatPrice(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) {
    return 'n/a';
  }
  if (n >= 1e6) {
    return `$${(n / 1e6).toFixed(1)}M`;
  }
  return `$${Math.round(n / 1000)}k`;
}

export default defineComponent({
  name: 'SaLocationBriefing',
  components: {
    BIconCheck2,
    BIconChevronDown,
    BIconDownload,
    BIconLink45deg,
    SaCategoryBars,
    SaCivicList,
    SaNeighborhood3d,
    SaRiskMeter,
    SaSnapshotSources,
    SaZoningSummary,
    StacLink
  },
  props: {
    location: {
      type: Object,
      required: true
    },
    briefing: {
      type: Object,
      default: null
    },
    loading: {
      type: Boolean,
      default: false
    },
    error: {
      type: String,
      default: ''
    },
    entries: {
      type: Array,
      default: () => []
    },
    mapState: {
      type: Object,
      default: null
    },
    lens: {
      type: String,
      default: 'neighborhood'
    },
    shareUrl: {
      type: String,
      default: ''
    }
  },
  emits: ['clear', 'lensChange'],
  data() {
    return {
      currentLens: this.lens || 'neighborhood',
      hoverHighlight: null,
      pinnedHighlight: null,
      nb3dReady: null,
      copiedLink: false,
      exportMenuOpen: false,
      selectedTemplate: DEFAULT_REPORT_TEMPLATE,
      exportingFormat: '',
      exportError: '',
      reportTemplates: REPORT_TEMPLATES
    };
  },
  computed: {
    centerPoint() {
      return {
        lat: Number(this.location?.lat),
        lon: Number(this.location?.lon)
      };
    },
    entryMap() {
      const map = new Map();
      for (const entry of this.entries || []) {
        if (entry?.id) {
          map.set(entry.id, entry);
        }
      }
      return map;
    },
    bytesByKey() {
      return buildBytesByKey(this.entries);
    },
    // Static place pages live beside the app, so they follow whatever path
    // prefix the build was configured with rather than a hardcoded /314maps/.
    placesBaseUrl() {
      const base = String(homeConfig.siteUrl || '').replace(/\/+$/, '');
      return base ? `${base}/places/` : 'places/';
    },
    zoningEntry() {
      // Outside the city limits the only mirrored zoning is St. Louis County's
      // unincorporated-area layer; inside, it is the city's single citywide layer.
      if (this.briefing?.coverage === 'municipal' || this.briefing?.zoning?.municipality) {
        return this.entryMap.get('stlouis-county-zoning') || this.entryMap.get('zoning') || null;
      }
      return this.entryMap.get('zoning') || null;
    },
    statusText() {
      return this.loading
        ? this.$t('sa.home.location.checking')
        : this.$t('sa.home.location.ready');
    },
    effectiveHighlight() {
      return this.hoverHighlight || this.pinnedHighlight || null;
    },
    approximateNote() {
      return approximateLocationNote(this.location);
    },
    placeSubtitle() {
      const subtitle = String(this.location?.subtitle || '').trim();
      if (!subtitle) {
        return '';
      }
      // An address title is already a street address, and its subtitle is the
      // parent place -- which the meta row below says better (neighborhood,
      // ZIP, ward). Only named places gain anything from this line.
      const kind = String(this.location?.kind || '').toLowerCase();
      if (kind === 'address') {
        return '';
      }
      const label = String(this.location?.label || '').trim().toLowerCase();
      if (!label || subtitle.toLowerCase() === label) {
        return '';
      }
      return subtitle;
    },
    metaSegments() {
      const b = this.briefing;
      if (!b) {
        return [];
      }
      const segs = [];
      if (b.neighborhoods?.[0]?.name) {
        const entry = this.entryMap.get('neighborhoods') || null;
        segs.push({
          key: 'nbhd',
          text: humanCase(b.neighborhoods[0].name),
          entry,
          spatial: Boolean(entry?.spatial)
        });
      }
      else if (b.municipality) {
        const entry = this.entryMap.get(b.coverage === 'city' ? 'city-boundary' : 'municipal-boundaries') || null;
        segs.push({
          key: 'muni',
          text: humanCase(b.municipality),
          entry,
          spatial: Boolean(entry?.spatial)
        });
      }
      if (b.zip) {
        const entry = this.entryMap.get('zip-codes') || null;
        segs.push({
          key: 'zip',
          text: `ZIP ${b.zip}`,
          entry,
          spatial: Boolean(entry?.spatial)
        });
      }
      const ward = b.ward || b.councilDistrict;
      if (ward) {
        const entry = this.entryMap.get('wards') || null;
        segs.push({
          key: 'ward',
          text: `Ward ${ward.number}`,
          entry,
          spatial: Boolean(entry?.spatial)
        });
      }
      if (b.electionPrecinct?.name) {
        const entry = this.entryMap.get('election-precincts') || null;
        segs.push({
          key: 'precinct',
          text: `Precinct ${b.electionPrecinct.name}`,
          entry,
          spatial: Boolean(entry?.spatial)
        });
      }
      return segs;
    },
    takeawayText() {
      if (!this.briefing || (this.briefing.stage || 0) < 1) {
        return '';
      }
      // includeLate: false -- the stage-3 and diorama facts render as their own
      // badges below, so this sentence never changes once it has been read.
      return buildTakeaway(this.briefing, this.nb3dReady, { includeLate: false });
    },
    takeawayNotes() {
      if (!this.briefing || (this.briefing.stage || 0) < 1) {
        return [];
      }
      return takeawayLateNotes(this.briefing, this.nb3dReady);
    },
    showLandSkeleton() {
      return this.loading && (!this.briefing || (this.briefing.stage || 0) < 1);
    },
    floodInfo() {
      // Shared with both export renderers -- see floodReadingFor().
      return floodReadingFor(this.briefing);
    },
    // True only where the city floodplain layer actually has something to say about
    // this address: inside a polygon, or within FLOOD_NEAR_RADIUS_M of one.
    showFloodRow() {
      return Boolean(this.briefing?.floodNearby?.within);
    },
    floodProximityNote() {
      const n = this.briefing?.floodNearby;
      if (!n?.within || n.inside || !Number.isFinite(n.distM)) {
        return '';
      }
      return `Nearest mapped floodplain ${formatDistance(n.distM)} away`;
    },
    leadInfo() {
      return leadPlain(this.briefing?.leadService || null);
    },
    leadNote() {
      const l = this.briefing?.leadService;
      if (!l?.total) {
        return '';
      }
      return `${l.total} surveyed service ${l.total === 1 ? 'address' : 'addresses'} within ${formatDistance(l.radiusM)}`;
    },
    marketInfo() {
      const m = this.briefing?.marketValue;
      // Always calls marketPlain (passing null, not skipping the call) so a
      // failed in-city fetch reads as "Couldn't load this just now" instead
      // of the whole Market strength row silently disappearing from the
      // meters list -- the export-side twin of this exact bug lives in
      // saReportExport.js's `market` computation.
      return marketPlain(m ? m.cluster : null);
    },
    marketNote() {
      const m = this.briefing?.marketValue;
      if (!m) {
        return '';
      }
      // Disclose a snap rather than implying the pin sits inside the block group.
      if (Number.isFinite(m.snappedM) && m.snappedM > 0) {
        return `Nearest block group, ${m.snappedM} m away`;
      }
      return m.geoid ? `Block group ${m.geoid}` : '';
    },
    vacancyInfo() {
      const v = this.briefing?.vacancy;
      return vacancyPlain(v
        ? {
          count: v.count,
          vacantBuildings: v.vacantBuildings,
          condemned: v.condemned,
          landBankCount: this.briefing?.landBank?.count,
          radiusM: v.radiusM
        }
        : null);
    },
    landBankNote() {
      const l = this.briefing?.landBank;
      if (!l || !l.count) {
        return '';
      }
      const parts = [
        `${l.count} LRA land-bank ${l.count === 1 ? 'parcel' : 'parcels'} within ${l.radiusM} m`
      ];
      if (l.nearestAddress) {
        parts.push(`nearest ${humanCase(l.nearestAddress)}`);
      }
      if (l.sideLotEligible > 0) {
        parts.push(`${l.sideLotEligible} side-lot eligible`);
      }
      return parts.join(' · ');
    },
    holcInfo() {
      return holcPlain(this.briefing?.holcGrade || null);
    },
    holcAreaNote() {
      const label = this.holcInfo.areaLabel;
      return label ? `HOLC area ${label}` : '';
    },
    // Per-row trimmings the shared builder has no business knowing about: the
    // expanded note, which catalog entry the "open map" link points at, and the
    // fallback link title. Keyed by the builder's row key.
    meterRows() {
      const chrome = {
        lead: {
          extraNote: this.leadNote,
          datasetId: 'lead-service-lines',
          linkTitle: 'Lead service line inventory'
        },
        vacancy: {
          extraNote: this.landBankNote,
          datasetId: 'vacancy-composite',
          linkTitle: 'Parcel vacancy composite'
        },
        holc: {
          extraNote: this.holcAreaNote,
          datasetId: 'holc-redlining',
          linkTitle: '1930s HOLC redlining grades'
        },
        market: {
          extraNote: this.marketNote,
          datasetId: 'market-value-analysis',
          linkTitle: '2024 Market Value Analysis'
        },
        flood: {
          extraNote: this.floodProximityNote || this.floodInfo.insurance || '',
          // Outside the city the flood reading comes from the FEMA NFHL county
          // delivery, so the row must link to that collection, not the city layer.
          datasetId: this.isOutsideCity ? 'stlouis-county-flood-hazard' : 'floodplain',
          linkTitle: this.isOutsideCity ? 'FEMA NFHL flood hazard (St. Louis County)' : 'City floodplain'
        }
      };
      return buildRiskMeterRows({
        flood: this.floodInfo,
        vacancy: this.vacancyInfo,
        holc: this.holcInfo,
        lead: this.leadInfo,
        market: this.marketInfo,
        floodRelevant: this.showFloodRow,
        coverage: this.briefing?.coverage || 'city'
      }).map(row => ({ ...row, ...(chrome[row.key] || { extraNote: '', datasetId: '', linkTitle: row.label }) }));
    },
    parsedZoning() {
      const z = this.briefing?.zoning;
      if (!z?.zoning) {
        return null;
      }
      return zoningPlain(z.zoning, {
        baseDescription: z.baseDescription || '',
        specDistrict: z.specDistrict || '',
        municipality: z.municipality || ''
      });
    },
    civicRows() {
      const b = this.briefing;
      if (!b || (b.stage || 0) < 1) {
        return [];
      }
      const rows = [];
      const add = (key, datasetId, label, value, detail = '', extra = {}) => {
        if (!value) {
          return;
        }
        const entry = datasetId ? (this.entryMap.get(datasetId) || null) : null;
        rows.push({
          key,
          label,
          value,
          detail,
          entry,
          spatial: Boolean(entry?.spatial),
          ...extra
        });
      };

      if (b.municipality) {
        add(
          'muni',
          b.coverage === 'city' ? 'city-boundary' : 'municipal-boundaries',
          'Jurisdiction',
          humanCase(b.municipality)
        );
      }
      // The 88 city neighbourhoods each have a static place page on this site.
      // County municipalities do NOT -- generate-seo.mjs only ever reads the
      // city neighbourhood snapshot, so /places/oakland/ is a 404 and this row
      // is city-only on purpose.
      const nbName = b.coverage === 'city' ? b.neighborhoods?.[0]?.name : '';
      const nbSlug = nbName ? placeSlug(nbName) : '';
      if (nbSlug) {
        add(
          'nb-profile',
          null,
          'Neighborhood profile',
          humanCase(nbName),
          'population, housing and risk summary',
          { href: `${this.placesBaseUrl}${nbSlug}/` }
        );
      }
      // No mirrored dataset names an alderperson -- wards.MEMBERS is a
      // redistricting "members per district" count (1.0 on every row), not a
      // person. The official ward page is where the name actually lives, so the
      // row links there instead of guessing.
      const wardUrl = b.coverage === 'city' && b.ward ? wardPageUrl(b.ward.number) : '';
      if (wardUrl) {
        add(
          'ward',
          null,
          'Ward',
          `Ward ${b.ward.number}`,
          b.ward.population ? `${b.ward.population.toLocaleString()} residents · alderperson on stlouis-mo.gov` : 'alderperson on stlouis-mo.gov',
          { href: wardUrl }
        );
      }
      if (b.historicDistrict?.name) {
        add(
          'historic',
          'historic-districts',
          'Historic district',
          humanCase(b.historicDistrict.name),
          b.historicDistrict.classification ? `${b.historicDistrict.classification} designation` : ''
        );
      }
      for (const district of b.incentiveDistricts || []) {
        add(
          `incentive-${district.kind}`,
          district.kind === 'TIF' ? 'tif-districts' : 'community-improvement-districts',
          district.kind === 'TIF' ? 'TIF district' : `${district.kind} district`,
          humanCase(district.name),
          district.detail || ''
        );
      }
      if (b.election2024?.winner) {
        const margin = Number.isFinite(b.election2024.marginPct)
          ? `+${b.election2024.marginPct.toFixed(1)} pts`
          : '';
        const turnout = Number.isFinite(b.election2024.turnoutPct)
          ? `${b.election2024.turnoutPct}% turnout`
          : '';
        add(
          'election',
          'election-results-nov-2024',
          'Nov 2024 president',
          `${humanCase(b.election2024.winner.split('/')[0].trim())} ${margin}`.trim(),
          turnout
        );
      }
      // Nearest elementary/middle/high, from the area-schools collection
      // (NCES public + private, both St. Louis city and St. Louis County) --
      // replaces the old single "Nearest school" row, which was a City of
      // St. Louis facility extract and so read "City of St. Louis schools
      // only" for every county address (e.g. the Kirkwood briefing). Band
      // membership overlaps each school's grade span, not just its `level`
      // column, so a K-8 "combined" school is a candidate for both the
      // elementary and the middle row; see buildSchoolRows' tooltip. Rows
      // only render once the lookup has actually returned something --
      // there is no longer a jurisdiction this layer doesn't cover, so a
      // missing row means the fetch hasn't resolved yet, not a coverage gap.
      for (const row of buildSchoolRows(b.schoolsByLevel)) {
        if (row.muted) continue;
        add(row.key, 'area-schools', row.label, row.value, row.detail, { tooltip: row.tooltip });
      }
      if (b.recentCrime && b.recentCrime.total > 0) {
        const detail = [`last ${b.recentCrime.windowMonths} months`];
        if (b.recentCrime.items?.[0]) {
          detail.push(`most common: ${callTypePlain(b.recentCrime.items[0].label)}`);
        }
        add(
          'crime',
          'crime',
          'Crime incidents',
          `${b.recentCrime.total.toLocaleString()} within ${b.recentCrime.radiusM} m`,
          detail.join(' · ')
        );
      }
      // ---- St. Louis County rows (outside the city limits) -----------------
      const cc = b.countyCivic;
      if (cc) {
        if (cc.councilDistrict) {
          // The county file carries no council-member name (all seven rows hold
          // only the district label and a packed colour), so the row names the
          // district and stops there rather than inventing a representative.
          add('county-council', 'council-districts', 'County council', cc.councilDistrict.name);
        }
        if (cc.policeDepartment) {
          add(
            'county-police',
            'police-departments',
            'Police',
            cc.policeDepartment.name,
            cc.policeDepartment.phone
          );
        }
        if (cc.fireDistrict) {
          const detail = [cc.fireDistrict.provider, cc.fireDistrict.type]
            .filter(Boolean)
            .map(t => humanCase(t))
            .join(' · ');
          add('county-fire', 'fire-districts', 'Fire district', humanCase(cc.fireDistrict.name), detail);
        }
        if (cc.esn) {
          const dispatch = [cc.esn.police, cc.esn.fire, cc.esn.ems]
            .filter(Boolean)
            .map(t => humanCase(t));
          add(
            'county-esn',
            'esn-boundaries',
            '911 service area',
            `ESN ${cc.esn.number}`,
            [...new Set(dispatch)].join(' · ')
          );
        }
        if (cc.zoning) {
          // County zoning covers unincorporated areas only: 2,605 polygons, with
          // the 90-odd incorporated municipalities' own codes not mirrored. A
          // miss is a finding, not a gap.
          if (cc.zoning.unincorporated && cc.zoning.code) {
            add('county-zoning', 'stlouis-county-zoning', 'County zoning', cc.zoning.code, 'unincorporated St. Louis County');
          }
          else {
            add(
              'county-zoning',
              'stlouis-county-zoning',
              'Zoning',
              `Zoned by ${humanCase(b.municipality || 'the municipality')}`,
              'municipal codes are not mirrored; county zoning covers unincorporated areas only',
              { muted: true }
            );
          }
        }
        if (cc.nearestPark) {
          const acres = cc.nearestPark.acres ? ` · ${cc.nearestPark.acres} acres` : '';
          add(
            'county-park',
            'county-parks',
            'Nearest county park',
            `${humanCase(cc.nearestPark.name)} — ${formatDistance(cc.nearestPark.distM)}`,
            `${humanCase(cc.nearestPark.municipality || '')}${acres}`.replace(/^ · /, '')
          );
        }
        if (cc.taxCode) {
          add('county-tax', 'tax-code-boundaries', 'Tax code', cc.taxCode.code);
        }
      }

      if (b.nationalHealth) {
        const h = b.nationalHealth;
        const parts = [];
        if (Number.isFinite(h.diabetesPct)) parts.push(`${h.diabetesPct}% adult diabetes`);
        if (Number.isFinite(h.uninsuredPct)) parts.push(`${h.uninsuredPct}% uninsured`);
        if (parts.length > 0) {
          add('national-health', 'cdc-places-national', 'Tract health', parts[0], parts.slice(1).join(' · '));
        }
      }
      if (b.nationalTract?.geoid) {
        const t = b.nationalTract;
        const tractNum = String(t.name || t.geoid).match(/Tract\s+([\d.]+)/)?.[1]
          || String(t.geoid).slice(-6);
        const detail = Number.isFinite(t.population)
          ? `${t.population.toLocaleString()} residents`
          : '';
        // Deliberately NOT the uninsured rate: the CDC row above already carries
        // one, from a different survey, and two slightly different "uninsured"
        // percentages side by side read as an error rather than as two sources.
        const extra = Number.isFinite(t.disabilityPct) ? `${t.disabilityPct}% with a disability` : '';
        add(
          'national-tract',
          'census-acs-national',
          `Census tract ${tractNum}`,
          detail || `Tract ${tractNum}`,
          extra
        );

        // `tract-wellbeing` carries only race-disaggregated incomes; the
        // overall median household income is a separate row, sourced from the
        // sibling `tract-income` collection keyed by the same GEOID. ACS tops
        // the figure out at $250,001 ("$250,000 or more") and suppresses it to
        // NULL for too few sampled households -- medianIncomePlain renders
        // both cases rather than a raw number or "$0".
        const income = medianIncomePlain(t.medianIncome);
        if (income.text) {
          add(
            'national-income',
            'census-tract-income',
            'Median household income',
            income.text,
            'ACS tract'
          );
        }
      }

      // ---- City of St. Louis "what is around here" rows ---------------------
      if (b.transit?.nearest) {
        const t = b.transit;
        const routes = t.nearest.routes ? `route${/[,]/.test(t.nearest.routes) ? 's' : ''} ${t.nearest.routes}` : '';
        const detail = [
          routes,
          t.nearest.weekdayTrips ? `${t.nearest.weekdayTrips} weekday trips` : '',
          t.within > 1 ? `${t.within} stops within ${formatDistance(t.radiusM)}` : ''
        ].filter(Boolean).join(' · ');
        add(
          'transit',
          'transit-stops',
          'Nearest transit stop',
          `${humanCase(t.nearest.name)} — ${formatDistance(t.nearest.distM)}`,
          detail
        );
      }
      if (b.recentSales && b.recentSales.count > 0) {
        const s = b.recentSales;
        // Labelled by the years the file actually holds, not "last 24 months":
        // property-sales stops at 2025-12-31, so a rolling window would name a
        // period half of which has no data in it.
        add(
          'sales',
          'property-sales',
          'Recent sales nearby',
          `${s.count} within ${formatDistance(s.radiusM)}`,
          `${s.fromYear}–${s.toYear} · median ${formatPrice(s.medianPrice)}`
        );
      }
      if (b.places && b.places.count > 0) {
        const p = b.places;
        add(
          'places',
          'overture-places',
          'Businesses nearby',
          `${p.count} within ${formatDistance(p.radiusM)}`,
          p.top.map(t => `${placeCategoryPlain(t.label)} ${t.n}`).join(' · ')
        );
      }
      if (b.permits && b.permits.count > 0) {
        const p = b.permits;
        add(
          'permits',
          'electrical-permits',
          'Building permits',
          `${p.count} within ${formatDistance(p.radiusM)}`,
          `${p.fromYear}–${p.toYear} · most recent ${p.recentKind} ${p.recentYear}`
        );
      }
      if (b.nearestPark) {
        const acres = b.nearestPark.acres ? ` · ${b.nearestPark.acres} acres` : '';
        add(
          'park',
          'parks',
          'Nearest park',
          `${humanCase(b.nearestPark.name)} — ${formatDistance(b.nearestPark.distM)}`,
          `${humanCase(b.nearestPark.kind || '')}${acres}`.replace(/^ · /, '')
        );
      }
      if (b.nearestFireStation) {
        // Engine-house names run long ("St. Louis Fire Department Engine House
        // No. 11"), so the distance goes in the detail line rather than being
        // the first thing the value column truncates away.
        add(
          'fire-station',
          'overture-places',
          'Nearest fire station',
          humanCase(b.nearestFireStation.name),
          `${formatDistance(b.nearestFireStation.distM)} · from Overture Maps places`
        );
      }

      if (b.equityTract?.geoid) {
        const tractNum = String(b.equityTract.name || b.equityTract.geoid).slice(-6);
        const inc = Number(b.equityTract.medianIncome);
        const incomeScale = Number.isFinite(inc) && inc > 0
          ? {
            dotPct: Math.max(2, Math.min(98, Math.round((inc / INCOME_SCALE_MAX) * 100))),
            medianPct: Math.round((ST_LOUIS_MEDIAN_INCOME / INCOME_SCALE_MAX) * 100),
            // Derived, not hand-written: a hardcoded "$51k" silently goes
            // wrong the first time ST_LOUIS_MEDIAN_INCOME is re-measured.
            medianLabel: `$${Math.round(ST_LOUIS_MEDIAN_INCOME / 1000)}k`,
            title: `Tract median $${Math.round(inc).toLocaleString()} vs City of St. Louis median $${ST_LOUIS_MEDIAN_INCOME.toLocaleString()}`
          }
          : null;
        add(
          'tract',
          'acs-block-groups',
          `Census tract ${tractNum}`,
          Number.isFinite(inc) && inc > 0 ? `Median income $${Math.round(inc).toLocaleString()}` : `Tract ${tractNum}`,
          '',
          { incomeScale }
        );
      }
      return rows;
    },
    // True once the city-boundary point query has come back negative. This is the
    // authoritative "outside the city" signal -- isInStLouisCity() is only a bbox,
    // and the city's real outline is nothing like its bounding box.
    isOutsideCity() {
      const coverage = this.briefing?.coverage;
      return coverage === 'municipal' || coverage === 'region' || coverage === 'suburban';
    },
    // "Oakland, St. Louis County" where the municipality resolved; the county
    // alone where it did not.
    outsideCityLabel() {
      const b = this.briefing;
      if (!b || b.coverage === 'city') {
        return '';
      }
      const muni = b.municipality ? humanCase(b.municipality) : '';
      return muni ? `${muni}, St. Louis County` : 'St. Louis County';
    },
    isSuburbanCoverage() {
      // Outside the city limits only county-wide layers answer, so the activity
      // band (city crime + CSB 311) has nothing to show.
      const coverage = this.briefing?.coverage || this.nb3dReady?.coverage;
      return coverage === 'municipal' || coverage === 'suburban';
    },
    suburbanCityName() {
      if (this.briefing?.municipality) {
        return humanCase(this.briefing.municipality);
      }
      const sub = this.location?.subtitle || '';
      if (sub) {
        return sub.split(',')[0].trim();
      }
      return this.location?.label || 'this community';
    },
    policeBars() {
      const p = this.briefing?.recentCrime;
      if (!p || !p.total) {
        return null;
      }
      return {
        total: p.total,
        windowLabel: `last ${p.windowMonths} months · ${p.radiusM} m`,
        items: (p.items || []).map(it => ({
          label: callTypePlain(it.label),
          rawLabel: it.label,
          n: it.n
        })),
        other: p.other || 0
      };
    },
    calls311Bars() {
      const c = this.briefing?.nearby311;
      if (!c || !c.total) {
        return null;
      }
      return {
        total: c.total,
        windowLabel: `last ${c.windowMonths} months · ${c.radiusM} m`,
        openLabel: c.open > 0 ? `${c.open.toLocaleString()} still open` : 'none still open',
        items: (c.items || []).map(it => ({
          label: callTypePlain(it.label),
          rawLabel: it.label,
          n: it.n
        })),
        other: c.other || 0
      };
    },
    hasAnyActivity() {
      return Boolean(this.policeBars || this.calls311Bars);
    },
    // `loading` only ever goes false once lookupLocation's whole stage-2 wave
    // has settled (success or per-section failure -- see saDuckdb.js's
    // Promise.allSettled), so a raw briefing field that is still null at that
    // point was attempted and failed, never merely "not fetched yet". That is
    // the one signal that distinguishes "couldn't load this" from "checked,
    // nothing here" (briefing.recentCrime / nearby311 are confident objects,
    // even a `{ total: 0 }` one, the moment the query itself succeeds).
    policeUnavailable() {
      return !this.loading && !this.isSuburbanCoverage && Boolean(this.briefing) && !this.briefing.recentCrime;
    },
    calls311Unavailable() {
      return !this.loading && !this.isSuburbanCoverage && Boolean(this.briefing) && !this.briefing.nearby311;
    },
    showActivitySkeleton() {
      return this.loading && !this.hasAnyActivity && !this.isSuburbanCoverage;
    },
    showActivityBand() {
      return this.showActivitySkeleton || this.hasAnyActivity || this.isSuburbanCoverage
        || this.policeUnavailable || this.calls311Unavailable;
    },
    // Export readiness: gate the button on the same settle signal, so a click
    // fired before the Activity fetches land can never snapshot a still-null
    // section as a confident zero. `exportingFormat` (actively building a
    // file) disables the button too, independently of this.
    exportReady() {
      return !this.loading;
    }
  },
  watch: {
    lens(nextLens) {
      const normalized = nextLens || 'neighborhood';
      if (normalized !== this.currentLens) {
        this.currentLens = normalized;
        if (normalized !== 'activity') {
          this.pinnedHighlight = null;
          this.hoverHighlight = null;
        }
      }
    },
    location() {
      this.currentLens = this.lens || 'neighborhood';
      this.hoverHighlight = null;
      this.pinnedHighlight = null;
      this.nb3dReady = null;
      this.copiedLink = false;
      this.closeExportMenu();
    }
  },
  beforeUnmount() {
    clearTimeout(this._copyTimer);
    this.detachExportListeners();
  },
  methods: {
    setLens(nextLens) {
      this.currentLens = nextLens;
      this.$emit('lensChange', nextLens);
      if (nextLens !== 'activity') {
        this.pinnedHighlight = null;
        this.hoverHighlight = null;
      }
    },
    onLensChange(nextLens) {
      this.setLens(nextLens);
    },
    activateFloodLens() {
      this.setLens(this.currentLens === 'flood' ? 'neighborhood' : 'flood');
    },
    onBarHover(payload) {
      this.hoverHighlight = payload;
      if (payload && this.currentLens !== 'activity') {
        this.setLens('activity');
      }
    },
    onBarPin(payload) {
      if (
        this.pinnedHighlight
        && this.pinnedHighlight.kind === payload.kind
        && this.pinnedHighlight.category === payload.category
      ) {
        this.pinnedHighlight = null;
      }
      else {
        this.pinnedHighlight = payload;
        this.setLens('activity');
      }
    },
    onModelReady(payload) {
      this.nb3dReady = payload;
    },
    async copyShareLink() {
      if (typeof window === 'undefined') {
        return;
      }
      const targetUrl = this.shareUrl || window.location.href;
      let copied = false;
      try {
        if (navigator?.clipboard?.writeText) {
          await navigator.clipboard.writeText(targetUrl);
          copied = true;
        }
      }
      catch {
        copied = false;
      }
      if (!copied && typeof document !== 'undefined') {
        try {
          const area = document.createElement('textarea');
          area.value = targetUrl;
          area.setAttribute('readonly', '');
          area.style.position = 'fixed';
          area.style.opacity = '0';
          document.body.appendChild(area);
          area.select();
          copied = document.execCommand('copy');
          document.body.removeChild(area);
        }
        catch {
          copied = false;
        }
      }
      if (copied) {
        this.copiedLink = true;
        clearTimeout(this._copyTimer);
        this._copyTimer = setTimeout(() => {
          this.copiedLink = false;
        }, 2000);
      }
    },
    toggleExportMenu() {
      // Belt-and-suspenders: the button is already disabled+spinner while
      // !exportReady, but a click that lands mid-toggle (or a synthetic
      // click from a test) must not open the menu on an unsettled briefing.
      if (!this.exportReady) {
        return;
      }
      if (this.exportMenuOpen) {
        this.closeExportMenu();
      }
      else {
        this.exportError = '';
        this.exportMenuOpen = true;
        this.attachExportListeners();
      }
    },
    closeExportMenu() {
      this.exportMenuOpen = false;
      this.exportError = '';
      this.detachExportListeners();
    },
    attachExportListeners() {
      if (typeof document === 'undefined') {
        return;
      }
      this.detachExportListeners();
      this._onDocPointerDown = event => {
        const wrap = this.$refs.exportWrap;
        if (wrap && !wrap.contains(event.target)) {
          this.closeExportMenu();
        }
      };
      this._onDocKeyDown = event => {
        if (event.key === 'Escape') {
          this.closeExportMenu();
        }
      };
      document.addEventListener('pointerdown', this._onDocPointerDown);
      document.addEventListener('keydown', this._onDocKeyDown);
    },
    detachExportListeners() {
      if (typeof document === 'undefined') {
        return;
      }
      if (this._onDocPointerDown) {
        document.removeEventListener('pointerdown', this._onDocPointerDown);
        this._onDocPointerDown = null;
      }
      if (this._onDocKeyDown) {
        document.removeEventListener('keydown', this._onDocKeyDown);
        this._onDocKeyDown = null;
      }
    },
    async runExport(format) {
      if (this.exportingFormat || !this.exportReady) {
        return;
      }
      this.exportingFormat = format;
      this.exportError = '';
      try {
        const { exportBriefingPdf, exportBriefingPptx } = await import('../utils/saReportExport');
        const opts = {
          location: this.location,
          briefing: this.briefing,
          nb3dReady: this.nb3dReady,
          nb3dSource: this.$refs.nb3d || null,
          entries: this.entries,
          shareUrl: this.shareUrl,
          lens: this.currentLens,
          templateId: this.selectedTemplate
        };
        if (format === 'pdf') {
          await exportBriefingPdf(opts);
        }
        else {
          await exportBriefingPptx(opts);
        }
        this.closeExportMenu();
      }
      catch (err) {
        console.warn('Report export failed:', err);
        this.exportError = 'Could not generate report right now. Please try again.';
      }
      finally {
        this.exportingFormat = '';
      }
    }
  }
});
</script>

<style lang="scss">
@import 'bootstrap/scss/mixins';
@import "../theme/variables.scss";

.sa-snapshot {
  margin: 0 0 1.75rem;
  padding: 1.35rem 1.5rem 1.25rem;
  border-radius: $sa-radius-lg;
  background-color: $sa-paper;
  border: 1px solid $sa-line;

  @include media-breakpoint-down(sm) {
    padding: 1rem 1rem 1rem;
  }
}

.sa-snap-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem 1rem;
}

.sa-snap-ident {
  min-width: 0;
  flex: 1 1 20rem;
}

#stac-browser .sa-snap-place {
  margin: 0;
  color: $sa-ink;
  font-family: $sa-font-display;
  font-size: $sa-place-size;
  font-weight: 600;
  line-height: 1.15;
  letter-spacing: -0.02em;
}

// A block-interpolated address, not an exact parcel match -- muted like the
// subtitle below it, but italic so it reads as a caveat rather than as more
// descriptive text about the place.
.sa-snap-approx {
  margin: 0.25rem 0 0;
  color: $sa-muted;
  font-size: 0.86rem;
  font-style: italic;
  line-height: 1.4;
}

.sa-snap-subtitle {
  margin: 0.25rem 0 0;
  color: $sa-ink-soft;
  font-size: 0.9rem;
  line-height: 1.4;
}

.sa-snap-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.15rem 0.45rem;
  margin: 0.35rem 0 0;
  color: $sa-muted;
  font-size: 0.875rem;
  line-height: 1.4;
}

.sa-snap-sep {
  color: $sa-line-strong;
}

.sa-snap-meta-link {
  color: $sa-ink-soft;
  text-decoration: none;

  &:hover {
    color: $sa-teal-dark;
    text-decoration: underline;
  }
}

.sa-snap-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  flex-shrink: 0;
}

.sa-snap-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.32rem;
  height: 32px;
  padding: 0 0.7rem;
  border: 1px solid $sa-line;
  border-radius: $sa-radius;
  background-color: $sa-paper;
  color: $sa-ink-soft;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color $sa-dur-quick $sa-ease-ui,
    border-color $sa-dur-quick $sa-ease-ui,
    color $sa-dur-quick $sa-ease-ui;

  &:hover {
    background-color: $sa-canvas;
    color: $sa-ink;
  }

  &.is-copied {
    border-color: rgba($sa-teal, 0.4);
    background-color: $sa-teal-tint;
    color: $sa-teal-dark;
  }

  // 32px is a comfortable mouse target and a miss with a thumb. Copy link,
  // Export and Close all go to the 44px WCAG 2.5.5 floor on touch layouts.
  @include media-breakpoint-down(md) {
    height: 44px;
    padding: 0 0.95rem;
    font-size: 0.85rem;
  }
}

.sa-snap-btn-icon {
  font-size: 0.92rem;
  flex-shrink: 0;
}

.sa-snap-close {
  width: 32px;
  padding: 0;
  font-size: 1.15rem;
  line-height: 1;

  @include media-breakpoint-down(md) {
    width: 44px;
    padding: 0;
  }
}

.sa-export-wrap {
  position: relative;
}

.sa-snap-export {
  &.is-open {
    border-color: rgba($sa-clay, 0.45);
    background-color: $sa-canvas;
    color: $sa-ink;
  }

  &.is-busy {
    cursor: progress;
    opacity: 0.85;
  }
}

.sa-export-caret {
  font-size: 0.72rem;
  color: $sa-muted;
  transition: transform $sa-dur-quick $sa-ease-ui;

  &.is-open {
    transform: rotate(180deg);
  }
}

.sa-export-spinner {
  display: inline-block;
  width: 12px;
  height: 12px;
  border: 2px solid $sa-line;
  border-top-color: $sa-clay;
  border-radius: 50%;
  animation: sa-export-spin 0.75s linear infinite;
  flex-shrink: 0;

  &.is-light {
    border-color: rgba($sa-paper, 0.35);
    border-top-color: $sa-paper;
  }
}

@keyframes sa-export-spin {
  to {
    transform: rotate(360deg);
  }
}

.sa-export-popover {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 40;
  width: 332px;
  max-width: calc(100vw - 24px);
  padding: 0.75rem;
  border-radius: $sa-radius-lg;
  background-color: $sa-paper;
  border: 1px solid $sa-line;
  box-shadow: $sa-shadow-menu;

  @include media-breakpoint-down(sm) {
    position: fixed;
    top: auto;
    right: 12px;
    bottom: 12px;
    left: 12px;
    width: auto;
    max-width: none;
    max-height: 82vh;
    overflow-y: auto;
  }
}

.sa-export-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0 0.15rem 0.5rem;
  border-bottom: 1px solid $sa-line;
}

.sa-export-title {
  color: $sa-ink;
  font-size: 0.84rem;
  font-weight: 700;
}

.sa-export-sub {
  color: $sa-muted;
  font-size: 0.73rem;
}

.sa-export-templates {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  margin: 0.55rem 0 0.65rem;
}

.sa-export-tpl {
  display: flex;
  align-items: flex-start;
  gap: 0.55rem;
  width: 100%;
  padding: 0.45rem 0.55rem;
  border: 1px solid transparent;
  border-radius: $sa-radius;
  background-color: transparent;
  text-align: left;
  cursor: pointer;
  transition:
    background-color $sa-dur-quick $sa-ease-ui,
    border-color $sa-dur-quick $sa-ease-ui;

  &:hover:not(:disabled) {
    background-color: $sa-canvas;
  }

  &.is-selected {
    border-color: rgba($sa-clay, 0.45);
    background-color: $sa-clay-tint;

    .sa-export-radio {
      border-color: $sa-clay;
      box-shadow: inset 0 0 0 3px $sa-clay;
    }

    .sa-export-tpl-name {
      color: $sa-clay-dark;
    }
  }

  &:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }
}

.sa-export-radio {
  width: 14px;
  height: 14px;
  margin-top: 2px;
  border-radius: $sa-radius-pill;
  border: 1.5px solid $sa-line-strong;
  background-color: $sa-paper;
  flex-shrink: 0;
}

.sa-export-tpl-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 0.1rem;
}

.sa-export-tpl-name {
  color: $sa-ink;
  font-size: 0.81rem;
  font-weight: 600;
  line-height: 1.25;
}

.sa-export-tpl-desc {
  color: $sa-muted;
  font-size: 0.72rem;
  line-height: 1.35;
}

.sa-export-error {
  margin: 0 0 0.55rem;
  padding: 0.4rem 0.55rem;
  border-radius: $sa-radius-sm;
  background-color: $sa-clay-tint;
  color: $sa-clay-dark;
  font-size: 0.75rem;
}

.sa-export-foot {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.45rem;
  padding-top: 0.55rem;
  border-top: 1px solid $sa-line;
}

.sa-export-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  height: 34px;
  padding: 0 0.55rem;
  border: 1px solid $sa-line;
  border-radius: $sa-radius;
  background-color: $sa-paper;
  color: $sa-ink;
  font-size: 0.77rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color $sa-dur-quick $sa-ease-ui,
    border-color $sa-dur-quick $sa-ease-ui,
    color $sa-dur-quick $sa-ease-ui;

  &:hover:not(:disabled) {
    background-color: $sa-canvas;
    border-color: $sa-line-strong;
  }

  // The PDF/PPTX buttons inside the export sheet are thumb targets too.
  @include media-breakpoint-down(md) {
    height: 44px;
    padding: 0 0.8rem;
    font-size: 0.82rem;
  }

  &.is-primary {
    border-color: $sa-clay-dark;
    background-color: $sa-clay;
    color: $sa-paper;

    &:hover:not(:disabled) {
      background-color: $sa-clay-dark;
    }
  }

  &:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }
}

.sa-snap-error {
  margin: 0.75rem 0 0;
  padding: 0.55rem 0.75rem;
  border-radius: $sa-radius;
  background-color: $sa-clay-tint;
  color: $sa-clay-dark;
  font-size: 0.84rem;
}

.sa-snap-takeaway-wrap {
  margin: 0.9rem 0 1.25rem;
  min-height: 2.2rem;
}

.sa-snap-takeaway {
  margin: 0;
  max-width: 68ch;
  color: $sa-ink-soft;
  font-family: $sa-font-display;
  font-size: $sa-takeaway-size;
  font-weight: 400;
  line-height: 1.42;
}

// Facts that land after the sentence above has painted. Badges, not clauses:
// they appear as a new line instead of rewriting a sentence mid-read.
.sa-snap-takeaway-notes {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin: 0.6rem 0 0;
  padding: 0;
  list-style: none;
}

.sa-snap-takeaway-note {
  padding: 0.22rem 0.6rem;
  border: 1px solid $sa-line;
  border-radius: $sa-radius-sm;
  background-color: $sa-canvas;
  color: $sa-ink-soft;
  font-size: 0.82rem;
  line-height: 1.4;
}

.sa-snap-main {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
  align-items: start;
  gap: 1.5rem;
  padding-top: 1.25rem;
  border-top: 1px solid $sa-line;

  @include media-breakpoint-down(lg) {
    grid-template-columns: minmax(0, 1fr);
    gap: 1.25rem;
  }

  // Out-of-coverage: the visual column holds one compact note, so a column of
  // its own would just be white space next to the meters.
  &.is-flat {
    grid-template-columns: minmax(0, 1fr);
    gap: 1.1rem;
  }
}

.sa-snap-visual,
.sa-snap-land {
  min-width: 0;
}

#stac-browser .sa-band-title {
  margin: 0 0 0.65rem;
  color: $sa-muted;
  font-family: $sa-font-sans;
  font-size: 0.78rem;
  font-weight: 600;
  font-variant-caps: all-small-caps;
  letter-spacing: 0.06em;
}

.sa-snap-band {
  margin-top: 1.35rem;
  padding-top: 1.15rem;
  border-top: 1px solid $sa-line;
}

.sa-civic-mobile {
  display: none;
}

@include media-breakpoint-down(md) {
  .sa-civic-desktop {
    display: none;
  }

  .sa-civic-mobile {
    display: block;
  }

  .sa-band-summary {
    cursor: pointer;
    color: $sa-ink;
    font-size: 0.88rem;
    font-weight: 600;
    list-style: none;
    padding: 0.15rem 0;

    &::before {
      content: "▸ ";
      color: $sa-muted;
    }
  }

  .sa-civic-mobile[open] .sa-band-summary {
    margin-bottom: 0.5rem;

    &::before {
      content: "▾ ";
    }
  }
}

.sa-snap-suburban-note {
  margin: 0;
  color: $sa-muted;
  font-size: 0.86rem;
  line-height: 1.5;
}

// Says what the bars are waiting for. The 311 read is the slowest thing on the
// page (1.5M rows), so silence here reads as a broken section, not a load.
.sa-activity-loading-label {
  margin: 0 0 0.6rem;
  color: $sa-muted;
  font-size: 0.85rem;
}

// A failed fetch, not a quiet corridor: deliberately plainer than the live
// chart it replaces, but still a sentence, not a blank space where a card
// used to be.
.sa-activity-unavailable {
  margin: 0;
  padding: 0.75rem 0;
  color: $sa-muted;
  font-size: 0.85rem;
  font-style: italic;
}

.sa-activity-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.5rem;

  @include media-breakpoint-down(md) {
    display: flex;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    gap: 1rem;
    padding-bottom: 0.35rem;

    > * {
      flex: 0 0 84%;
      scroll-snap-align: start;
    }
  }
}

// Mirror-shaped skeletons (only place shimmer gradient appears)
.sa-skel {
  display: block;
  border-radius: 4px;
  background: linear-gradient(90deg, $sa-sand 25%, $sa-canvas 50%, $sa-sand 75%);
  background-size: 200% 100%;
  animation: sa-shimmer 1.4s ease-in-out infinite;
}

.sa-snap-takeaway-skel {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.sa-skel-line-1 {
  width: 82%;
  height: 18px;
}

.sa-skel-line-2 {
  width: 54%;
  height: 18px;
}

.sa-land-skel {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.sa-skel-meter {
  width: 100%;
  height: 36px;
}

.sa-skel-zoning {
  width: 100%;
  height: 76px;
  margin-top: 0.35rem;
}

.sa-activity-skel {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.sa-skel-bar-head {
  width: 55%;
  height: 28px;
}

.sa-skel-bar-row {
  width: 100%;
  height: 14px;
}

@keyframes sa-shimmer {
  0% {
    background-position: 200% 0;
  }

  100% {
    background-position: -200% 0;
  }
}
</style>
