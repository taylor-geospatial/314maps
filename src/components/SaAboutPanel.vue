<template>
  <div class="sa-about">
    <div class="sa-about-brand">
      <img :src="logoUrl" alt="" class="sa-about-logo">
      <span class="sa-about-name">314maps</span>
    </div>

    <p class="sa-about-lede">{{ $t('sa.about.lede') }}</p>

    <p class="sa-about-note">
      {{ $t('sa.about.sources') }}
      <span v-if="copiedDate" class="sa-about-updated">{{ $t('sa.footer.copied', { date: copiedDate }) }}</span>
    </p>

    <dl class="sa-about-links">
      <dt>{{ $t('sa.about.exploreHeading') }}</dt>
      <dd>
        <a :href="catalogUrl" target="_blank" rel="noopener noreferrer">{{ $t('sa.about.catalogJson') }}</a>
      </dd>
      <dd>
        <a :href="datasetsUrl">{{ $t('sa.about.datasetDirectory') }}</a>
      </dd>
      <dd>
        <a :href="llmsUrl" target="_blank" rel="noopener noreferrer">{{ $t('sa.footer.llms') }}</a>
      </dd>
      <dd>
        <a :href="githubUrl" target="_blank" rel="noopener noreferrer">{{ $t('sa.about.github') }}</a>
      </dd>
    </dl>

    <p class="sa-about-disclaimer">
      <i18n-t keypath="sa.about.disclaimer" tag="span" scope="global">
        <template #portal>
          <a :href="portalUrl" target="_blank" rel="noopener noreferrer">{{ $t('sa.footer.portal') }}</a>
        </template>
        <template #gis>
          <a :href="gisUrl" target="_blank" rel="noopener noreferrer">{{ $t('sa.footer.gis') }}</a>
        </template>
      </i18n-t>
    </p>

    <p v-if="builderUrl" class="sa-about-credit">
      {{ $t('sa.footer.builtByPrefix') }}
      <a :href="builderUrl" target="_blank" rel="noopener noreferrer">{{ builderName }}</a>
    </p>
  </div>
</template>

<script>
import { defineComponent } from 'vue';
import { mapGetters } from 'vuex';
import homeConfig from '../../config/home.config';

// Mounted in place of upstream's RootStats in the "About" popover
// (StacBrowser.vue's #popover-root, triggered by SaHeader.vue's
// #popover-root-btn). RootStats showed a developer-facing STAC conformance
// + collection-count dump -- real information, but not an answer to "what
// is this site and can I trust it", which is what a reader clicking a
// header button labelled "About" is actually asking. The catalog JSON link
// below keeps that technical view one click away rather than deleting it.
export default defineComponent({
  name: 'SaAboutPanel',
  computed: {
    ...mapGetters(['root']),
    logoUrl() {
      return `${import.meta.env.BASE_URL}logo.svg`;
    },
    catalogUrl() {
      return this.root ? this.root.getAbsoluteUrl() : `${homeConfig.catalogBaseUrl}/catalog.json`;
    },
    datasetsUrl() {
      return `${homeConfig.siteUrl}/datasets/`;
    },
    llmsUrl() {
      return homeConfig.llmsUrl;
    },
    githubUrl() {
      return homeConfig.githubRepoUrl || homeConfig.githubOrgUrl;
    },
    portalUrl() {
      return homeConfig.officialSiteUrl;
    },
    gisUrl() {
      return homeConfig.gisHubUrl;
    },
    builderName() {
      return homeConfig.builderName || 'Taylor Geospatial Engine';
    },
    builderUrl() {
      return homeConfig.builderUrl || null;
    },
    // Same "honest, not live" pattern as SaFooter.vue's copiedDate -- the
    // catalog's own `updated` timestamp, not a hand-written claim.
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
@import "../theme/variables.scss";

#stac-browser .sa-about {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  max-width: 320px;
}

#stac-browser .sa-about-brand {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

#stac-browser .sa-about-logo {
  width: 26px;
  height: 26px;
  border-radius: 4px;
}

#stac-browser .sa-about-name {
  font-weight: 700;
  font-size: 1rem;
  color: $sa-ink;
}

#stac-browser .sa-about-lede,
#stac-browser .sa-about-note,
#stac-browser .sa-about-disclaimer {
  margin: 0;
  font-size: 0.86rem;
  line-height: 1.5;
  color: $sa-ink-soft;
}

#stac-browser .sa-about-updated {
  color: $sa-muted;
}

#stac-browser .sa-about-disclaimer {
  color: $sa-muted;
  font-style: italic;
}

#stac-browser .sa-about-links {
  margin: 0;
  padding: 0.7rem 0;
  border-top: 1px solid $sa-line;
  border-bottom: 1px solid $sa-line;
}

#stac-browser .sa-about-links dt {
  font-size: 0.72rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: $sa-muted;
  margin-bottom: 0.4rem;
}

#stac-browser .sa-about-links dd {
  margin: 0 0 0.35rem;
}

#stac-browser .sa-about-links dd:last-child {
  margin-bottom: 0;
}

#stac-browser .sa-about-links a,
#stac-browser .sa-about-credit a {
  color: $sa-clay;
  font-size: 0.86rem;
  font-weight: 600;
  text-decoration: none;
}

#stac-browser .sa-about-links a:hover,
#stac-browser .sa-about-credit a:hover {
  text-decoration: underline;
  text-underline-offset: 2px;
}

#stac-browser .sa-about-credit {
  margin: 0;
  font-size: 0.8rem;
  color: $sa-muted;
}
</style>
