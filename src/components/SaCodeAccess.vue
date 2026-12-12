<template>
  <section class="sa-dev" aria-labelledby="sa-dev-heading">
    <button
      id="sa-dev-heading"
      type="button"
      class="sa-dev-trigger"
      :aria-expanded="open ? 'true' : 'false'"
      aria-controls="sa-dev-body"
      @click="open = !open"
    >
      <span class="sa-dev-left">
        <span class="sa-dev-icon" aria-hidden="true">
          <BIconCodeSlash />
        </span>
        <span class="sa-dev-titles">
          <span class="sa-dev-title">{{ $t('sa.home.use.heading') }}</span>
          <span class="sa-dev-sub">{{ $t('sa.home.use.subtitle') }}</span>
        </span>
      </span>
      <span class="sa-dev-right">
        <span class="sa-dev-formats">DuckDB &middot; Python &middot; QGIS</span>
        <BIconChevronDown class="sa-dev-chev" :class="{ 'is-open': open }" aria-hidden="true" />
      </span>
    </button>

    <div v-if="open" id="sa-dev-body" class="sa-dev-body">
      <div class="sa-code-intro">
        <p>{{ $t('sa.home.use.lead') }}</p>
        <p>{{ $t(`sa.home.use.${activeTool}.text`) }}</p>
        <p v-if="example && activeTool !== 'qgis'" class="sa-code-example">
          <i18n-t keypath="sa.home.use.exampleLabel" tag="span" scope="global">
            <template #dataset>
              <StacLink :data="example.entry.link" :title="example.entry.title" hideIcon />
            </template>
          </i18n-t>
        </p>
      </div>

      <div class="sa-code">
        <div class="sa-code-bar">
          <div class="sa-tabs" role="tablist" :aria-label="$t('sa.home.use.toolsLabel')" @keydown="onTabKey">
            <button
              v-for="tool in tools"
              :id="`sa-tab-${tool}`"
              :key="tool"
              ref="toolTabs"
              type="button"
              role="tab"
              class="sa-tab"
              :aria-selected="tool === activeTool ? 'true' : 'false'"
              :tabindex="tool === activeTool ? 0 : -1"
              aria-controls="sa-code-panel"
              @click="activeTool = tool"
            >
              {{ $t(`sa.home.use.${tool}.tab`) }}
            </button>
          </div>
          <button
            v-if="activeTool !== 'qgis'"
            type="button"
            class="sa-copy-btn"
            @click="copySnippet"
          >
            <span aria-live="polite">{{ copied ? $t('sa.home.use.copied') : $t('sa.home.use.copy') }}</span>
          </button>
        </div>

        <div
          v-if="activeTool === 'qgis'"
          id="sa-code-panel"
          class="sa-qgis-panel"
          role="tabpanel"
          aria-labelledby="sa-tab-qgis"
        >
          <p>{{ $t('sa.home.use.qgis.steps', { url: catalogRootUrl }) }}</p>
          <a :href="qgisPluginUrl" target="_blank" rel="noopener noreferrer" class="sa-qgis-link">
            {{ $t('sa.home.use.qgis.button') }} &rarr;
          </a>
        </div>
        <pre
          v-else
          id="sa-code-panel"
          role="tabpanel"
          tabindex="0"
          :aria-labelledby="`sa-tab-${activeTool}`"
        ><code>{{ snippets[activeTool] }}</code></pre>
      </div>
    </div>
  </section>
</template>

<script>
import { defineComponent } from 'vue';
import BIconChevronDown from '~icons/bi/chevron-down';
import BIconCodeSlash from '~icons/bi/code-slash';
import homeConfig from '../../config/home.config';
import { querySnippets } from '../utils/saHome';
import StacLink from './StacLink.vue';

const COPIED_MS = 2000;

// Collapsed-by-default developer disclosure so technical jargon stays out of the civic home flow.
export default defineComponent({
  name: 'SaCodeAccess',
  components: {
    BIconChevronDown,
    BIconCodeSlash,
    StacLink
  },
  props: {
    example: {
      type: Object,
      default: null
    }
  },
  data() {
    return {
      open: false,
      activeTool: 'duckdb',
      tools: ['duckdb', 'python', 'qgis'],
      copied: false
    };
  },
  computed: {
    snippets() {
      return querySnippets(this.example?.source || null, homeConfig.catalogBaseUrl);
    },
    catalogRootUrl() {
      const base = (homeConfig.catalogBaseUrl || 'https://data.source.coop/isaaccorley/956maps').replace(/\/+$/, '');
      return `${base}/catalog.json`;
    },
    qgisPluginUrl() {
      return homeConfig.qgisPluginUrl || 'https://plugins.qgis.org/plugins/portolan_registry_qgis/';
    }
  },
  watch: {
    activeTool() {
      this.copied = false;
    },
    snippets() {
      this.copied = false;
    }
  },
  beforeUnmount() {
    clearTimeout(this.copiedTimer);
  },
  methods: {
    onTabKey(event) {
      const deltas = { ArrowRight: 1, ArrowLeft: -1 };
      if (!(event.key in deltas)) {
        return;
      }
      event.preventDefault();
      const count = this.tools.length;
      const idx = (this.tools.indexOf(this.activeTool) + deltas[event.key] + count) % count;
      this.activeTool = this.tools[idx];
      this.$nextTick(() => this.$refs.toolTabs?.[idx]?.focus());
    },
    async copySnippet() {
      const text = this.snippets[this.activeTool];
      if (!text) {
        return;
      }
      try {
        await navigator.clipboard.writeText(text);
      }
      catch {
        return;
      }
      this.copied = true;
      clearTimeout(this.copiedTimer);
      this.copiedTimer = setTimeout(() => {
        this.copied = false;
      }, COPIED_MS);
    }
  }
});
</script>

