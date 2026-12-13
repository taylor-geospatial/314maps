<template>
  <section class="sa-ask" aria-labelledby="sa-ask-heading">
    <div class="sa-ask-head">
      <div class="sa-ask-title-inline">
        <h2 id="sa-ask-heading">{{ totalCount }} St. Louis questions, mapped</h2>
        <span class="sa-ask-head-hint">Mapped reports &amp; reusable prompts</span>
      </div>

      <div class="sa-ask-head-actions">
        <div class="sa-ask-nav-group" role="group" aria-label="Scroll featured questions">
          <button
            type="button"
            class="sa-ask-scroll-btn"
            aria-label="Scroll questions left"
            @click="scrollGallery(-1)"
          >
            <BIconChevronLeft aria-hidden="true" />
          </button>
          <button
            type="button"
            class="sa-ask-scroll-btn"
            aria-label="Scroll questions right"
            @click="scrollGallery(1)"
          >
            <BIconChevronRight aria-hidden="true" />
          </button>
        </div>

        <button
          ref="browseTrigger"
          type="button"
          class="sa-ask-browse-btn"
          @click="openDrawer"
        >
          <span>Browse all {{ totalCount }}</span>
          <BIconArrowRight aria-hidden="true" />
        </button>
      </div>
    </div>

    <div class="sa-ask-rail-wrap">
      <div
        ref="galleryRail"
        class="sa-ask-rail"
        role="region"
        aria-label="Featured St. Louis questions gallery"
        tabindex="0"
      >
        <article
          v-for="item in featuredQuestions"
          :key="item.id"
          class="sa-ask-card"
          :data-question-id="item.id"
        >
          <div class="sa-ask-card-top">
            <span
              class="sa-ask-tag"
              :class="`sa-ask-tag-${themeTone(item.theme)}`"
            >
              {{ themeShortLabel(item.theme, item.themeLabel) }}
            </span>
            <span class="sa-ask-layers">{{ item.datasets.length }} datasets</span>
          </div>

          <h3 class="sa-ask-hook">
            <a
              :href="questionHref(item.id)"
              class="sa-ask-hook-link"
              @click="onQuestionClick($event, item.id)"
            >
              {{ item.hook }}
            </a>
          </h3>

          <p v-if="teaserFor(item.id)" class="sa-ask-teaser">
            {{ teaserFor(item.id) }}
          </p>
          <p v-else class="sa-ask-question">
            {{ item.question }}
          </p>

          <div class="sa-ask-card-foot">
            <a
              :href="questionHref(item.id)"
              class="sa-ask-map-link"
              @click="onQuestionClick($event, item.id)"
            >
              <span>View map</span>
              <BIconArrowRight aria-hidden="true" />
            </a>

            <button
              type="button"
              class="sa-ask-copy-btn"
              :class="{ 'is-copied': copiedId === item.id }"
              :title="copyPromptHint"
              @click="copyPrompt(item)"
            >
              <BIconCheck2 v-if="copiedId === item.id" aria-hidden="true" />
              <BIconClipboard v-else aria-hidden="true" />
              <span aria-live="polite">
                {{ copiedId === item.id ? copyPromptCopied : copyPromptLabel }}
              </span>
            </button>
          </div>
        </article>
      </div>
    </div>

    <div
      v-if="drawerOpen"
      class="sa-ask-backdrop"
      role="presentation"
      @click.self="closeDrawer"
    >
      <div
        ref="drawerPanel"
        class="sa-ask-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-ask-drawer-title"
      >
        <div class="sa-ask-drawer-head">
          <div class="sa-ask-drawer-titles">
            <h2 id="sa-ask-drawer-title">All {{ totalCount }} St. Louis questions</h2>
            <p class="sa-ask-drawer-meta">
              <span role="status">Showing {{ drawerFiltered.length }} of {{ totalCount }}</span>
              <span aria-hidden="true">&middot;</span>
              <a
                :href="questionHref('')"
                @click="onQuestionClick($event, '', { fromDrawer: true })"
              >All {{ totalCount }} questions</a>
              <span aria-hidden="true">&middot;</span>
              <a :href="llmsUrl">llms.txt</a>
            </p>
          </div>
          <button
            type="button"
            class="sa-ask-close-btn"
            aria-label="Close all questions"
            @click="closeDrawer"
          >
            <BIconXLg aria-hidden="true" />
          </button>
        </div>

        <div class="sa-ask-drawer-controls">
          <label class="sa-ask-search-box" for="sa-ask-drawer-search">
            <BIconSearch class="sa-ask-search-icon" aria-hidden="true" />
            <input
              id="sa-ask-drawer-search"
              ref="drawerSearch"
              v-model="drawerQuery"
              type="search"
              class="sa-ask-search-input"
              placeholder="Filter by neighborhood, topic, or dataset (e.g. tornado, LRA, redlining, floodplain)..."
              autocomplete="off"
            >
            <button
              v-if="drawerQuery"
              type="button"
              class="sa-ask-search-clear"
              aria-label="Clear question search"
              @click="drawerQuery = ''"
            >
              Clear
            </button>
          </label>

          <div class="sa-ask-drawer-themes" role="tablist" aria-label="Filter drawer questions by theme">
            <button
              type="button"
              role="tab"
              class="sa-ask-theme-pill"
              :aria-selected="drawerTheme === 'all' ? 'true' : 'false'"
              @click="drawerTheme = 'all'"
            >
              <span>All</span>
              <span class="sa-ask-theme-count">{{ totalCount }}</span>
            </button>
            <button
              type="button"
              role="tab"
              class="sa-ask-theme-pill"
              :aria-selected="drawerTheme === 'featured' ? 'true' : 'false'"
              @click="drawerTheme = 'featured'"
            >
              <span>Featured</span>
              <span class="sa-ask-theme-count">{{ featuredQuestions.length }}</span>
            </button>
            <button
              v-for="theme in themes"
              :key="`drawer-${theme.id}`"
              type="button"
              role="tab"
              class="sa-ask-theme-pill"
              :aria-selected="drawerTheme === theme.id ? 'true' : 'false'"
              @click="drawerTheme = theme.id"
            >
              <span>{{ theme.shortLabel }}</span>
              <span class="sa-ask-theme-count">{{ theme.count }}</span>
            </button>
          </div>
        </div>

        <div class="sa-ask-drawer-body">
          <div v-if="loadingAll && !allQuestions" class="sa-ask-loading" role="status">
            Loading all {{ totalCount }} St. Louis questions&hellip;
          </div>

          <div v-else-if="drawerFiltered.length === 0" class="sa-ask-empty">
            <p>No questions match "{{ drawerQuery }}".</p>
            <button
              type="button"
              class="sa-ask-browse-btn"
              @click="resetDrawerFilters"
            >
              Show all {{ totalCount }} questions
            </button>
          </div>

          <ul v-else class="sa-ask-drawer-list">
            <li
              v-for="item in drawerFiltered"
              :key="`drawer-q-${item.id}`"
              class="sa-ask-drawer-item"
              :data-drawer-question-id="item.id"
            >
              <div class="sa-ask-card-top">
                <span
                  class="sa-ask-tag"
                  :class="`sa-ask-tag-${themeTone(item.theme)}`"
                >
                  {{ item.themeLabel }}
                </span>
                <span class="sa-ask-layers">{{ item.datasets.length }} datasets</span>
              </div>

              <h3 class="sa-ask-drawer-hook">
                <a
                  :href="questionHref(item.id)"
                  class="sa-ask-hook-link"
                  @click="onQuestionClick($event, item.id, { fromDrawer: true })"
                >
                  {{ item.hook }}
                </a>
              </h3>

              <p v-if="teaserFor(item.id)" class="sa-ask-drawer-teaser">
                {{ teaserFor(item.id) }}
              </p>

              <p class="sa-ask-drawer-question">{{ item.question }}</p>
              <p class="sa-ask-drawer-why">{{ item.why }}</p>

              <div class="sa-ask-datasets" aria-label="Joined datasets">
                <a
                  v-for="(dsId, idx) in item.datasets"
                  :key="`${item.id}-${dsId}`"
                  :href="datasetHref(dsId)"
                  class="sa-ask-ds-pill"
                  @click="onDatasetClick($event, dsId, { fromDrawer: true })"
                >
                  {{ item.datasetLabels[idx] || dsId }}
                </a>
              </div>

              <div class="sa-ask-drawer-actions">
                <a
                  :href="questionHref(item.id)"
                  class="sa-ask-explore-btn"
                  @click="onQuestionClick($event, item.id, { fromDrawer: true })"
                >
                  <span>Explore answer &amp; map</span>
                  <BIconArrowRight aria-hidden="true" />
                </a>

                <button
                  type="button"
                  class="sa-ask-copy-btn"
                  :class="{ 'is-copied': copiedId === item.id }"
                  :title="copyPromptHint"
                  :aria-describedby="`sa-ask-prompt-hint-${item.id}`"
                  @click="copyPrompt(item)"
                >
                  <BIconCheck2 v-if="copiedId === item.id" aria-hidden="true" />
                  <BIconClipboard v-else aria-hidden="true" />
                  <span aria-live="polite">
                    {{ copiedId === item.id ? copyPromptCopied : copyPromptLabel }}
                  </span>
                </button>

                <p :id="`sa-ask-prompt-hint-${item.id}`" class="sa-ask-prompt-hint">
                  {{ copyPromptHint }}
                </p>

                <details class="sa-ask-prompt-details">
                  <summary>Preview prompt</summary>
                  <pre class="sa-ask-prompt-pre"><code>{{ item.agentPrompt }}</code></pre>
                </details>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </section>
