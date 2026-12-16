<template>
  <StacLink
    :data="entry.link"
    :title="displayTitle"
    :state="linkState"
    class="sa-row"
    hideIcon
  >
    <span
      class="sa-row-pic"
      :class="[
        entry.loaded && !entry.spatial ? 'sa-row-pic-table' : '',
        !entry.thumbnail ? `sa-row-pic-cat-${catTint}` : ''
      ]"
    >
      <!-- Every thumbnail on the site used to be alt="". The row's link name
           is the title, so the image needs to say what it IS -- a rendered map
           of that dataset -- rather than repeating the title or going silent. -->
      <!-- deferMedia: while an address briefing is mid-load, its parquet and
           PMTiles range reads share one uncached connection to the data host
           with these thumbnails (each of which is also revalidated every
           visit -- the host sends cache-control: no-cache). Holding the srcs
           back until the briefing settles keeps ~49 image fetches from
           queueing ahead of the readings the person is actually waiting on;
           fetchpriority=low covers the no-briefing case. -->
      <img
        v-if="entry.thumbnail && !deferMedia"
        :src="entry.thumbnail"
        :alt="thumbnailAlt"
        :crossorigin="crossOriginMedia"
        loading="lazy"
        fetchpriority="low"
        @error="onThumbnailError"
      >
      <span v-else class="sa-row-placeholder-icon" aria-hidden="true">
        <BIconTable v-if="entry.loaded && !entry.spatial" />
        <BIconImage v-else-if="entry.raster" />
        <BIconMap v-else />
      </span>
    </span>

    <span class="sa-row-main">
      <span class="sa-row-title-line">
        <span class="sa-row-title">{{ displayTitle }}</span>
        <span v-if="entry.raster" class="sa-row-kind">Imagery</span>
        <span v-else-if="entry.loaded && !entry.spatial" class="sa-row-kind">Table</span>
        <span v-if="locationBadge && !locationAnswer" class="sa-row-join-tag">
          {{ locationBadge }}
        </span>
      </span>

      <span v-if="locationAnswer" class="sa-row-answer">
        {{ $t('sa.home.rowAnswer', { answer: locationAnswer }) }}
      </span>
      <span v-else-if="displayBlurb" class="sa-row-blurb">{{ displayBlurb }}</span>

      <span v-if="metaLine" class="sa-row-meta">{{ metaLine }}</span>
    </span>

    <span v-if="showCategory" class="sa-row-cat">
      {{ entry.groupTitle }}
    </span>

    <span class="sa-row-updated">{{ updatedLabel }}</span>
    <span class="sa-row-chev" aria-hidden="true">&rsaquo;</span>
  </StacLink>
</template>

<script>
import { defineComponent } from 'vue';
import { mapState } from 'vuex';
import BIconImage from '~icons/bi/image';
import BIconMap from '~icons/bi/map';
import BIconTable from '~icons/bi/table';
import homeConfig from '../../config/home.config';
import StacLink from './StacLink.vue';

function formatUpdatedShort(iso) {
  if (!iso || typeof iso !== 'string') {
    return '';
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return '';
  }
  const ageDays = (Date.now() - d.getTime()) / 86400000;
  if (ageDays < 45) {
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  }
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export default defineComponent({
  name: 'SaDatasetRow',
  components: {
    BIconImage,
    BIconMap,
    BIconTable,
    StacLink
  },
  props: {
    entry: {
      type: Object,
      required: true
    },
    showCategory: {
      type: Boolean,
      default: false
    },
    locationBadge: {
      type: String,
      default: null
    },
    locationAnswer: {
      type: String,
      default: null
    },
    linkState: {
      type: Object,
      default: null
    },
    // True while an address briefing is loading: see the <img> comment.
    deferMedia: {
      type: Boolean,
      default: false
    }
  },
  methods: {
    // The CDN mirrors only collections the Portolan sync has crawled, so a
    // CDN thumbnail can 404 where the publisher's own URL works -- swap in
    // the fallback once, and never loop if that fails too.
    onThumbnailError(event) {
      const fallback = this.entry?.thumbnailFallback;
      const img = event?.target;
      if (!img || !fallback || img.dataset.fellBack === '1') {
        return;
      }
      img.dataset.fellBack = '1';
      img.src = fallback;
    }
  },
  computed: {
    ...mapState(['crossOriginMedia']),
    curated() {
      return homeConfig.datasetCopy?.[this.entry?.id] || null;
    },
    displayTitle() {
      return this.curated?.title || this.entry.title;
    },
    displayBlurb() {
      return this.curated?.blurb || this.entry.blurb;
    },
    thumbnailAlt() {
      return `${this.displayTitle} map thumbnail`;
    },
    catTint() {
      const gid = this.entry?.groupId || '';
      if (gid === 'environment-agriculture') {
        return 'water';
      }
      if (gid === 'public-safety') {
        return 'safety';
      }
      if (gid === 'zoning-land-use') {
        return 'land';
      }
      return 'neutral';
    },
    metaLine() {
      const parts = [];
      if (this.curated?.source) {
        parts.push(this.curated.source);
      }
      if (Number.isFinite(this.entry.rowCount) && this.entry.rowCount > 0) {
        parts.push(`${this.entry.rowCount.toLocaleString()} records`);
      }
      return parts.join(' · ');
    },
    updatedLabel() {
      return formatUpdatedShort(this.entry.updated);
    }
  }
});
</script>

<style lang="scss">
@import 'bootstrap/scss/mixins';
@import "../theme/variables.scss";

#stac-browser .sa-row {
  display: grid;
  grid-template-columns: $sa-row-columns-nocat;
  align-items: center;
  gap: 0 0.9rem;
  min-height: 4.15rem;
  padding: 0.65rem 0.95rem;
  color: $sa-ink;
  text-decoration: none;
  transition: background-color $sa-dur-quick $sa-ease-ui;

  &:hover {
    background-color: rgba($sa-canvas, 0.85);

    .sa-row-title {
      color: $sa-clay-dark;
    }

    .sa-row-chev {
      color: $sa-clay;
      transform: translateX(2px);
    }
  }

  &:focus-visible {
    outline: none;
    box-shadow: inset 0 0 0 2px $sa-clay;
  }
}