<style lang="scss">
@import 'bootstrap/scss/mixins';
@import "../theme/variables.scss";

.sa-dev {
  margin-top: 2rem;
  border-radius: $sa-radius-lg;
  background-color: $sa-paper;
  box-shadow: $sa-shadow-control;
  overflow: hidden;
}

.sa-dev-trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  width: 100%;
  padding: 0.85rem 1.1rem;
  border: 0;
  background: transparent;
  color: $sa-ink;
  text-align: left;
  cursor: pointer;
  transition: background-color $sa-dur-quick $sa-ease-ui;

  &:hover {
    background-color: rgba($sa-canvas, 0.75);
  }

  &:focus-visible {
    outline: none;
    box-shadow: inset 0 0 0 2px $sa-clay;
  }
}

.sa-dev-left {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
}

.sa-dev-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  border-radius: $sa-radius;
  background-color: $sa-sand;
  color: $sa-ink-soft;
  font-size: 0.95rem;
}

.sa-dev-titles {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  min-width: 0;
}

.sa-dev-title {
  font-size: 0.92rem;
  font-weight: 600;
  color: $sa-ink;
}

.sa-dev-sub {
  font-size: 0.81rem;
  color: $sa-muted;
}

.sa-dev-right {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  flex-shrink: 0;
}

.sa-dev-formats {
  padding: 0.18rem 0.55rem;
  border-radius: $sa-radius-pill;
  background-color: $sa-canvas;
  box-shadow: inset 0 0 0 1px rgba($sa-ink, 0.07);
  color: $sa-muted;
  font-family: $sa-font-mono;
  font-size: 0.72rem;

  @include media-breakpoint-down(sm) {
    display: none;
  }
}

.sa-dev-chev {
  color: $sa-muted;
  transition: transform $sa-dur-fast $sa-ease-out;

  &.is-open {
    transform: rotate(180deg);
  }
}

.sa-dev-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.55fr);
  gap: 1.25rem 1.75rem;
  align-items: start;
  padding: 1.25rem;
  border-top: 1px solid rgba($sa-ink, 0.07);

  @include media-breakpoint-down(lg) {
    grid-template-columns: minmax(0, 1fr);
  }
}

.sa-code-intro {
  p {
    margin: 0 0 0.6rem;
    color: $sa-ink-soft;
    font-size: 0.88rem;
    line-height: 1.55;
  }

  .sa-code-example {
    color: $sa-muted;
    font-size: 0.82rem;
  }
}

.sa-code {
  overflow: hidden;
  border-radius: $sa-radius-md;
  background-color: $sa-code-bg;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.07);
  color: $sa-code-fg;

  pre {
    margin: 0;
    padding: 1rem 1.15rem;
    overflow-x: auto;
    color: $sa-code-fg;
    font-family: $sa-font-mono;
    font-size: 0.82rem;
    line-height: 1.55;
  }

  code {
    color: inherit;
    background: transparent;
  }
}

.sa-code-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.3rem 0.4rem;
  background-color: $sa-code-bar;
}

.sa-tabs {
  display: flex;
  gap: 2px;
}

.sa-tab,
.sa-copy-btn {
  padding: 0.35rem 0.7rem;
  border: 0;
  border-radius: $sa-radius-sm;
  background: transparent;
  color: $sa-code-muted;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color $sa-dur-quick $sa-ease-ui, color $sa-dur-quick $sa-ease-ui;

  &:hover {
    color: $sa-code-fg;
  }

  &:focus-visible {
    outline: 2px solid $sa-code-fg;
    outline-offset: -2px;
  }
}

.sa-tab[aria-selected="true"] {
  background-color: $sa-code-bg;
  color: $sa-code-fg;
}

.sa-qgis-panel {
  padding: 1rem 1.15rem;
  font-size: 0.85rem;
  line-height: 1.55;

  p {
    margin: 0 0 0.75rem;
    color: $sa-code-fg;
  }
}

#stac-browser .sa-qgis-link {
  color: $sa-clay-tint;
  font-weight: 600;
  text-decoration: underline;
}
</style>