</template>

<script>
import { defineComponent } from 'vue';
import BIconArrowRight from '~icons/bi/arrow-right';
import BIconCheck2 from '~icons/bi/check2';
import BIconChevronLeft from '~icons/bi/chevron-left';
import BIconChevronRight from '~icons/bi/chevron-right';
import BIconClipboard from '~icons/bi/clipboard';
import BIconSearch from '~icons/bi/search';
import BIconXLg from '~icons/bi/x-lg';
import homeConfig from '../../config/home.config';
import {
  FEATURED_AGENT_QUESTIONS,
  QUESTION_THEMES,
  THEME_BY_ID,
  TOTAL_AGENT_QUESTIONS,
  datasetBrowserHref,
  datasetBrowserPath,
  filterAgentQuestions,
  loadAllAgentQuestions,
  questionBrowserHref,
  questionBrowserPath,
  questionPageHref
} from '../data/saAgentQuestions';
import { getAnswerTeaser } from '../data/saAnswerTeasers';
import { COPY_PROMPT_COPIED, COPY_PROMPT_HINT, COPY_PROMPT_LABEL } from '../utils/saConstants';

const COPIED_MS = 2000;
const SCROLL_STEP_PX = 312;

export default defineComponent({
  name: 'SaAgentQuestions',
  components: {
    BIconArrowRight,
    BIconCheck2,
    BIconChevronLeft,
    BIconChevronRight,
    BIconClipboard,
    BIconSearch,
    BIconXLg
  },
  props: {
    entries: {
      type: Array,
      default: () => []
    }
  },
  emits: ['open-dataset', 'open-question'],
  data() {
    return {
      themes: QUESTION_THEMES,
      featuredQuestions: FEATURED_AGENT_QUESTIONS,
      totalCount: TOTAL_AGENT_QUESTIONS,
      allQuestions: null,
      loadingAll: false,
      drawerOpen: false,
      drawerTheme: 'all',
      drawerQuery: '',
      copiedId: null,
      copyPromptLabel: COPY_PROMPT_LABEL,
      copyPromptCopied: COPY_PROMPT_COPIED,
      copyPromptHint: COPY_PROMPT_HINT
    };
  },
  computed: {
    entryMap() {
      const map = new Map();
      for (const entry of this.entries || []) {
        if (entry?.id) {
          map.set(entry.id, entry);
        }
      }
      return map;
    },
    llmsUrl() {
      return homeConfig.llmsUrl;
    },
    questionsPageUrl() {
      const base = String(homeConfig.siteUrl || '').replace(/\/+$/, '');
      return `${base}/questions/`;
    },
    drawerFiltered() {
      const source = this.allQuestions || this.featuredQuestions;
      return filterAgentQuestions(source, {
        theme: this.drawerTheme,
        query: this.drawerQuery
      });
    }
  },
  beforeUnmount() {
    clearTimeout(this._copiedTimer);
    this.detachDrawerListeners();
  },
  methods: {
    themeTone(themeId) {
      return THEME_BY_ID[themeId]?.tone || 'clay';
    },
    themeShortLabel(themeId, fallback) {
      return THEME_BY_ID[themeId]?.shortLabel || fallback || themeId;
    },
    teaserFor(questionId) {
      return getAnswerTeaser(questionId);
    },
    useDevSpaRoutes() {
      return Boolean(import.meta.env?.DEV) && import.meta.env?.MODE === 'development';
    },
    questionHref(questionId) {
      if (this.useDevSpaRoutes()) {
        return questionBrowserHref(questionId);
      }
      return questionPageHref(questionId);
    },
    datasetHref(datasetId) {
      return datasetBrowserHref(datasetId, this.entryMap);
    },
    scrollGallery(direction) {
      const rail = this.$refs.galleryRail;
      if (!rail) {
        return;
      }
      const delta = direction * SCROLL_STEP_PX;
      if (typeof rail.scrollBy === 'function') {
        rail.scrollBy({ left: delta, behavior: 'smooth' });
      }
      else {
        rail.scrollLeft += delta;
      }
    },
    onQuestionClick(event, questionId, { fromDrawer = false } = {}) {
      if (fromDrawer) {
        this.closeDrawer({ restoreFocus: false });
      }
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
        return;
      }
      this.$emit('open-question', questionId);
      if (this.useDevSpaRoutes() && this.$router) {
        const path = questionBrowserPath(questionId);
        event.preventDefault();
        this.$router.push(path).catch(() => null);
      }
    },
    onDatasetClick(event, datasetId, { fromDrawer = false } = {}) {
      if (fromDrawer) {
        this.closeDrawer({ restoreFocus: false });
      }
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
        return;
      }
      const entry = this.entryMap.get(datasetId);
      if (entry && entry.link) {
        event.preventDefault();
        this.$emit('open-dataset', entry);
        return;
      }
      if (this.$router) {
        const path = datasetBrowserPath(datasetId, this.entryMap);
        if (path && path !== '/') {
          event.preventDefault();
          this.$router.push(path).catch(() => null);
        }
      }
    },
    async ensureAllLoaded() {
      if (this.allQuestions || this.loadingAll) {
        return;
      }
      this.loadingAll = true;
      try {
        this.allQuestions = await loadAllAgentQuestions();
      }
      catch (err) {
        console.warn('Could not load full St. Louis questions list:', err);
      }
      finally {
        this.loadingAll = false;
      }
    },
    async openDrawer() {
      this.drawerOpen = true;
      this.drawerTheme = 'all';
      this.attachDrawerListeners();
      this.$nextTick(() => {
        this.$refs.drawerSearch?.focus();
      });
      await this.ensureAllLoaded();
    },
    closeDrawer({ restoreFocus = true } = {}) {
      if (!this.drawerOpen) {
        return;
      }
      this.drawerOpen = false;
      this.detachDrawerListeners();
      if (restoreFocus) {
        this.$nextTick(() => {
          this.$refs.browseTrigger?.focus();
        });
      }
    },
    resetDrawerFilters() {
      this.drawerTheme = 'all';
      this.drawerQuery = '';
      this.$nextTick(() => {
        this.$refs.drawerSearch?.focus();
      });
    },
    onKeydown(event) {
      if (event.key === 'Escape' && this.drawerOpen) {
        event.preventDefault();
        this.closeDrawer();
      }
    },
    attachDrawerListeners() {
      if (typeof window !== 'undefined') {
        window.addEventListener('keydown', this.onKeydown);
      }
      if (typeof document !== 'undefined' && document.body) {
        this._prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
      }
    },
    detachDrawerListeners() {
      if (typeof window !== 'undefined') {
        window.removeEventListener('keydown', this.onKeydown);
      }
      if (typeof document !== 'undefined' && document.body && this._prevOverflow !== undefined) {
        document.body.style.overflow = this._prevOverflow;
        this._prevOverflow = undefined;
      }
    },
    async copyPrompt(item) {
      const text = item?.agentPrompt;
      if (!text) {
        return;
      }
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
        }
        else if (typeof document !== 'undefined') {
          const area = document.createElement('textarea');
          area.value = text;
          area.setAttribute('readonly', '');
          area.style.position = 'fixed';
          area.style.opacity = '0';
          document.body.appendChild(area);
          area.select();
          document.execCommand('copy');
          document.body.removeChild(area);
        }
        else {
          return;
        }
      }
      catch {
        return;
      }
      this.copiedId = item.id;
      clearTimeout(this._copiedTimer);
      this._copiedTimer = setTimeout(() => {
        if (this.copiedId === item.id) {
          this.copiedId = null;
        }
      }, COPIED_MS);
    }
  }
});
</script>