#stac-browser .sa-list-cats .sa-row {
  grid-template-columns: $sa-row-columns;
}

.sa-row-pic {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 72px;
  height: 48px;
  overflow: hidden;
  border-radius: $sa-radius-sm;
  background-color: $sa-sand;

  &::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    box-shadow: $sa-ring-inset;
    pointer-events: none;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.sa-row-pic-table {
  background-color: $sa-canvas;
}

.sa-row-pic-cat-water {
  background-color: $sa-teal-tint;
  color: $sa-teal-dark;
}

.sa-row-pic-cat-safety,
.sa-row-pic-cat-land {
  background-color: $sa-clay-tint;
  color: $sa-clay-dark;
}

.sa-row-pic-cat-neutral {
  background-color: $sa-sand;
  color: $sa-muted;
}

.sa-row-placeholder-icon {
  display: inline-flex;
  font-size: 1.05rem;
  opacity: 0.85;
}

.sa-row-main {
  display: flex;
  flex-direction: column;
  gap: 0.14rem;
  min-width: 0;
}

.sa-row-title-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.35rem 0.5rem;
  min-width: 0;
}

.sa-row-title {
  font-size: 0.94rem;
  font-weight: 600;
  line-height: 1.3;
  letter-spacing: -0.01em;
  transition: color $sa-dur-quick $sa-ease-ui;
}

.sa-row-kind {
  color: $sa-muted;
  font-size: 0.74rem;
  font-weight: 600;
}

.sa-row-join-tag {
  padding: 1px 6px;
  border-radius: $sa-radius-sm;
  background-color: $sa-sand;
  color: $sa-ink-soft;
  font-size: 0.72rem;
  font-weight: 600;
  white-space: nowrap;
}

.sa-row-answer {
  color: $sa-teal-dark;
  font-size: 0.84rem;
  font-weight: 600;
  line-height: 1.38;
}

.sa-row-blurb {
  overflow: hidden;
  color: $sa-ink-soft;
  font-size: 0.83rem;
  line-height: 1.38;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sa-row-meta {
  color: $sa-muted;
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums lining-nums;
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sa-row-cat {
  min-width: 0;
  overflow: hidden;
  color: $sa-muted;
  font-size: 0.8rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sa-row-updated {
  color: $sa-muted;
  font-size: 0.78rem;
  font-variant-numeric: tabular-nums lining-nums;
  text-align: right;
  white-space: nowrap;
}

.sa-row-chev {
  color: $sa-line-strong;
  font-size: 1.15rem;
  line-height: 1;
  text-align: right;
  transition:
    color $sa-dur-quick $sa-ease-ui,
    transform $sa-dur-quick $sa-ease-ui;
}

@include media-breakpoint-down(lg) {
  #stac-browser .sa-row,
  #stac-browser .sa-list-cats .sa-row {
    grid-template-columns: 60px minmax(0, 1fr);
    row-gap: 0.2rem;
    padding: 0.65rem 0.8rem;
  }

  .sa-row-pic {
    width: 60px;
    height: 44px;
    align-self: start;
    margin-top: 2px;
  }

  .sa-row-cat,
  .sa-row-updated,
  .sa-row-chev {
    display: none;
  }

  .sa-row-blurb {
    display: none;
  }
}
</style>
