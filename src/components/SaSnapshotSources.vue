<template>
  <div class="sa-snap-disclosures">
    <details class="sa-snap-details">
      <summary>{{ $t('sa.home.location.sources') }}</summary>
      <div class="sa-snap-details-body">
        <p class="sa-snap-method">
          Compiled from public records at
          <span class="sa-snap-coord">{{ coordsText }}</span>.
          Activity counts cover a ¼-mile (400 m, ~5-minute walk) radius around the pin.
          County median household income reference ($49,515) is from U.S. Census ACS 5-year estimates for Cameron County.
        </p>
        <ul v-if="sourceList.length > 0" class="sa-snap-source-list">
          <li v-for="item in sourceList" :key="item.id">
            <StacLink :data="item.link" :title="item.title" hideIcon>
              {{ item.title }}
            </StacLink>
            <span v-if="item.updated" class="sa-snap-source-date">· updated {{ item.updated }}</span>
          </li>
        </ul>
      </div>
    </details>

    <details class="sa-snap-details">
      <summary>{{ $t('sa.home.location.safety') }}</summary>
      <div class="sa-snap-details-body">
        <p class="sa-snap-method">
          Official state public safety lookup:
          <a
            href="https://publicsite.dps.texas.gov/SexOffenderRegistry"
            target="_blank"
            rel="noopener noreferrer"
          >
            Texas DPS Public Sex Offender Registry{{ briefing?.zip ? ` (ZIP ${briefing.zip})` : '' }} &nearr;
          </a>
        </p>
      </div>
    </details>
  </div>
</template>

<script>
import { defineComponent } from 'vue';
import StacLink from './StacLink.vue';

const SOURCE_IDS = [
  'cameron-cad-parcels-2026',
  'fema-nfhl-flood-zones',
  'noaa-slr-inundation',
  'usda-ssurgo-soils',
  'cob-zoning-districts',
  'harlingen-zoning',
  'spi-zoning',
  'la-feria-zoning',
  'cameron-cities-2026',
  'census-starbase-boundary-2026',
  'cameron-commissioner-precincts',
  'tea-cameron-school-districts-2026',
  'census-tiger-cameron-zctas',
  'tx-oag-colonias-2020',
  'census-acs5-cameron-2024',
  'cameron-elections-2024-precincts',
  'cdc-places-cameron-2025',
  'cameron-fire-ems-stations',
  'cameron-hospitals',
  'rgvmpo-collisions-severity'
];

export default defineComponent({
  name: 'SaSnapshotSources',
  components: {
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
    entries: {
      type: Array,
      default: () => []
    }
  },
  computed: {
    coordsText() {
      const lat = Number(this.location?.lat);
      const lon = Number(this.location?.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        return '';
      }
      return `${lat.toFixed(5)}° N, ${Math.abs(lon).toFixed(5)}° W`;
    },
    sourceList() {
      const byId = new Map((this.entries || []).filter(e => e?.id).map(e => [e.id, e]));
      const out = [];
      for (const id of SOURCE_IDS) {
        const entry = byId.get(id);
        if (!entry) {
          continue;
        }
        let updated = '';
        if (entry.updated) {
          const d = new Date(entry.updated);
          if (!Number.isNaN(d.getTime())) {
            updated = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
          }
        }
        out.push({ id, title: entry.title, link: entry.link, updated });
      }
      return out;
    }
  }
});
</script>

<style lang="scss">
@import "../theme/variables.scss";

.sa-snap-disclosures {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 1.5rem;
  padding-top: 0.9rem;
  border-top: 1px solid $sa-line;
}

.sa-snap-details {
  font-size: 0.81rem;
  color: $sa-muted;

  summary {
    cursor: pointer;
    font-weight: 600;
    color: $sa-ink-soft;
    list-style: none;

    &::before {
      content: "▸ ";
      color: $sa-muted;
    }
  }

  &[open] summary::before {
    content: "▾ ";
  }
}

.sa-snap-details-body {
  margin-top: 0.5rem;
  max-width: 68ch;
}

.sa-snap-method {
  margin: 0 0 0.45rem;
  line-height: 1.5;

  a {
    color: $sa-teal;
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 2px;

    &:hover {
      color: $sa-clay-dark;
    }
  }
}

.sa-snap-coord {
  font-variant-numeric: tabular-nums lining-nums;
  color: $sa-ink-soft;
}

.sa-snap-source-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.9rem;

  a {
    color: $sa-teal;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }
}

.sa-snap-source-date {
  color: $sa-muted;
  font-size: 0.76rem;
}
</style>