<style lang="scss">
@import 'bootstrap/scss/mixins';
@import "../theme/variables.scss";

.sa-ask {
  margin: 0 0 1.25rem;
  padding: 0.75rem 0.95rem 0.85rem;
  border-radius: $sa-radius-lg;
  background-color: rgba($sa-paper, 0.72);
  border: 1px solid $sa-line;

  @include media-breakpoint-down(sm) {
    padding: 0.65rem 0.75rem 0.75rem;
  }
}

.sa-ask-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  margin-bottom: 0.6rem;
}

.sa-ask-title-inline {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25rem 0.65rem;
  min-width: 0;
}

#stac-browser .sa-ask h2,
.sa-ask h2 {
  margin: 0;
  color: $sa-ink;
  font-family: $sa-font-display;
  font-size: 1.08rem;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: -0.015em;
}

.sa-ask-head-hint {
  color: $sa-muted;
  font-size: 0.78rem;
  line-height: 1.2;

  @include media-breakpoint-down(sm) {
    display: none;
  }
}

.sa-ask-head-actions {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-shrink: 0;
}

.sa-ask-nav-group {
  display: inline-flex;
  align-items: center;
  gap: 0.22rem;
}

.sa-ask-scroll-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.85rem;
  height: 1.85rem;
  padding: 0;
  border: 1px solid $sa-line;
  border-radius: $sa-radius-sm;
  background-color: $sa-paper;
  color: $sa-ink-soft;
  cursor: pointer;
  transition:
    background-color $sa-dur-quick $sa-ease-ui,
    border-color $sa-dur-quick $sa-ease-ui,
    color $sa-dur-quick $sa-ease-ui;

  &:hover {
    background-color: $sa-canvas;
    border-color: $sa-line-strong;
    color: $sa-ink;
  }

  &:focus-visible {
    outline: 2px solid $sa-clay;
    outline-offset: 2px;
  }
}

