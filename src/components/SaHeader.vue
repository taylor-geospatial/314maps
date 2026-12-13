<template>
  <div class="sa-masthead site">
    <a class="sa-skip" href="#" @click.prevent="skipToContent">{{ $t('sa.skipToContent') }}</a>
    <div class="sa-utility-bar">
      <span>{{ $t('sa.utilityBar') }}</span>
    </div>
    <div class="sa-header">
      <div class="sa-header-left">
        <button
          v-if="showSidebarButton"
          type="button"
          class="sa-icon-btn"
          :aria-label="$t('sa.browseTree')"
          :aria-expanded="sidebarOpen ? 'true' : 'false'"
          :title="$t('sa.browseTree')"
          @click="$emit('toggleSidebar')"
        >
          <BIconList aria-hidden="true" />
        </button>
        <component
          :is="root ? 'StacLink' : 'div'"
          v-bind="root ? { data: root } : {}"
          class="sa-brand"
        >
          <img :src="logoUrl" alt="" class="sa-logo">
          <span class="sa-wordmark-name">314maps</span>
          <span class="sa-wordmark-sep" aria-hidden="true" />
          <span class="sa-wordmark-sub">{{ $t('sa.wordmarkSub') }}</span>
        </component>
      </div>

      <div class="sa-header-tools">
        <StacLink
          v-if="root && !isRoot"
          :data="root"
          class="sa-search-jump"
          hideIcon
        >
          <BIconSearch aria-hidden="true" />
          <span>{{ $t('sa.searchJump') }}</span>
        </StacLink>
        <button
          v-if="showAboutButton"
          id="popover-root-btn"
          type="button"
          class="sa-action"
          :title="serviceType"
          :aria-label="$t('sa.catalogInfo')"
        >
          <span class="sa-wide">{{ $t('sa.catalogInfo') }}</span>
          <span class="sa-narrow">{{ $t('sa.catalogInfoShort') }}</span>
        </button>
        <button v-if="canAuthenticate" type="button" class="sa-action" :title="authTitle" @click="$emit('logInOut')">
          <component :is="authIcon" v-if="authIcon" aria-hidden="true" />
          {{ authLabel }}
        </button>
        <LanguageChooser
          v-if="locales.length > 1"
          :data="data"
          :currentLocale="currentLocale"
          :locales="locales"
          @set-locale="locale => $emit('setLocale', locale)"
        />
        <button
          v-if="showColorToggle"
          type="button"
          class="sa-action"
          @click="$emit('toggleColorMode')"
        >
          {{ colorMode === 'light' ? $t('switchToDarkMode') : $t('switchToLightMode') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script>
import { defineAsyncComponent, defineComponent } from 'vue';
import { mapGetters, mapState } from 'vuex';
import BIconList from '~icons/bi/list';
import BIconSearch from '~icons/bi/search';
import Utils from '../utils';
import StacLink from './StacLink.vue';

function setMeta(id, content) {
  document.getElementById(id)?.setAttribute('content', content);
}

// Municipal civic masthead with top utility strip and solid navy bar.
export default defineComponent({
  name: 'SaHeader',
  components: {
    BIconList,
    BIconSearch,
    LanguageChooser: defineAsyncComponent(() => import('./LanguageChooser.vue')),
    StacLink
  },
  props: {
    root: {
      type: Object,
      default: null
    },
    showSidebarButton: {
      type: Boolean,
      default: true
    },
    sidebarOpen: {
      type: Boolean,
      default: false
    },
    showAboutButton: {
      type: Boolean,
      default: false
    },
    serviceType: {
      type: String,
      default: ''
    },
    canAuthenticate: {
      type: Boolean,
      default: false
    },
    authIcon: {
      type: [String, Object, Function],
      default: null
    },
    authLabel: {
      type: String,
      default: ''
    },
    authTitle: {
      type: String,
      default: ''
    },
    data: {
      type: Object,
      default: null
    },
    currentLocale: {
      type: String,
      default: 'en'
    },
    locales: {
      type: Array,
      default: () => []
    },
    showColorToggle: {
      type: Boolean,
      default: false
    },
    colorMode: {
      type: String,
      default: 'light'
    }
  },
  emits: ['toggleSidebar', 'logInOut', 'setLocale', 'toggleColorMode'],
  computed: {
    ...mapState(['catalogTitle']),
    ...mapGetters(['description', 'isRoot', 'title']),
    logoUrl() {
      return `${import.meta.env.BASE_URL}logo.svg`;
    },
    documentTitle() {
      const site = this.catalogTitle || '314maps';
      if (this.isRoot || !this.title || this.title === site) {
        return site;
      }
      return this.$t('sa.pageTitle', { title: this.title });
    }
  },
  watch: {
    documentTitle: {
      immediate: true,
      handler(title) {
        document.title = title;
        setMeta('og-title', title);
      }
    },
    description: {
      immediate: true,
      handler(description) {
        if (!description || this.isRoot) {
          return;
        }
        const summary = Utils.summarizeMd(description, 200);
        setMeta('meta-description', summary);
        setMeta('og-description', summary);
      }
    }
  },
  mounted() {
    this.updateUrl();
  },
  methods: {
    updateUrl() {
      setMeta('og-url', window.location.href);
    },
    skipToContent() {
      const main = document.querySelector('#stac-browser main, #stac-browser .sa-home');
      if (main) {
        main.setAttribute('tabindex', '-1');
        main.focus();
      }
    }
  }
});
</script>

<style lang="scss">
@import 'bootstrap/scss/mixins';
@import "../theme/variables.scss";

#stac-browser .sa-masthead {
  position: relative;
  color: $sa-paper;
}

#stac-browser .sa-utility-bar {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 1.8rem;
  padding-block: 0.28rem;
  color: $sa-line;
  font-size: 0.75rem;
  font-weight: 500;
  line-height: 1.3;

  &::before {
    content: "";
    position: absolute;
    z-index: -1;
    top: 0;
    bottom: 0;
    left: calc(50% - 50vw);
    width: 100vw;
    background-color: $sa-navy-deep;
  }

  @include media-breakpoint-down(sm) {
    font-size: 0.72rem;
  }
}

