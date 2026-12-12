<template>
  <div class="sa-footer-wrap">
    <div class="sa-footer">
      <div class="sa-footer-about">
        <div class="sa-footer-brand">
          <img :src="logoUrl" alt="" class="sa-footer-logo">
          <span class="sa-footer-name">314maps</span>
        </div>
        <p class="sa-footer-note">
          {{ $t('sa.footer.note') }}
          <span v-if="copiedDate" class="sa-footer-updated">{{ $t('sa.footer.copied', { date: copiedDate }) }}</span>
        </p>
        <p class="sa-footer-meta">
          <i18n-t keypath="sa.footer.officialSources" tag="span" scope="global">
            <template #portal>
              <a :href="portalUrl" target="_blank" rel="noopener noreferrer">{{ $t('sa.footer.portal') }}</a>
            </template>
            <template #gis>
              <a :href="gisUrl" target="_blank" rel="noopener noreferrer">{{ $t('sa.footer.gis') }}</a>
            </template>
          </i18n-t>
          <template v-if="contactUrl">
            &middot;
            <a :href="contactUrl">{{ $t('sa.footer.report') }}</a>
          </template>
          <template v-if="llmsUrl">
            &middot;
            <a :href="llmsUrl" target="_blank" rel="noopener noreferrer">{{ $t('sa.footer.llms') }}</a>
          </template>
        </p>
      </div>

      <nav v-for="column in columns" :key="column.title" :aria-label="column.title" class="sa-footer-col">
        <h2>{{ column.title }}</h2>
        <ul>
          <li v-for="link in column.links" :key="link.url">
            <a :href="link.url" target="_blank" rel="noopener noreferrer">{{ link.label }}</a>
          </li>
        </ul>
      </nav>
    </div>

    <div v-if="builderUrl" class="sa-footer-credit">
      <span>
        {{ $t('sa.footer.builtByPrefix') }}
        <a :href="builderUrl" target="_blank" rel="noopener noreferrer">{{ builderName }}</a>
      </span>
    </div>
  </div>
</template>

<script>
import { defineComponent } from 'vue';
import { mapGetters } from 'vuex';
import homeConfig from '../../config/home.config';

// Mounted at upstream's footer-start widget hook via widgets.config.js.
// Carries the quiet community attribution and last-updated date instead of a top banner.
export default defineComponent({
  name: 'SaFooter',
  computed: {
    ...mapGetters(['root']),
    logoUrl() {
      return `${import.meta.env.BASE_URL}logo.svg`;
    },
    builderName() {
      return homeConfig.builderName || 'Taylor Geospatial Engine';
    },
    builderUrl() {
      return homeConfig.builderUrl || null;
    },
    columns() {
      return homeConfig.footer?.columns || [];
    },
    portalUrl() {
      return homeConfig.officialSiteUrl;
    },
    gisUrl() {
      return homeConfig.gisHubUrl;
    },
    contactUrl() {
      return homeConfig.contactUrl || null;
    },
    llmsUrl() {
      return homeConfig.llmsUrl || null;
    },
    copiedDate() {
      const date = new Date(this.root?.updated || NaN);
      if (Number.isNaN(date.getTime())) {
        return null;
      }
      return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
    }
  }
});
</script>

<style lang="scss">
@import 'bootstrap/scss/mixins';
@import "../theme/variables.scss";

#stac-browser .sa-footer {
  display: grid;
  grid-template-columns: minmax(0, 1.7fr) repeat(3, minmax(0, 1fr));
  gap: 1.5rem 2rem;
  margin-bottom: 1.25rem;
  text-align: left;

  @include media-breakpoint-down(lg) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @include media-breakpoint-down(sm) {
    grid-template-columns: minmax(0, 1fr);
  }

  h2 {
    margin: 0 0 0.55rem;
    font-size: 0.76rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: $sa-muted;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    padding: 0.18rem 0;
  }

  a {
    color: $sa-ink-soft;
    font-size: 0.85rem;
    font-weight: 500;
    transition: color $sa-dur-quick $sa-ease-ui;

    &:hover {
      color: $sa-teal;
      text-decoration: underline;
    }
  }
}

.sa-footer-about {
  @include media-breakpoint-down(lg) {
    grid-column: 1 / -1;
  }
}

.sa-footer-brand {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
}

.sa-footer-logo {
  width: 1.45rem;
  height: 1.45rem;
  border-radius: 5px;
}

.sa-footer-name {
  font-size: 0.98rem;
  font-weight: 700;
  letter-spacing: -0.025em;
  color: $sa-ink;
}

#stac-browser .sa-footer-note {
  max-width: 44ch;
  margin: 0 0 0.4rem;
  color: $sa-muted;
  font-size: 0.83rem;
  line-height: 1.55;
}

.sa-footer-updated {
  margin-left: 0.25rem;
  font-variant-numeric: tabular-nums;
}

#stac-browser .sa-footer-meta {
  max-width: 48ch;
  margin: 0;
  color: $sa-muted;
  font-size: 0.8rem;
  line-height: 1.5;

  a {
    color: $sa-teal;
    font-size: 0.8rem;
    text-decoration: underline;

    &:hover {
      color: $sa-teal-dark;
    }
  }
}

.sa-footer-credit {
  margin-bottom: 1rem;
  padding-top: 0.85rem;
  border-top: 1px solid $sa-line;
  color: $sa-muted;
  font-size: 0.82rem;
  text-align: left;

  a {
    color: $sa-teal;
    font-weight: 600;
    text-decoration: underline;

    &:hover {
      color: $sa-teal-dark;
    }
  }
}
</style>