.sa-ask-browse-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  min-height: 1.85rem;
  padding: 0.25rem 0.72rem;
  border: 1px solid $sa-clay;
  border-radius: $sa-radius-sm;
  background-color: $sa-clay;
  color: $sa-paper;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color $sa-dur-quick $sa-ease-ui,
    border-color $sa-dur-quick $sa-ease-ui;

  &:hover {
    background-color: $sa-clay-dark;
    border-color: $sa-clay-dark;
  }

  &:focus-visible {
    outline: 2px solid $sa-clay;
    outline-offset: 2px;
  }
}

// Horizontal scroll-snap gallery rail
.sa-ask-rail-wrap {
  position: relative;

  &::after {
    content: "";
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    width: 34px;
    pointer-events: none;
    background: linear-gradient(to right, rgba($sa-paper, 0), rgba($sa-canvas, 0.92));
  }
}

.sa-ask-rail {
  display: flex;
  flex-wrap: nowrap;
  gap: 12px;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scroll-behavior: smooth;
  scrollbar-width: none;
  padding: 1px 28px 2px 1px;

  &::-webkit-scrollbar {
    display: none;
  }

  &:focus-visible {
    outline: 2px solid $sa-clay;
    outline-offset: 2px;
    border-radius: $sa-radius;
  }
}