#stac-browser .sa-header {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  min-height: $sa-head-height;
  padding-block: 0;
  background: none;
  color: $sa-paper;

  &::before {
    content: "";
    position: absolute;
    z-index: -1;
    top: 0;
    bottom: 0;
    left: calc(50% - 50vw);
    width: 100vw;
    background-color: $sa-navy;
  }

  &::after {
    content: "";
    position: absolute;
    left: calc(50% - 50vw);
    bottom: 0;
    width: 100vw;
    height: 3px;
    background-color: $sa-header-stripe;
    pointer-events: none;
  }
}

#stac-browser .sa-skip {
  position: absolute;
  left: 0;
  top: -3rem;
  z-index: 50;
  padding: 0.45rem 0.75rem;
  border-radius: $sa-radius;
  background-color: $sa-paper;
  color: $sa-navy;
  font-size: 0.85rem;
  font-weight: 700;

  &:focus {
    top: 0.5rem;
  }
}

.sa-header-left {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  min-width: 0;
}

#stac-browser .sa-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 1px solid rgba(255, 255, 255, 0.24);
  border-radius: $sa-radius;
  background-color: rgba(255, 255, 255, 0.08);
  color: $sa-paper;
  font-size: 1rem;
  text-decoration: none;
  cursor: pointer;
  transition:
    background-color $sa-dur-quick $sa-ease-ui,
    border-color $sa-dur-quick $sa-ease-ui;

  &:hover {
    background-color: rgba(255, 255, 255, 0.16);
    border-color: rgba(255, 255, 255, 0.42);
    color: $sa-paper;
  }

  &:focus-visible {
    outline: 2px solid $sa-paper;
    outline-offset: 2px;
  }
}

#stac-browser .sa-brand {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-width: 0;
  color: $sa-paper;
  text-decoration: none;

  &:hover .sa-wordmark-name {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
}

.sa-logo {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  border-radius: $sa-radius;
}

.sa-wordmark-name {
  font-size: 1.15rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1;
  color: $sa-paper;
}

.sa-wordmark-sep {
  width: 1px;
  height: 15px;
  background-color: rgba(255, 255, 255, 0.28);

  @include media-breakpoint-down(md) {
    display: none;
  }
}

.sa-wordmark-sub {
  color: $sa-line;
  font-size: 0.82rem;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;

  @include media-breakpoint-down(md) {
    display: none;
  }
}

.sa-header-tools {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-shrink: 0;

  .btn {
    border-color: rgba(255, 255, 255, 0.24);
    background-color: rgba(255, 255, 255, 0.08);
    color: $sa-paper;

    &:hover {
      background-color: rgba(255, 255, 255, 0.16);
      border-color: rgba(255, 255, 255, 0.42);
      color: $sa-paper;
    }
  }
}

#stac-browser .sa-search-jump {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  height: 32px;
  padding: 0 0.7rem;
  border: 1px solid rgba(255, 255, 255, 0.24);
  border-radius: $sa-radius;
  background-color: rgba(255, 255, 255, 0.08);
  color: $sa-paper;
  font-size: 0.82rem;
  font-weight: 600;
  text-decoration: none;
  transition:
    background-color $sa-dur-quick $sa-ease-ui,
    border-color $sa-dur-quick $sa-ease-ui;

  &:hover {
    background-color: rgba(255, 255, 255, 0.16);
    border-color: rgba(255, 255, 255, 0.42);
    color: $sa-paper;
  }

  @include media-breakpoint-down(sm) {
    display: none;
  }
}

#stac-browser .sa-action {
  display: inline-flex;
  align-items: center;
  height: 32px;
  padding: 0 0.65rem;
  border: 1px solid transparent;
  border-radius: $sa-radius;
  background: transparent;
  color: #e2e8f0;
  font-size: 0.84rem;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color $sa-dur-quick $sa-ease-ui,
    color $sa-dur-quick $sa-ease-ui,
    border-color $sa-dur-quick $sa-ease-ui;

  &:hover,
  &[aria-expanded="true"] {
    background-color: rgba(255, 255, 255, 0.14);
    border-color: rgba(255, 255, 255, 0.24);
    color: $sa-paper;
  }

  &:focus-visible {
    outline: 2px solid $sa-paper;
    outline-offset: 2px;
  }
}

#stac-browser .sa-narrow {
  @include media-breakpoint-up(sm) {
    display: none;
  }
}

#stac-browser .sa-wide {
  @include media-breakpoint-down(sm) {
    display: none;
  }
}
</style>