.sa-ask-card {
  flex: 0 0 300px;
  scroll-snap-align: start;
  display: flex;
  flex-direction: column;
  padding: 12px 14px;
  border-radius: $sa-radius;
  background-color: $sa-paper;
  border: 1px solid $sa-line;
  box-shadow: 0 1px 2px rgba($sa-ink, 0.03);
  transition:
    border-color $sa-dur-quick $sa-ease-ui,
    box-shadow $sa-dur-quick $sa-ease-ui;

  @include media-breakpoint-down(sm) {
    flex: 0 0 272px;
  }

  &:hover {
    border-color: rgba($sa-clay, 0.42);
    box-shadow: $sa-shadow-card;
  }
}

.sa-ask-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem;
  margin-bottom: 0.38rem;
}

.sa-ask-tag {
  display: inline-flex;
  align-items: center;
  padding: 0.12rem 0.44rem;
  border-radius: $sa-radius-sm;
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: 0.01em;
}

.sa-ask-tag-clay {
  background-color: $sa-clay-tint;
  color: $sa-clay-dark;
}

.sa-ask-tag-teal {
  background-color: $sa-teal-tint;
  color: $sa-teal-dark;
}

.sa-ask-layers {
  color: $sa-muted;
  font-family: $sa-font-mono;
  font-size: 0.69rem;
  font-variant-numeric: tabular-nums lining-nums;
  white-space: nowrap;
}

#stac-browser .sa-ask-hook,
.sa-ask-hook {
  margin: 0 0 0.34rem;
  color: $sa-ink;
  font-family: $sa-font-sans;
  font-size: 0.89rem;
  font-weight: 700;
  line-height: 1.28;
  letter-spacing: -0.01em;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

#stac-browser .sa-ask-hook-link,
.sa-ask-hook-link {
  color: inherit;
  text-decoration: none;

  &:hover {
    color: $sa-clay-dark;
    text-decoration: underline;
  }
}

.sa-ask-teaser {
  margin: 0 0 0.55rem;
  padding: 0.28rem 0.48rem;
  border-left: 2.5px solid $sa-teal;
  border-radius: 0 $sa-radius-xs $sa-radius-xs 0;
  background-color: $sa-teal-tint;
  color: $sa-teal-dark;
  font-size: 0.77rem;
  font-weight: 600;
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.sa-ask-question {
  margin: 0 0 0.55rem;
  color: $sa-ink-soft;
  font-size: 0.79rem;
  line-height: 1.38;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.sa-ask-card-foot {
  margin-top: auto;
  padding-top: 0.45rem;
  border-top: 1px solid rgba($sa-ink, 0.06);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem;
}

#stac-browser .sa-ask-map-link,
.sa-ask-map-link {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  padding: 0.24rem 0.58rem;
  border-radius: $sa-radius-sm;
  background-color: $sa-clay;
  color: $sa-paper;
  font-size: 0.74rem;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
  transition: background-color $sa-dur-quick $sa-ease-ui;

  &:hover {
    background-color: $sa-clay-dark;
    color: $sa-paper;
    text-decoration: none;
  }

  &:focus-visible {
    outline: 2px solid $sa-clay;
    outline-offset: 2px;
  }
}

#stac-browser .sa-ask-explore-btn,
.sa-ask-explore-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.34rem;
  padding: 0.34rem 0.76rem;
  border-radius: $sa-radius-sm;
  background-color: $sa-clay;
  color: $sa-paper;
  font-size: 0.79rem;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;

  &:hover {
    background-color: $sa-clay-dark;
    color: $sa-paper;
    text-decoration: none;
  }
}

.sa-ask-copy-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.24rem 0.55rem;
  border: 1px solid $sa-line;
  border-radius: $sa-radius-sm;
  background-color: $sa-canvas;
  color: $sa-ink-soft;
  font-size: 0.73rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition:
    background-color $sa-dur-quick $sa-ease-ui,
    border-color $sa-dur-quick $sa-ease-ui,
    color $sa-dur-quick $sa-ease-ui;

  &:hover {
    background-color: $sa-clay-tint;
    border-color: rgba($sa-clay, 0.45);
    color: $sa-clay-dark;
  }

  &.is-copied {
    background-color: $sa-teal-tint;
    border-color: rgba($sa-teal, 0.45);
    color: $sa-teal-dark;
  }

  &:focus-visible {
    outline: 2px solid $sa-clay;
    outline-offset: 2px;
  }
}

// Drawer styles (keeps full 50-question explorer with 7 theme tabs + search)
.sa-ask-kicker {
  margin: 0 0 0.25rem;
  color: $sa-clay-dark;
  font-family: $sa-font-mono;
  font-size: 0.72rem;
  font-weight: 500;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.sa-ask-loading {
  padding: 1.4rem 1rem;
  color: $sa-muted;
  font-size: 0.88rem;
  text-align: center;
}

.sa-ask-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1080;
  display: flex;
  justify-content: flex-end;
  background-color: rgba($sa-ink, 0.45);
}

.sa-ask-drawer {
  display: flex;
  flex-direction: column;
  width: min(740px, 100vw);
  height: 100%;
  background-color: $sa-canvas;
  border-left: 1px solid $sa-line;
  box-shadow: -12px 0 40px rgba($sa-ink, 0.18);
  overflow: hidden;
}

.sa-ask-drawer-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.15rem 1.35rem 0.9rem;
  background-color: $sa-paper;
  border-bottom: 1px solid $sa-line;
}

.sa-ask-drawer-titles {
  min-width: 0;

  h2 {
    margin: 0 0 0.25rem;
    color: $sa-ink;
    font-family: $sa-font-display;
    font-size: clamp(1.25rem, 2.2vw, 1.5rem);
    font-weight: 600;
    line-height: 1.2;
  }
}

.sa-ask-drawer-meta {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  color: $sa-muted;
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums lining-nums;

  a {
    color: $sa-teal;
    font-weight: 500;
    text-decoration: underline;
    text-decoration-color: rgba($sa-teal, 0.35);
    text-underline-offset: 2px;

    &:hover {
      color: $sa-teal-dark;
    }
  }
}

.sa-ask-close-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.15rem;
  height: 2.15rem;
  flex-shrink: 0;
  border: 1px solid $sa-line;
  border-radius: $sa-radius;
  background-color: $sa-canvas;
  color: $sa-ink-soft;
  cursor: pointer;
  transition: background-color $sa-dur-quick $sa-ease-ui, color $sa-dur-quick $sa-ease-ui;

  &:hover {
    background-color: $sa-sand;
    color: $sa-ink;
  }

  &:focus-visible {
    outline: 2px solid $sa-clay;
    outline-offset: 2px;
  }
}

.sa-ask-drawer-controls {
  padding: 0.8rem 1.35rem 0;
  background-color: $sa-paper;
  border-bottom: 1px solid $sa-line;
}

.sa-ask-search-box {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0 0 0.65rem;
  padding: 0.42rem 0.72rem;
  border: 1px solid $sa-line;
  border-radius: $sa-radius;
  background-color: $sa-canvas;

  &:focus-within {
    border-color: $sa-clay;
    box-shadow: $sa-focus-ring;
    background-color: $sa-paper;
  }
}

.sa-ask-search-icon {
  color: $sa-muted;
  flex-shrink: 0;
}

.sa-ask-search-input {
  flex: 1 1 auto;
  min-width: 0;
  border: 0;
  background: transparent;
  color: $sa-ink;
  font-size: 0.87rem;
  outline: none;

  &::placeholder {
    color: $sa-muted;
  }
}

.sa-ask-search-clear {
  padding: 0.16rem 0.45rem;
  border: 0;
  border-radius: $sa-radius-xs;
  background-color: $sa-sand;
  color: $sa-ink-soft;
  font-size: 0.74rem;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    background-color: $sa-sand-hover;
    color: $sa-ink;
  }
}

.sa-ask-drawer-themes {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 0.2rem;
  overflow-x: auto;
  scrollbar-width: none;
  padding-right: 1rem;
  -webkit-mask-image: linear-gradient(to right, black 94%, transparent 100%);
  mask-image: linear-gradient(to right, black 94%, transparent 100%);

  &::-webkit-scrollbar {
    display: none;
  }
}

.sa-ask-theme-pill {
  position: relative;
  display: inline-flex;
  align-items: baseline;
  gap: 0.3rem;
  padding: 0.42rem 0.62rem 0.54rem;
  border: 0;
  background: transparent;
  color: $sa-muted;
  font-size: 0.8rem;
  font-weight: 500;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
  transition: color $sa-dur-quick $sa-ease-ui;

  &::after {
    content: "";
    position: absolute;
    right: 0.45rem;
    bottom: 0;
    left: 0.45rem;
    height: 2px;
    border-radius: 2px 2px 0 0;
    background-color: transparent;
    transition: background-color $sa-dur-quick $sa-ease-ui;
  }

  &:hover {
    color: $sa-ink;
  }

  &[aria-selected="true"] {
    color: $sa-ink;
    font-weight: 600;

    &::after {
      background-color: $sa-clay;
    }

    .sa-ask-theme-count {
      color: $sa-clay-dark;
    }
  }

  &:focus-visible {
    outline: none;
    box-shadow: inset 0 0 0 2px $sa-clay;
    border-radius: $sa-radius-sm;
  }
}

.sa-ask-theme-count {
  color: $sa-muted;
  font-family: $sa-font-mono;
  font-size: 0.72rem;
  font-variant-numeric: tabular-nums lining-nums;
}

.sa-ask-drawer-body {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 1rem 1.35rem 2rem;

  @include media-breakpoint-down(sm) {
    padding: 0.85rem 0.9rem 1.5rem;
  }
}

.sa-ask-drawer-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
}

.sa-ask-drawer-item {
  padding: 1rem 1.1rem;
  border-radius: $sa-radius;
  background-color: $sa-paper;
  border: 1px solid $sa-line;
}

#stac-browser .sa-ask-drawer-hook,
.sa-ask-drawer-hook {
  margin: 0 0 0.35rem;
  color: $sa-ink;
  font-family: $sa-font-sans;
  font-size: 0.97rem;
  font-weight: 700;
  line-height: 1.3;
}

.sa-ask-drawer-teaser {
  margin: 0 0 0.5rem;
  padding: 0.42rem 0.62rem;
  border-left: 3px solid $sa-teal;
  border-radius: 0 $sa-radius-xs $sa-radius-xs 0;
  background-color: $sa-teal-tint;
  color: $sa-teal-dark;
  font-size: 0.84rem;
  font-weight: 600;
  line-height: 1.42;
}

.sa-ask-drawer-question {
  margin: 0 0 0.45rem;
  color: $sa-ink;
  font-size: 0.9rem;
  line-height: 1.52;
}

.sa-ask-drawer-why {
  margin: 0 0 0.7rem;
  color: $sa-muted;
  font-size: 0.82rem;
  line-height: 1.48;
}

.sa-ask-datasets {
  display: flex;
  flex-wrap: wrap;
  gap: 0.34rem;
  margin-bottom: 0.85rem;
}

#stac-browser .sa-ask-ds-pill,
.sa-ask-ds-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.16rem 0.5rem;
  border-radius: $sa-radius-sm;
  background-color: $sa-canvas;
  border: 1px solid rgba($sa-ink, 0.1);
  color: $sa-teal-dark;
  font-size: 0.73rem;
  font-weight: 500;
  line-height: 1.3;
  text-decoration: none;
  transition:
    background-color $sa-dur-quick $sa-ease-ui,
    border-color $sa-dur-quick $sa-ease-ui,
    color $sa-dur-quick $sa-ease-ui;

  &:hover {
    background-color: $sa-teal-tint;
    border-color: rgba($sa-teal, 0.38);
    color: $sa-teal-dark;
    text-decoration: none;
  }

  &:focus-visible {
    outline: 2px solid $sa-teal;
    outline-offset: 1px;
  }
}

.sa-ask-drawer-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.55rem 0.75rem;
  padding-top: 0.65rem;
  border-top: 1px solid rgba($sa-ink, 0.06);
}

// Says what the copied prompt is actually for. Without it "Copy AI prompt"
// reads as a developer affordance rather than "take this to ChatGPT".
.sa-ask-prompt-hint {
  flex: 1 1 100%;
  order: 3;
  margin: 0;
  color: $sa-muted;
  font-size: 0.78rem;
  line-height: 1.45;
}

.sa-ask-prompt-details {
  flex: 1 1 14rem;
  order: 2;
  min-width: 0;

  summary {
    display: inline-block;
    padding: 0.34rem 0.2rem;
    color: $sa-teal;
    font-size: 0.78rem;
    font-weight: 600;
    cursor: pointer;

    &:hover {
      color: $sa-teal-dark;
      text-decoration: underline;
    }
  }
}

.sa-ask-prompt-pre {
  margin: 0.55rem 0 0;
  padding: 0.75rem 0.85rem;
  border-radius: $sa-radius-sm;
  background-color: $sa-code-bg;
  color: $sa-code-fg;
  font-family: $sa-font-mono;
  font-size: 0.76rem;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;

  code {
    color: inherit;
    background: transparent;
  }
}

.sa-ask-empty {
  padding: 2rem 1rem;
  text-align: center;
  color: $sa-ink-soft;

  p {
    margin: 0 0 0.9rem;
  }
}
</style>
