<template>
  <main class="sa-q-page" :class="{ 'is-index': !activeId }">
    <!-- Index mode: /questions -->
    <template v-if="!activeId">
      <nav class="sa-q-topbar" aria-label="Question explorer navigation">
        <div class="sa-q-topbar-left">
          <a href="#/" class="sa-q-back-link" @click="onNavClick($event, '/')">
            <BIconArrowLeft aria-hidden="true" />
            <span>Back to 314maps</span>
          </a>
        </div>
        <div class="sa-q-topbar-actions">
          <a :href="llmsUrl" class="sa-q-btn-secondary">
            <span>Query guide (llms.txt)</span>
          </a>
        </div>
      </nav>

      <header class="sa-q-index-head">
        <h1>{{ totalCount }} St. Louis questions, mapped</h1>
        <p class="sa-q-summary">
          Each map combines multiple St. Louis public datasets. Open any map and data table, or copy the prompt to explore further.
        </p>
      </header>

      <div class="sa-q-index-controls">
        <label class="sa-q-search-box" for="sa-q-index-search">
          <BIconSearch class="sa-q-search-icon" aria-hidden="true" />
          <input
            id="sa-q-index-search"
            v-model="indexQuery"
            type="search"
            class="sa-q-search-input"
            placeholder="Filter by neighborhood, topic, or dataset (e.g. tornado, LRA, redlining, floodplain)..."
            autocomplete="off"
          >
          <button
            v-if="indexQuery"
            type="button"
            class="sa-q-search-clear"
            aria-label="Clear search"
            @click="indexQuery = ''"
          >
            Clear
          </button>
        </label>

        <div class="sa-q-theme-tabs" role="tablist" aria-label="Filter questions by topic">
          <button
            type="button"
            role="tab"
            class="sa-q-theme-tab"
            :aria-selected="indexTheme === 'all' ? 'true' : 'false'"
            @click="indexTheme = 'all'"
          >
            <span>All</span>
            <span class="sa-q-theme-count">{{ totalCount }}</span>
          </button>
          <button
            type="button"
            role="tab"
            class="sa-q-theme-tab"
            :aria-selected="indexTheme === 'featured' ? 'true' : 'false'"
            @click="indexTheme = 'featured'"
          >
            <span>Featured</span>
            <span class="sa-q-theme-count">{{ featuredCount }}</span>
          </button>
          <button
            v-for="theme in themes"
            :key="theme.id"
            type="button"
            role="tab"
            class="sa-q-theme-tab"
            :aria-selected="indexTheme === theme.id ? 'true' : 'false'"
            @click="indexTheme = theme.id"
          >
            <span>{{ theme.shortLabel }}</span>
            <span class="sa-q-theme-count">{{ theme.count }}</span>
          </button>
        </div>
      </div>

      <p class="sa-q-index-status" role="status">
        Showing {{ indexFiltered.length }} of {{ totalCount }} questions
      </p>

      <div v-if="indexLoading" class="sa-q-state-card" role="status">
        Loading St. Louis questions&hellip;
      </div>

      <div v-else-if="indexFiltered.length === 0" class="sa-q-state-card">
        <p>No questions match "{{ indexQuery }}".</p>
        <button type="button" class="sa-q-btn-primary" @click="resetIndexFilters">
          Show all {{ totalCount }} questions
        </button>
      </div>

      <div v-else class="sa-q-index-grid">
        <article
          v-for="item in indexFiltered"
          :key="item.id"
          class="sa-q-index-card"
          :data-question-id="item.id"
        >
          <div class="sa-q-card-meta">
            <span class="sa-q-badge" :class="`sa-q-badge-${themeTone(item.theme)}`">
              {{ themeShortLabel(item.theme, item.themeLabel) }}
            </span>
            <span class="sa-q-layer-count">{{ item.datasets.length }} datasets</span>
          </div>

          <h2 class="sa-q-index-card-title">
            <a
              :href="questionHref(item.id)"
              @click="onNavClick($event, questionPath(item.id))"
            >
              {{ item.hook }}
            </a>
          </h2>

          <p v-if="teaserFor(item.id)" class="sa-q-teaser-strip">
            {{ teaserFor(item.id) }}
          </p>
          <p class="sa-q-index-card-q">{{ item.question }}</p>

          <div class="sa-q-index-card-foot">
            <a
              :href="questionHref(item.id)"
              class="sa-q-card-primary-link"
              @click="onNavClick($event, questionPath(item.id))"
            >
              <span>Explore answer &amp; map</span>
              <BIconArrowRight aria-hidden="true" />
            </a>
            <button
              type="button"
              class="sa-q-btn-ghost"
              :class="{ 'is-copied': copiedKey === `prompt:${item.id}` }"
              @click="copyText(item.agentPrompt, `prompt:${item.id}`)"
            >
              <BIconCheck2 v-if="copiedKey === `prompt:${item.id}`" aria-hidden="true" />
              <BIconClipboard v-else aria-hidden="true" />
              <span>{{ copiedKey === `prompt:${item.id}` ? 'Copied' : 'Copy prompt' }}</span>
            </button>
          </div>
        </article>
      </div>
    </template>

    <!-- Detail mode: /questions/:id -->
    <template v-else>
      <nav class="sa-q-topbar" aria-label="Question navigation">
        <div class="sa-q-topbar-left">
          <a href="#/" class="sa-q-back-link" @click="onNavClick($event, '/')">
            <BIconArrowLeft aria-hidden="true" />
            <span>Back to 314maps</span>
          </a>
          <span class="sa-q-topbar-sep" aria-hidden="true">/</span>
          <a href="#/questions" class="sa-q-crumb-link" @click="onNavClick($event, '/questions')">
            All {{ totalCount }} questions
          </a>
          <span
            v-if="questionMeta"
            class="sa-q-badge"
            :class="`sa-q-badge-${themeTone(questionMeta.theme)}`"
          >
            {{ questionMeta.themeLabel }}
          </span>
        </div>

        <div class="sa-q-topbar-actions">
          <button
            type="button"
            class="sa-q-btn-primary"
            :class="{ 'is-copied': copiedKey === 'share' }"
            @click="copyShareLink"
          >
            <BIconCheck2 v-if="copiedKey === 'share'" aria-hidden="true" />
            <BIconLink45deg v-else aria-hidden="true" />
            <span aria-live="polite">{{ copiedKey === 'share' ? 'Copied' : 'Share map link' }}</span>
          </button>

          <button
            v-if="questionMeta?.agentPrompt"
            type="button"
            class="sa-q-btn-secondary"
            :class="{ 'is-copied': copiedKey === 'prompt' }"
            :title="copyPromptHint"
            aria-describedby="sa-q-prompt-hint"
            @click="copyText(questionMeta.agentPrompt, 'prompt')"
          >
            <BIconCheck2 v-if="copiedKey === 'prompt'" aria-hidden="true" />
            <BIconClipboard v-else aria-hidden="true" />
            <span aria-live="polite">
              {{ copiedKey === 'prompt' ? copyPromptCopied : copyPromptLabel }}
            </span>
          </button>
        </div>

        <p v-if="questionMeta?.agentPrompt" id="sa-q-prompt-hint" class="sa-q-prompt-hint">
          {{ copyPromptHint }}
        </p>
      </nav>

      <!-- Loading state -->
      <section v-if="loading" class="sa-q-state-card sa-q-loading" role="status">
        <p class="sa-q-loading-title">Loading verified answer &amp; map layers&hellip;</p>
        <p v-if="questionMeta" class="sa-q-loading-sub">{{ questionMeta.question }}</p>
      </section>

      <!-- Error / 404 state -->
      <section v-else-if="loadError" class="sa-q-state-card sa-q-error" role="alert">
        <p class="sa-q-eyebrow">{{ notFound ? 'Answer not available yet' : 'Could not load answer' }}</p>
        <h1 class="sa-q-error-title">
          {{ questionMeta ? questionMeta.hook : 'Question not found' }}
        </h1>
        <p v-if="questionMeta" class="sa-q-error-question">{{ questionMeta.question }}</p>
        <p class="sa-q-error-msg">
          {{ loadError }}
        </p>

        <div class="sa-q-error-actions">
          <button type="button" class="sa-q-btn-primary" @click="loadQuestion(activeId)">
            Retry
          </button>
          <a href="#/questions" class="sa-q-btn-secondary" @click="onNavClick($event, '/questions')">
            Browse all {{ totalCount }} questions
          </a>
          <button
            v-if="questionMeta?.agentPrompt"
            type="button"
            class="sa-q-btn-secondary"
            :class="{ 'is-copied': copiedKey === 'prompt' }"
            :title="copyPromptHint"
            @click="copyText(questionMeta.agentPrompt, 'prompt')"
          >
            <BIconCheck2 v-if="copiedKey === 'prompt'" aria-hidden="true" />
            <BIconClipboard v-else aria-hidden="true" />
            <span>{{ copiedKey === 'prompt' ? copyPromptCopied : copyPromptLabel }}</span>
          </button>
        </div>
      </section>

      <!-- Full Verified Answer & Map -->
      <article v-else-if="answer" class="sa-q-article">
        <header class="sa-q-header">
          <p v-if="questionMeta" class="sa-q-resident-q">
            {{ questionMeta.question }}
          </p>
          <h1 class="sa-q-headline">{{ answer.headline || questionMeta?.hook || activeId }}</h1>

          <!-- The generated summary is one 1.1k-3.6k character string. Shown as
               a single paragraph it buried the map below a 900px-tall laptop
               viewport, so it is shaped into paragraphs (saAnswerText.js) with
               only the lead one open until "Show more". -->
          <div v-if="summaryParagraphs.length > 0" class="sa-q-summary-block">
            <div
              id="sa-q-summary"
              class="sa-q-summary-body"
              :class="{ 'is-collapsed': summaryIsCollapsible && !summaryOpen }"
            >
              <p
                v-for="(para, idx) in summaryParagraphs"
                :key="`summary-${idx}`"
                class="sa-q-summary"
              >
                {{ para }}
              </p>
            </div>
            <button
              v-if="summaryIsCollapsible"
              type="button"
              class="sa-q-summary-toggle"
              :aria-expanded="summaryOpen ? 'true' : 'false'"
              aria-controls="sa-q-summary"
              @click="summaryOpen = !summaryOpen"
            >
              <span>{{ summaryOpen ? 'Show less' : 'Show more' }}</span>
              <BIconChevronDown class="sa-q-summary-caret" aria-hidden="true" />
            </button>
          </div>

          <p v-if="answer.generatedAt" class="sa-q-dateline">
            Data snapshot: {{ answer.generatedAt }}
          </p>
        </header>

        <!-- Hero Interactive MapLibre GL Map -->
        <section v-if="answer.map" class="sa-q-map-section" aria-labelledby="sa-q-map-title">
          <div class="sa-q-map-bar">
            <div class="sa-q-map-titles">
              <h2 id="sa-q-map-title">{{ answer.map.title || 'Interactive Map' }}</h2>
              <p v-if="answer.map.subtitle" class="sa-q-map-sub">{{ answer.map.subtitle }}</p>
            </div>

            <div
              v-if="mapLayers.length > 1"
              class="sa-q-layer-toggles"
              role="group"
              aria-label="Toggle map layers"
            >
              <button
                v-for="layer in mapLayers"
                :key="layer.id"
                type="button"
                class="sa-q-layer-toggle"
                :class="{ 'is-off': !isLayerVisible(layer.id) }"
                :aria-pressed="isLayerVisible(layer.id) ? 'true' : 'false'"
                @click="toggleLayer(layer.id)"
              >
                <span
                  class="sa-q-layer-dot"
                  :style="{ backgroundColor: layerSwatchColor(layer) }"
                  aria-hidden="true"
                />
                <span>{{ layer.name }}</span>
              </button>
            </div>
          </div>

          <div class="sa-q-map-stage">
            <div
              ref="mapEl"
              class="sa-q-map-canvas"
              role="region"
              :aria-label="answer.map.title || 'Interactive St. Louis map'"
            />

            <div v-if="mapError" class="sa-q-map-notice" role="status">
              {{ mapError }}
            </div>

            <!-- Floating Legend. On a 380px-tall phone stage the legend plus
                 the inspector card covered most of the map, so below md it
                 collapses behind this chip. -->
            <button
              v-if="activeLegendGroups.length > 0"
              type="button"
              class="sa-q-legend-toggle"
              :aria-expanded="legendOpen ? 'true' : 'false'"
              aria-controls="sa-q-legend"
              @click="legendOpen = !legendOpen"
            >
              {{ legendOpen ? 'Hide legend' : 'Legend' }}
            </button>

            <aside
              v-if="activeLegendGroups.length > 0"
              id="sa-q-legend"
              class="sa-q-legend"
              :class="{ 'is-open': legendOpen }"
              aria-label="Map legend"
            >
              <div
                v-for="group in activeLegendGroups"
                :key="group.id"
                class="sa-q-legend-group"
              >
                <p v-if="activeLegendGroups.length > 1" class="sa-q-legend-title">{{ group.name }}</p>
                <ul class="sa-q-legend-list">
                  <li
                    v-for="(item, idx) in group.items"
                    :key="`${group.id}-${idx}`"
                    class="sa-q-legend-item"
                  >
                    <span
                      class="sa-q-legend-swatch"
                      :class="`is-${group.type}`"
                      :style="{ backgroundColor: item.color }"
                      aria-hidden="true"
                    />
                    <span>{{ item.label }}</span>
                  </li>
                </ul>
              </div>
            </aside>

            <!-- Click Inspector Card (mirrors popup in accessible structured layout) -->
            <aside
              v-if="selectedFeature"
              class="sa-q-inspector"
              aria-label="Selected map feature"
            >
              <div class="sa-q-inspector-head">
                <div>
                  <p v-if="selectedFeature.layerName && selectedFeature.layerName !== selectedFeature.title" class="sa-q-inspector-layer">
                    {{ selectedFeature.layerName }}
                  </p>
                  <h3 class="sa-q-inspector-title">{{ selectedFeature.title }}</h3>
                </div>
                <button
                  type="button"
                  class="sa-q-inspector-close"
                  aria-label="Close feature details"
                  @click="clearSelectedFeature"
                >
                  <BIconXLg aria-hidden="true" />
                </button>
              </div>
              <dl v-if="selectedFeature.rows.length > 0" class="sa-q-inspector-dl">
                <div
                  v-for="row in selectedFeature.rows"
                  :key="row.key"
                  class="sa-q-inspector-row"
                >
                  <dt>{{ row.label }}</dt>
                  <dd>{{ row.value }}</dd>
                </div>
              </dl>
            </aside>
          </div>
        </section>

        <!-- KPI Strip. Below the map, not above it: five cards of label +
             value + detail wrap to two rows and measured 334px tall, which on
             its own put the map under the fold of a 900px viewport even with
             the summary collapsed. The map is the page's hero; the numbers
             read as its caption. -->
        <section
          v-if="Array.isArray(answer.kpis) && answer.kpis.length > 0"
          class="sa-q-kpis"
          aria-label="Key findings"
        >
          <div
            v-for="(kpi, idx) in answer.kpis"
            :key="`${kpi.label}-${idx}`"
            class="sa-q-kpi-card"
          >
            <span class="sa-q-kpi-label">{{ kpi.label }}</span>
            <strong class="sa-q-kpi-value">{{ kpi.value }}</strong>
            <span v-if="kpi.detail" class="sa-q-kpi-detail">{{ kpi.detail }}</span>
          </div>
        </section>

        <!-- Ranked Data Table -->
        <section
          v-if="answer.table && Array.isArray(answer.table.columns) && answer.table.columns.length > 0"
          class="sa-q-table-section"
          aria-labelledby="sa-q-table-title"
        >
          <div class="sa-q-section-head">
            <h2 id="sa-q-table-title">{{ answer.table.title || 'Data Breakdown' }}</h2>
            <span v-if="Array.isArray(answer.table.rows)" class="sa-q-row-count">
              {{ answer.table.rows.length }} {{ answer.table.rows.length === 1 ? 'row' : 'rows' }}
            </span>
          </div>

          <div class="sa-q-table-scroll">
            <table class="sa-q-table">
              <thead>
                <tr>
                  <th
                    v-for="col in answer.table.columns"
                    :key="col.key"
                    scope="col"
                    :class="col.align === 'right' ? 'is-right' : 'is-left'"
                  >
                    {{ col.label }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, rIdx) in answer.table.rows || []" :key="rIdx">
                  <td
                    v-for="col in answer.table.columns"
                    :key="`${rIdx}-${col.key}`"
                    :class="col.align === 'right' ? 'is-right' : 'is-left'"
                  >
                    {{ formatCell(row?.[col.key]) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Transparency & Reproducibility Footer -->
        <section class="sa-q-repro" aria-labelledby="sa-q-repro-heading">
          <h2 id="sa-q-repro-heading">Methodology &amp; Reproducibility</h2>

          <div v-if="caveatParagraphs.length > 0" class="sa-q-caveats">
            <p v-for="(para, idx) in caveatParagraphs" :key="`caveat-${idx}`">
              <strong v-if="idx === 0">{{ caveatsLabel }}</strong> {{ para }}
            </p>
          </div>

          <div v-if="sourceDatasets.length > 0" class="sa-q-sources">
            <span class="sa-q-sources-label">Source datasets on 314maps</span>
            <div class="sa-q-sources-pills">
              <a
                v-for="ds in sourceDatasets"
                :key="ds.id"
                :href="ds.href"
                class="sa-q-ds-pill"
                @click="onNavClick($event, ds.path)"
              >
                {{ ds.label }}
              </a>
            </div>
          </div>

          <details v-if="answer.sql" class="sa-q-sql-details">
            <summary class="sa-q-sql-summary">
              <span>View reproducible DuckDB SQL</span>
            </summary>
            <div class="sa-q-sql-wrap">
              <div class="sa-q-sql-bar">
                <span class="sa-q-sql-lang">DuckDB SQL &middot; Spatial</span>
                <button
                  type="button"
                  class="sa-q-sql-copy"
                  :class="{ 'is-copied': copiedKey === 'sql' }"
                  @click="copyText(answer.sql, 'sql')"
                >
                  <BIconCheck2 v-if="copiedKey === 'sql'" aria-hidden="true" />
                  <BIconClipboard v-else aria-hidden="true" />
                  <span aria-live="polite">{{ copiedKey === 'sql' ? 'Copied' : 'Copy SQL' }}</span>
                </button>
              </div>
              <pre class="sa-q-sql-pre"><code>{{ answer.sql }}</code></pre>
            </div>
          </details>
        </section>

        <!-- Related Questions -->
        <section v-if="relatedQuestions.length > 0" class="sa-q-related" aria-labelledby="sa-q-related-heading">
          <div class="sa-q-section-head">
            <h2 id="sa-q-related-heading">More in {{ questionMeta?.themeLabel || 'St. Louis' }}</h2>
            <a href="#/questions" class="sa-q-all-link" @click="onNavClick($event, '/questions')">
              All {{ totalCount }} questions &rarr;
            </a>
          </div>
          <div class="sa-q-related-grid">
            <a
              v-for="rel in relatedQuestions"
              :key="rel.id"
              :href="questionHref(rel.id)"
              class="sa-q-related-card"
              @click="onNavClick($event, questionPath(rel.id))"
            >
              <span class="sa-q-related-meta">{{ rel.datasets.length }} datasets</span>
              <strong class="sa-q-related-hook">{{ rel.hook }}</strong>
              <span v-if="teaserFor(rel.id)" class="sa-q-related-teaser">{{ teaserFor(rel.id) }}</span>
              <span class="sa-q-related-cta">
                <span>View answer &amp; map</span>
                <BIconArrowRight aria-hidden="true" />
              </span>
            </a>
          </div>
        </section>
      </article>
    </template>
  </main>
</template>

<script>
import { defineComponent, markRaw } from 'vue';
import BIconArrowLeft from '~icons/bi/arrow-left';
import BIconArrowRight from '~icons/bi/arrow-right';
import BIconCheck2 from '~icons/bi/check2';
import BIconChevronDown from '~icons/bi/chevron-down';
import BIconClipboard from '~icons/bi/clipboard';
import BIconLink45deg from '~icons/bi/link-45deg';
import BIconSearch from '~icons/bi/search';
import BIconXLg from '~icons/bi/x-lg';
import { MAP_CONSTRAINTS } from '../../config/basemaps.config';
import homeConfig from '../../config/home.config';
import {
  FEATURED_AGENT_QUESTIONS,
  QUESTION_THEMES,
  THEME_BY_ID,
  TOTAL_AGENT_QUESTIONS,
  datasetBrowserHref,
  datasetBrowserPath,
  filterAgentQuestions,
  findAgentQuestionById,
  loadAllAgentQuestions,
  questionBrowserHref,
  questionBrowserPath,
  questionShareUrl
} from '../data/saAgentQuestions';
import { getAnswerTeaser } from '../data/saAnswerTeasers';
import { splitAnswerParagraphs } from '../utils/saAnswerText';
import { CAVEATS_LABEL, COPY_PROMPT_COPIED, COPY_PROMPT_HINT, COPY_PROMPT_LABEL } from '../utils/saConstants';
import {
  DEFAULT_QUESTION_BASEMAP_URL,
  buildMapLibreLayerSpecs,
  fetchQuestionAnswer,
  formatFeatureTooltip,
  questionMapBounds
} from '../utils/saQuestionMapStyle';

const COPIED_MS = 2000;

export default defineComponent({
  name: 'SaQuestionAnswer',
  components: {
    BIconArrowLeft,
    BIconArrowRight,
    BIconCheck2,
    BIconChevronDown,
    BIconClipboard,
    BIconLink45deg,
    BIconSearch,
    BIconXLg
  },
  props: {
    id: {
      type: String,
      default: ''
    }
  },
  data() {
    return {
      themes: QUESTION_THEMES,
      totalCount: TOTAL_AGENT_QUESTIONS,
      featuredCount: FEATURED_AGENT_QUESTIONS.length,
      allQuestions: null,
      indexLoading: false,
      indexTheme: 'all',
      indexQuery: '',
      questionMeta: null,
      answer: null,
      loading: false,
      loadError: '',
      notFound: false,
      copiedKey: null,
      legendOpen: false,
      summaryOpen: false,
      caveatsLabel: CAVEATS_LABEL,
      copyPromptLabel: COPY_PROMPT_LABEL,
      copyPromptCopied: COPY_PROMPT_COPIED,
      copyPromptHint: COPY_PROMPT_HINT,
      layerVisibility: {},
      selectedFeature: null,
      mapError: ''
    };
  },
  computed: {
    activeId() {
      const fromProp = typeof this.id === 'string' ? this.id.trim() : '';
      if (fromProp) {
        return fromProp;
      }
      const fromRoute = this.$route?.params?.id;
      return typeof fromRoute === 'string' ? fromRoute.trim() : '';
    },
    llmsUrl() {
      return homeConfig.llmsUrl;
    },
    indexFiltered() {
      const source = this.allQuestions || FEATURED_AGENT_QUESTIONS;
      return filterAgentQuestions(source, {
        theme: this.indexTheme,
        query: this.indexQuery
      });
    },
    mapLayers() {
      return Array.isArray(this.answer?.map?.layers) ? this.answer.map.layers : [];
    },
    summaryParagraphs() {
      return splitAnswerParagraphs(this.answer?.summary);
    },
    // A single-paragraph summary is already short enough to read whole; the
    // toggle would then collapse nothing.
    summaryIsCollapsible() {
      return this.summaryParagraphs.length > 1;
    },
    caveatParagraphs() {
      return splitAnswerParagraphs(this.answer?.caveats);
    },
    activeLegendGroups() {
      const out = [];
      for (const layer of this.mapLayers) {
        if (!this.isLayerVisible(layer.id)) {
          continue;
        }
        if (Array.isArray(layer.legend) && layer.legend.length > 0) {
          out.push({
            id: layer.id,
            name: layer.name || layer.id,
            type: layer.type || 'fill',
            items: layer.legend
          });
        }
      }
      return out;
    },
    sourceDatasets() {
      const dsIds = Array.isArray(this.questionMeta?.datasets) ? this.questionMeta.datasets : [];
      const labels = Array.isArray(this.questionMeta?.datasetLabels) ? this.questionMeta.datasetLabels : [];
      return dsIds.map((dsId, idx) => ({
        id: dsId,
        label: labels[idx] || dsId,
        path: datasetBrowserPath(dsId),
        href: datasetBrowserHref(dsId)
      }));
    },
    indexFilterQuery() {
      return {
        q: this.indexQuery.trim(),
        theme: this.indexTheme === 'all' ? '' : this.indexTheme
      };
    },
    relatedQuestions() {
      if (!this.questionMeta || !Array.isArray(this.allQuestions)) {
        return [];
      }
      return this.allQuestions
        .filter(q => q.theme === this.questionMeta.theme && q.id !== this.questionMeta.id)
        .slice(0, 3);
    }
  },
  watch: {
    activeId(nextId) {
      this.handleRouteChange(nextId);
    },
    // The filter lives in the URL so it survives a reload, a shared link and,
    // with the router's savedPosition restore, a Back out of an answer. replace
    // rather than push: typing six characters must not cost six Back presses.
    indexFilterQuery(next) {
      if (this.activeId || !this.$router) {
        return;
      }
      const current = this.$route?.query || {};
      if (String(current.q || '') === String(next.q || '') && String(current.theme || '') === String(next.theme || '')) {
        return;
      }
      const merged = { ...current };
      for (const key of ['q', 'theme']) {
        if (next[key]) {
          merged[key] = next[key];
        }
        else {
          delete merged[key];
        }
      }
      this.$router.replace({ query: merged }).catch(() => null);
    }
  },
  created() {
    this._abortController = null;
    this._copiedTimer = null;
    this._map = null;
    this._popup = null;
    this._layerSpecs = [];
    this._loadSeq = 0;

    // Warm the root catalog in the background on deep-link loads so SaHeader links stay live.
    const store = this.$store;
    if (store && !store.getters?.root && store.state?.catalogUrl) {
      store.dispatch('load', { url: store.state.catalogUrl }).catch(() => {});
    }

    this.handleRouteChange(this.activeId);
  },
  beforeUnmount() {
    clearTimeout(this._copiedTimer);
    if (this._abortController) {
      this._abortController.abort();
      this._abortController = null;
    }
    this.destroyMap();
  },
  methods: {
    handleRouteChange(nextId) {
      this.destroyMap();
      this.selectedFeature = null;
      this.mapError = '';
      this.summaryOpen = false;
      if (nextId) {
        this.loadQuestion(nextId);
      }
      else {
        this.answer = null;
        this.questionMeta = null;
        this.loadError = '';
        this.notFound = false;
        this.loading = false;
        this.updateDocumentTitle(`${this.totalCount} St. Louis Questions, Mapped | 314maps`);
        this.readIndexFiltersFromRoute();
        this.ensureAllQuestions();
      }
    },
    readIndexFiltersFromRoute() {
      const query = this.$route?.query || {};
      const q = Array.isArray(query.q) ? query.q[0] : query.q;
      const theme = Array.isArray(query.theme) ? query.theme[0] : query.theme;
      this.indexQuery = typeof q === 'string' ? q : '';
      // An unknown theme id would filter everything out with no way back.
      // 'featured' is a real tab but not one of THEME_BY_ID's topic themes.
      const known = typeof theme === 'string' && (theme === 'featured' || Boolean(THEME_BY_ID[theme]));
      this.indexTheme = known ? theme : 'all';
    },
    themeTone(themeId) {
      return THEME_BY_ID[themeId]?.tone || 'clay';
    },
    themeShortLabel(themeId, fallback) {
      return THEME_BY_ID[themeId]?.shortLabel || fallback || themeId;
    },
    questionPath(id) {
      return questionBrowserPath(id);
    },
    questionHref(id) {
      return questionBrowserHref(id);
    },
    teaserFor(id) {
      return getAnswerTeaser(id);
    },
    formatCell(value) {
      if (value === null || value === undefined || value === '') {
        return '\u2014';
      }
      return String(value);
    },
    updateDocumentTitle(title) {
      if (typeof document !== 'undefined' && title) {
        document.title = title;
      }
    },
    onNavClick(event, path) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
        return;
      }
      if (this.$router && path) {
        event.preventDefault();
        this.$router.push(path).catch(() => null);
      }
    },
    resetIndexFilters() {
      this.indexTheme = 'all';
      this.indexQuery = '';
    },
    async ensureAllQuestions() {
      if (this.allQuestions) {
        return this.allQuestions;
      }
      this.indexLoading = true;
      try {
        this.allQuestions = await loadAllAgentQuestions();
        return this.allQuestions;
      }
      catch (err) {
        console.warn('Could not load all St. Louis questions:', err);
        return FEATURED_AGENT_QUESTIONS;
      }
      finally {
        this.indexLoading = false;
      }
    },
    async loadQuestion(id) {
      if (this._abortController) {
        this._abortController.abort();
      }
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      this._abortController = controller;
      const seq = ++this._loadSeq;

      this.loading = true;
      this.loadError = '';
      this.notFound = false;
      this.answer = null;
      this.selectedFeature = null;

      try {
        const [meta, answerData] = await Promise.all([
          findAgentQuestionById(id),
          fetchQuestionAnswer(id, { signal: controller?.signal })
        ]);
        if (seq !== this._loadSeq) {
          return;
        }
        this.questionMeta = meta;
        this.answer = answerData;

        const visibility = {};
        for (const layer of (answerData?.map?.layers || [])) {
          visibility[layer.id] = true;
        }
        this.layerVisibility = visibility;

        const heading = answerData.headline || meta?.hook || id;
        this.updateDocumentTitle(`${heading} | 314maps`);

        // Load related questions lazily in the background
        this.ensureAllQuestions();

        this.loading = false;
        await this.$nextTick();
        if (seq === this._loadSeq && this.answer?.map) {
          this.initMap();
        }
      }
      catch (err) {
        if (err?.name === 'AbortError' || seq !== this._loadSeq) {
          return;
        }
        this.questionMeta = await findAgentQuestionById(id).catch(() => null);
        this.notFound = err?.status === 404 || !this.questionMeta;
        this.loadError = this.notFound
          ? 'The precomputed answer and map for this question could not be found yet. You can still copy the self-contained agent prompt to run it directly against 314maps.'
          : (err?.message || 'Unable to load this answer right now.');
        this.loading = false;
        this.updateDocumentTitle(`${this.questionMeta?.hook || 'Question'} | 314maps`);
      }
    },
    isLayerVisible(layerId) {
      return this.layerVisibility[layerId] !== false;
    },
    layerSwatchColor(layer) {
      if (Array.isArray(layer?.legend) && layer.legend.length > 0 && layer.legend[0]?.color) {
        return layer.legend[0].color;
      }
      const p = layer?.paint || {};
      return p.fillColor || p.lineColor || p.circleColor || p.defaultColor || '#1b5e63';
    },
    toggleLayer(layerId) {
      const next = !this.isLayerVisible(layerId);
      this.layerVisibility = {
        ...this.layerVisibility,
        [layerId]: next
      };
      if (!this._map) {
        return;
      }
      const spec = this._layerSpecs.find(s => s.id === layerId);
      if (!spec) {
        return;
      }
      const vis = next ? 'visible' : 'none';
      for (const mlId of spec.allLayerIds) {
        if (this._map.getLayer(mlId)) {
          this._map.setLayoutProperty(mlId, 'visibility', vis);
        }
      }
    },
    clearSelectedFeature() {
      this.selectedFeature = null;
      if (this._popup) {
        this._popup.remove();
        this._popup = null;
      }
    },
    async initMap() {
      const el = this.$refs.mapEl;
      if (!el || !this.answer?.map) {
        return;
      }
      // Guard headless test environments without WebGL support
      if (typeof window === 'undefined' || !window.WebGLRenderingContext) {
        return;
      }

      const seq = this._loadSeq;
      let maplibregl;
      try {
        const [mlMod] = await Promise.all([
          import('maplibre-gl'),
          import('maplibre-gl/dist/maplibre-gl.css')
        ]);
        maplibregl = mlMod.default || mlMod;
      }
      catch (err) {
        console.warn('Could not load maplibre-gl:', err);
        this.mapError = 'Interactive map library could not be loaded in this browser.';
        return;
      }

      if (seq !== this._loadSeq || !this.$refs.mapEl) {
        return;
      }

      this.destroyMap();

      // The drawn geometry, not the hand-authored bbox -- see questionMapBounds.
      const bounds = questionMapBounds(this.answer.map);
      let map;
      try {
        map = markRaw(new maplibregl.Map({
          container: el,
          style: DEFAULT_QUESTION_BASEMAP_URL,
          center: MAP_CONSTRAINTS.center,
          zoom: MAP_CONSTRAINTS.zoom,
          minZoom: MAP_CONSTRAINTS.minZoom,
          maxZoom: MAP_CONSTRAINTS.maxZoom,
          maxBounds: MAP_CONSTRAINTS.maxBounds,
          cooperativeGestures: true,
          attributionControl: false
        }));
      }
      catch (err) {
        console.warn('MapLibre initialization failed:', err);
        this.mapError = 'WebGL map rendering is unavailable in this browser.';
        return;
      }

      this._map = map;
      this._maplibregl = maplibregl;

      // Same reason as the resize below: the stage can change size after the
      // map exists (the ranked table hydrating above it, a phone rotating).
      if (typeof ResizeObserver !== 'undefined') {
        this._mapResize = new ResizeObserver(() => {
          if (this._map === map) {
            map.resize();
          }
        });
        this._mapResize.observe(el);
      }

      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');

      const applyLayers = () => {
        if (seq !== this._loadSeq || !this._map) {
          return;
        }
        const layers = this.mapLayers;
        const specs = [];
        const interactiveMap = new Map();

        layers.forEach((layer, idx) => {
          const spec = buildMapLibreLayerSpecs(layer, idx);
          specs.push(spec);
          if (!map.getSource(spec.sourceId)) {
            map.addSource(spec.sourceId, spec.source);
          }
          for (const mlLayer of spec.layers) {
            if (!map.getLayer(mlLayer.id)) {
              map.addLayer(mlLayer);
            }
            if (!this.isLayerVisible(spec.id)) {
              map.setLayoutProperty(mlLayer.id, 'visibility', 'none');
            }
          }
          for (const interactiveId of spec.interactiveLayerIds) {
            interactiveMap.set(interactiveId, layer);
          }
        });

        this._layerSpecs = specs;

        // The stage can still be sizing when the style resolves (fonts, the
        // table above it, a phone rotating). A canvas sized against the old box
        // leaves a flat unpainted strip of the stage backdrop showing, which is
        // the grey rectangle some answer maps rendered -- so measure, then fit.
        map.resize();
        map.fitBounds(bounds, {
          padding: 36,
          maxZoom: 14,
          duration: 0
        });

        // Pointer cursor on interactive layers
        const interactiveIds = Array.from(interactiveMap.keys());
        for (const mlId of interactiveIds) {
          map.on('mouseenter', mlId, () => {
            map.getCanvas().style.cursor = 'pointer';
          });
          map.on('mouseleave', mlId, () => {
            map.getCanvas().style.cursor = '';
          });
        }

        // Click inspection: top-most visible interactive layer wins
        map.on('click', event => {
          const activeIds = interactiveIds.filter(mlId => {
            if (!map.getLayer(mlId)) {
              return false;
            }
            return map.getLayoutProperty(mlId, 'visibility') !== 'none';
          });
          if (activeIds.length === 0) {
            return;
          }
          const hits = map.queryRenderedFeatures(event.point, { layers: activeIds });
          if (!hits || hits.length === 0) {
            this.clearSelectedFeature();
            return;
          }
          const topHit = hits[0];
          const sourceLayer = interactiveMap.get(topHit.layer?.id);
          if (!sourceLayer) {
            return;
          }
          const tooltip = formatFeatureTooltip(sourceLayer, topHit.properties);
          this.selectedFeature = {
            title: tooltip.title,
            layerName: tooltip.layerName,
            rows: tooltip.rows
          };

          if (this._popup) {
            this._popup.remove();
          }
          this._popup = markRaw(
            new maplibregl.Popup({
              closeButton: true,
              closeOnClick: true,
              maxWidth: '300px',
              className: 'sa-q-ml-popup'
            })
              .setLngLat(event.lngLat)
              .setHTML(tooltip.html)
              .addTo(map)
          );
        });
      };

      if (map.isStyleLoaded()) {
        applyLayers();
      }
      else {
        map.once('load', applyLayers);
      }
    },
    destroyMap() {
      if (this._popup) {
        try {
          this._popup.remove();
        }
        catch {
          // ignore
        }
        this._popup = null;
      }
      if (this._mapResize) {
        try {
          this._mapResize.disconnect();
        }
        catch {
          // ignore
        }
        this._mapResize = null;
      }
      if (this._map) {
        try {
          this._map.remove();
        }
        catch {
          // ignore
        }
        this._map = null;
      }
      this._layerSpecs = [];
    },
    copyShareLink() {
      const url = questionShareUrl(this.activeId, homeConfig.siteUrl);
      this.copyText(url, 'share');
    },
    async copyText(text, key) {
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

      this.copiedKey = key;
      clearTimeout(this._copiedTimer);
      this._copiedTimer = setTimeout(() => {
        if (this.copiedKey === key) {
          this.copiedKey = null;
        }
      }, COPIED_MS);
    }
  }
});
</script>

<style lang="scss">
@import 'bootstrap/scss/mixins';
@import '../theme/variables.scss';

.sa-q-page {
  // #stac-browser is `display: flex; flex-direction: column`. A flex item
  // with auto left/right margins has its cross-axis `align-items: stretch`
  // overridden by the auto margins (they absorb the alignment space
  // instead) -- so without an explicit width, this reverted to
  // shrink-to-fit sizing, which pulled in the full unwrapped width of the
  // theme-tab strip several levels down (1325px of flex-shrink:0 buttons)
  // as this element's own preferred width, independent of min-width. That
  // was the actual 1176px/390px mobile overflow: not a failure to contain
  // the tab strip's OWN overflow-x:auto scrollbar (that part always worked),
  // but this ancestor refusing to narrow to the viewport in the first place.
  width: 100%;
  max-width: $sa-page-width;
  margin: 0 auto;
  padding: 1.15rem 0 3.25rem;
  min-width: 0;
}

.sa-q-topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 1rem;
  margin-bottom: 1.35rem;
  padding-bottom: 0.85rem;
  border-bottom: 1px solid $sa-line;
}

// "Copy AI prompt" is meaningless without saying where the prompt goes.
// Its own row under the action buttons, so it never squeezes them.
.sa-q-prompt-hint {
  flex: 1 1 100%;
  margin: 0;
  color: $sa-muted;
  font-size: 0.8rem;
  line-height: 1.45;
}

.sa-q-topbar-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.55rem;
  min-width: 0;
}

#stac-browser .sa-q-back-link,
.sa-q-back-link {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  color: $sa-ink;
  font-size: 0.85rem;
  font-weight: 600;
  text-decoration: none;
  padding: 0.32rem 0.62rem;
  border-radius: $sa-radius-sm;
  border: 1px solid $sa-line;
  background-color: $sa-paper;
  transition: background-color $sa-dur-quick $sa-ease-ui, border-color $sa-dur-quick $sa-ease-ui;

  &:hover {
    background-color: $sa-sand;
    border-color: $sa-line-strong;
    color: $sa-ink;
    text-decoration: none;
  }
}

.sa-q-topbar-sep {
  color: $sa-muted;
  font-size: 0.82rem;
}

#stac-browser .sa-q-crumb-link,
.sa-q-crumb-link {
  color: $sa-teal;
  font-size: 0.84rem;
  font-weight: 600;
  text-decoration: none;

  &:hover {
    color: $sa-teal-dark;
    text-decoration: underline;
  }
}

.sa-q-topbar-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.sa-q-badge {
  display: inline-flex;
  align-items: center;
  padding: 0.16rem 0.52rem;
  border-radius: $sa-radius-sm;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.01em;
}

.sa-q-badge-clay {
  background-color: $sa-clay-tint;
  color: $sa-clay-dark;
}

.sa-q-badge-teal {
  background-color: $sa-teal-tint;
  color: $sa-teal-dark;
}

.sa-q-btn-primary,
.sa-q-btn-secondary,
.sa-q-btn-ghost {
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
  min-height: 2.1rem;
  padding: 0.36rem 0.8rem;
  border-radius: $sa-radius;
  font-size: 0.81rem;
  font-weight: 600;
  cursor: pointer;
  text-decoration: none;
  transition:
    background-color $sa-dur-quick $sa-ease-ui,
    border-color $sa-dur-quick $sa-ease-ui,
    color $sa-dur-quick $sa-ease-ui;

  &:focus-visible {
    outline: 2px solid $sa-clay;
    outline-offset: 2px;
  }
}

.sa-q-btn-primary {
  border: 1px solid $sa-clay;
  background-color: $sa-clay;
  color: $sa-paper;

  &:hover {
    background-color: $sa-clay-dark;
    border-color: $sa-clay-dark;
    color: $sa-paper;
    text-decoration: none;
  }

  &.is-copied {
    background-color: $sa-teal;
    border-color: $sa-teal;
  }
}

.sa-q-btn-secondary {
  border: 1px solid $sa-line;
  background-color: $sa-paper;
  color: $sa-ink;

  &:hover {
    background-color: $sa-clay-tint;
    border-color: rgba($sa-clay, 0.45);
    color: $sa-clay-dark;
    text-decoration: none;
  }

  &.is-copied {
    background-color: $sa-teal-tint;
    border-color: rgba($sa-teal, 0.45);
    color: $sa-teal-dark;
  }
}

.sa-q-btn-ghost {
  min-height: 1.9rem;
  padding: 0.25rem 0.58rem;
  border: 1px solid $sa-line;
  background-color: $sa-canvas;
  color: $sa-ink-soft;
  font-size: 0.76rem;

  &:hover {
    background-color: $sa-clay-tint;
    border-color: rgba($sa-clay, 0.4);
    color: $sa-clay-dark;
  }

  &.is-copied {
    background-color: $sa-teal-tint;
    border-color: rgba($sa-teal, 0.45);
    color: $sa-teal-dark;
  }
}

// Editorial Header
.sa-q-header,
.sa-q-index-head {
  margin-bottom: 1.4rem;
}

.sa-q-eyebrow {
  margin: 0 0 0.35rem;
  color: $sa-clay-dark;
  font-family: $sa-font-mono;
  font-size: 0.74rem;
  font-weight: 500;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.sa-q-resident-q {
  margin: 0 0 0.55rem;
  color: $sa-teal-dark;
  font-size: 0.96rem;
  font-weight: 600;
  line-height: 1.45;
  max-width: 76ch;
}

#stac-browser .sa-q-headline,
.sa-q-headline,
#stac-browser .sa-q-index-head h1,
.sa-q-index-head h1 {
  margin: 0 0 0.65rem;
  color: $sa-ink;
  font-family: $sa-font-display;
  font-size: clamp(1.75rem, 3.2vw, 2.55rem);
  font-weight: 600;
  line-height: 1.14;
  letter-spacing: -0.025em;
  max-width: 28ch;
}

.sa-q-summary {
  margin: 0 0 0.55rem;
  color: $sa-ink-soft;
  font-size: 1.02rem;
  line-height: 1.58;
  max-width: 74ch;
}

.sa-q-summary-block {
  margin-bottom: 0.65rem;
}

.sa-q-summary-body {
  .sa-q-summary + .sa-q-summary {
    margin-top: 0.85rem;
  }

  // Collapsed: the lead paragraph only, and clamped, because one generated
  // lead sentence can itself run 900 characters -- without the clamp the
  // "collapsed" state still filled the viewport on those questions.
  &.is-collapsed {
    .sa-q-summary {
      display: none;
    }

    .sa-q-summary:first-child {
      display: -webkit-box;
      overflow: hidden;
      margin-bottom: 0;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 4;
      line-clamp: 4;
    }
  }
}

#stac-browser .sa-q-summary-toggle,
.sa-q-summary-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  margin-top: 0.5rem;
  padding: 0.2rem 0;
  border: 0;
  background: none;
  color: $sa-teal-dark;
  font-family: inherit;
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
}

.sa-q-summary-caret {
  transition: transform $sa-dur-quick $sa-ease-ui;
}

.sa-q-summary-toggle[aria-expanded='true'] .sa-q-summary-caret {
  transform: rotate(180deg);
}

.sa-q-caveats p {
  margin: 0 0 0.6rem;

  &:last-child {
    margin-bottom: 0;
  }
}

.sa-q-dateline {
  margin: 0;
  color: $sa-muted;
  font-family: $sa-font-mono;
  font-size: 0.74rem;
}

// KPI Strip
.sa-q-kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 0.85rem;
  margin-bottom: 1.5rem;
}

.sa-q-kpi-card {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.95rem 1.05rem;
  border-radius: $sa-radius-lg;
  background-color: $sa-paper;
  border: 1px solid $sa-line;
  box-shadow: $sa-shadow-card;
}

.sa-q-kpi-label {
  color: $sa-muted;
  font-size: 0.76rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.sa-q-kpi-value {
  color: $sa-ink;
  font-family: $sa-font-display;
  font-size: clamp(1.45rem, 2.4vw, 1.95rem);
  font-weight: 700;
  line-height: 1.12;
  font-variant-numeric: tabular-nums lining-nums;
}

.sa-q-kpi-detail {
  color: $sa-ink-soft;
  font-size: 0.8rem;
  line-height: 1.38;
}

// Hero Map
.sa-q-map-section {
  margin-bottom: 1.75rem;
  border-radius: $sa-radius-lg;
  background-color: $sa-paper;
  border: 1px solid $sa-line;
  box-shadow: $sa-shadow-card;
  overflow: hidden;
}

.sa-q-map-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 1.2rem;
  padding: 0.9rem 1.15rem;
  border-bottom: 1px solid $sa-line;
  background-color: $sa-paper;
}

.sa-q-map-titles {
  min-width: 0;

  h2 {
    margin: 0;
    color: $sa-ink;
    font-family: $sa-font-display;
    font-size: 1.18rem;
    font-weight: 600;
    line-height: 1.25;
  }
}

.sa-q-map-sub {
  margin: 0.15rem 0 0;
  color: $sa-muted;
  font-size: 0.82rem;
}

.sa-q-layer-toggles {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.42rem;
}

.sa-q-layer-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
  padding: 0.28rem 0.62rem;
  border-radius: $sa-radius-pill;
  border: 1px solid $sa-line-strong;
  background-color: $sa-canvas;
  color: $sa-ink;
  font-size: 0.77rem;
  font-weight: 600;
  cursor: pointer;
  transition: opacity $sa-dur-quick $sa-ease-ui, background-color $sa-dur-quick $sa-ease-ui;

  &:hover {
    background-color: $sa-sand;
  }

  &.is-off {
    opacity: 0.48;
    background-color: $sa-paper;
    border-color: $sa-line;
    text-decoration: line-through;
  }
}

.sa-q-layer-dot {
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 50%;
  flex-shrink: 0;
  border: 1px solid rgba($sa-ink, 0.22);
}

.sa-q-map-stage {
  position: relative;
  width: 100%;
  height: 520px;
  background-color: $sa-sand;

  @include media-breakpoint-down(md) {
    height: 380px;
  }
}

.sa-q-map-canvas {
  width: 100%;
  height: 100%;
}

.sa-q-map-notice {
  position: absolute;
  inset: 1rem auto auto 1rem;
  z-index: 4;
  padding: 0.5rem 0.85rem;
  border-radius: $sa-radius;
  background-color: rgba($sa-paper, 0.94);
  border: 1px solid $sa-line;
  color: $sa-ink-soft;
  font-size: 0.82rem;
}

.sa-q-legend {
  position: absolute;
  left: 0.85rem;
  bottom: 0.85rem;
  z-index: 3;
  max-width: 260px;
  max-height: 220px;
  overflow-y: auto;
  padding: 0.65rem 0.8rem;
  border-radius: $sa-radius;
  background-color: $sa-paper;
  border: 1px solid $sa-line;
  box-shadow: $sa-shadow-card;
}

// Desktop always shows the legend; the chip only exists on small screens,
// where a 220px panel over a 380px stage hid the answer it is explaining.
.sa-q-legend-toggle {
  display: none;
}

@include media-breakpoint-down(md) {
  .sa-q-legend-toggle {
    display: inline-flex;
    align-items: center;
    position: absolute;
    left: 0.6rem;
    bottom: 0.6rem;
    z-index: 4;
    min-height: 44px;
    padding: 0 0.9rem;
    border: 1px solid $sa-line;
    border-radius: $sa-radius;
    background-color: $sa-paper;
    color: $sa-ink-soft;
    font-size: 0.82rem;
    font-weight: 600;
    box-shadow: $sa-shadow-card;
    cursor: pointer;
  }

  .sa-q-legend {
    left: 0.6rem;
    right: 0.6rem;
    bottom: 3.6rem;
    max-width: none;
    max-height: 45%;

    &:not(.is-open) {
      display: none;
    }
  }
}

.sa-q-legend-group + .sa-q-legend-group {
  margin-top: 0.55rem;
  padding-top: 0.5rem;
  border-top: 1px solid rgba($sa-ink, 0.08);
}

.sa-q-legend-title {
  margin: 0 0 0.3rem;
  color: $sa-ink;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.sa-q-legend-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.26rem;
}

.sa-q-legend-item {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  color: $sa-ink-soft;
  font-size: 0.76rem;
  line-height: 1.3;
}

.sa-q-legend-swatch {
  width: 0.78rem;
  height: 0.78rem;
  flex-shrink: 0;
  border-radius: 2px;
  border: 1px solid rgba($sa-ink, 0.22);

  &.is-circle {
    border-radius: 50%;
  }

  &.is-line {
    height: 0.24rem;
    border-radius: 999px;
    border: 0;
  }
}

.sa-q-inspector {
  position: absolute;
  top: 0.85rem;
  left: 0.85rem;
  z-index: 4;
  width: min(300px, calc(100% - 4rem));
  max-height: 260px;
  overflow-y: auto;
  padding: 0.7rem 0.85rem;
  border-radius: $sa-radius;
  background-color: $sa-paper;
  border: 1px solid $sa-line-strong;
  box-shadow: $sa-shadow-menu;
}

.sa-q-inspector-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.45rem;
}

.sa-q-inspector-layer {
  margin: 0 0 0.12rem;
  color: $sa-clay-dark;
  font-family: $sa-font-mono;
  font-size: 0.68rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

#stac-browser .sa-q-inspector-title,
.sa-q-inspector-title {
  margin: 0;
  color: $sa-ink;
  font-size: 0.92rem;
  font-weight: 700;
  line-height: 1.25;
}

.sa-q-inspector-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.65rem;
  height: 1.65rem;
  flex-shrink: 0;
  border: 1px solid $sa-line;
  border-radius: $sa-radius-xs;
  background-color: $sa-canvas;
  color: $sa-ink-soft;
  cursor: pointer;

  &:hover {
    background-color: $sa-sand;
    color: $sa-ink;
  }
}

.sa-q-inspector-dl {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.sa-q-inspector-row {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  padding-top: 0.22rem;
  border-top: 1px solid rgba($sa-ink, 0.06);
  font-size: 0.78rem;

  dt {
    color: $sa-muted;
    font-weight: 500;
  }

  dd {
    margin: 0;
    color: $sa-ink;
    font-weight: 600;
    text-align: right;
    font-variant-numeric: tabular-nums lining-nums;
  }
}

// MapLibre Popup Styling
.sa-q-ml-popup .maplibregl-popup-content {
  padding: 0.65rem 0.8rem;
  border-radius: $sa-radius;
  border: 1px solid $sa-line;
  background-color: $sa-paper;
  color: $sa-ink;
  font-family: $sa-font-sans;
  box-shadow: $sa-shadow-menu;
}

.sa-q-popup-layer {
  margin-bottom: 0.12rem;
  color: $sa-clay-dark;
  font-family: $sa-font-mono;
  font-size: 0.67rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.sa-q-popup-title {
  margin-bottom: 0.35rem;
  color: $sa-ink;
  font-size: 0.88rem;
  font-weight: 700;
  line-height: 1.25;
}

.sa-q-popup-list {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.sa-q-popup-row {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  padding-top: 0.18rem;
  border-top: 1px solid rgba($sa-ink, 0.06);
  font-size: 0.76rem;

  dt {
    color: $sa-muted;
    font-weight: 500;
  }

  dd {
    margin: 0;
    color: $sa-ink;
    font-weight: 600;
    text-align: right;
    font-variant-numeric: tabular-nums lining-nums;
  }
}

// Ranked Data Table (booktabs editorial style)
.sa-q-table-section {
  margin-bottom: 1.75rem;
  padding: 1.15rem 1.25rem;
  border-radius: $sa-radius-lg;
  background-color: $sa-paper;
  border: 1px solid $sa-line;
  box-shadow: $sa-shadow-card;
}

.sa-q-section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  margin-bottom: 0.85rem;

  h2 {
    margin: 0;
    color: $sa-ink;
    font-family: $sa-font-display;
    font-size: 1.28rem;
    font-weight: 600;
  }
}

.sa-q-row-count {
  color: $sa-muted;
  font-family: $sa-font-mono;
  font-size: 0.75rem;
}

.sa-q-table-scroll {
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.sa-q-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.86rem;

  thead tr {
    border-top: 2px solid $sa-ink;
    border-bottom: 1px solid $sa-ink;
  }

  th {
    padding: 0.55rem 0.75rem;
    color: $sa-ink;
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.03em;
    text-transform: uppercase;
    white-space: nowrap;
  }

  tbody tr {
    border-bottom: 1px solid rgba($sa-ink, 0.08);

    &:last-child {
      border-bottom: 2px solid $sa-ink;
    }

    &:hover {
      background-color: rgba($sa-canvas, 0.75);
    }
  }

  td {
    padding: 0.58rem 0.75rem;
    color: $sa-ink-soft;
    vertical-align: top;
  }

  .is-left {
    text-align: left;
  }

  .is-right {
    text-align: right;
    font-family: $sa-font-mono;
    font-size: 0.82rem;
    font-variant-numeric: tabular-nums lining-nums;
    white-space: nowrap;
  }
}

// Reproducibility Footer
.sa-q-repro {
  margin-bottom: 1.85rem;
  padding: 1.15rem 1.25rem;
  border-radius: $sa-radius-lg;
  background-color: rgba($sa-paper, 0.78);
  border: 1px solid $sa-line;

  h2 {
    margin: 0 0 0.65rem;
    color: $sa-ink;
    font-family: $sa-font-display;
    font-size: 1.15rem;
    font-weight: 600;
  }
}

.sa-q-caveats {
  margin: 0 0 0.95rem;
  color: $sa-ink-soft;
  font-size: 0.86rem;
  line-height: 1.55;
}

.sa-q-sources {
  margin-bottom: 0.95rem;
}

.sa-q-sources-label {
  display: block;
  margin-bottom: 0.42rem;
  color: $sa-muted;
  font-family: $sa-font-mono;
  font-size: 0.72rem;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.sa-q-sources-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

#stac-browser .sa-q-ds-pill,
.sa-q-ds-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.24rem 0.62rem;
  border-radius: $sa-radius-sm;
  background-color: $sa-canvas;
  border: 1px solid rgba($sa-ink, 0.12);
  color: $sa-teal-dark;
  font-size: 0.79rem;
  font-weight: 600;
  text-decoration: none;

  &:hover {
    background-color: $sa-teal-tint;
    border-color: rgba($sa-teal, 0.42);
    color: $sa-teal-dark;
    text-decoration: none;
  }
}

.sa-q-sql-details {
  border-top: 1px solid rgba($sa-ink, 0.08);
  padding-top: 0.75rem;
}

.sa-q-sql-summary {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  color: $sa-teal;
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    color: $sa-teal-dark;
    text-decoration: underline;
  }
}

.sa-q-sql-wrap {
  margin-top: 0.65rem;
  border-radius: $sa-radius;
  overflow: hidden;
  background-color: $sa-code-bg;
  border: 1px solid rgba($sa-ink, 0.2);
}

.sa-q-sql-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.45rem 0.8rem;
  background-color: $sa-code-bar;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.sa-q-sql-lang {
  color: $sa-code-muted;
  font-family: $sa-font-mono;
  font-size: 0.72rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.sa-q-sql-copy {
  display: inline-flex;
  align-items: center;
  gap: 0.32rem;
  padding: 0.22rem 0.62rem;
  border-radius: $sa-radius-xs;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background-color: rgba(255, 255, 255, 0.07);
  color: $sa-code-fg;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    background-color: rgba(255, 255, 255, 0.16);
  }

  &.is-copied {
    background-color: $sa-teal;
    border-color: $sa-teal;
  }
}

.sa-q-sql-pre {
  margin: 0;
  padding: 0.9rem 1rem;
  // overflow-x:auto stays as a belt-and-suspenders scroll-contain for any
  // single token that genuinely cannot break; pre-wrap + break-word means
  // normal SQL (spaces, operators) wraps instead of forcing a horizontal
  // finger-scroll to read it on a phone.
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-word;
  color: $sa-code-fg;
  font-family: $sa-font-mono;
  font-size: 0.79rem;
  line-height: 1.55;

  code {
    color: inherit;
    background: transparent;
  }
}

// Related Questions
.sa-q-related {
  margin-top: 1.5rem;
}

#stac-browser .sa-q-all-link,
.sa-q-all-link {
  color: $sa-teal;
  font-size: 0.84rem;
  font-weight: 600;
  text-decoration: none;

  &:hover {
    color: $sa-teal-dark;
    text-decoration: underline;
  }
}

.sa-q-related-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.85rem;

  @include media-breakpoint-down(lg) {
    grid-template-columns: minmax(0, 1fr);
  }
}

#stac-browser .sa-q-related-card,
.sa-q-related-card {
  display: flex;
  flex-direction: column;
  gap: 0.38rem;
  padding: 0.95rem 1.05rem;
  border-radius: $sa-radius;
  background-color: $sa-paper;
  border: 1px solid $sa-line;
  color: $sa-ink;
  text-decoration: none;
  transition: border-color $sa-dur-quick $sa-ease-ui, box-shadow $sa-dur-quick $sa-ease-ui;

  &:hover {
    border-color: rgba($sa-clay, 0.45);
    box-shadow: $sa-shadow-card;
    text-decoration: none;
  }
}

.sa-q-related-meta {
  color: $sa-muted;
  font-family: $sa-font-mono;
  font-size: 0.71rem;
}

.sa-q-related-hook {
  color: $sa-ink;
  font-size: 0.93rem;
  font-weight: 700;
  line-height: 1.3;
}

.sa-q-related-teaser {
  color: $sa-teal-dark;
  font-size: 0.8rem;
  line-height: 1.4;
}

.sa-q-related-cta {
  margin-top: auto;
  padding-top: 0.35rem;
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  color: $sa-clay-dark;
  font-size: 0.79rem;
  font-weight: 600;
}

// States (loading / error)
.sa-q-state-card {
  padding: 2rem 1.4rem;
  border-radius: $sa-radius-lg;
  background-color: $sa-paper;
  border: 1px solid $sa-line;
  text-align: center;
}

.sa-q-loading-title {
  margin: 0 0 0.4rem;
  color: $sa-ink;
  font-weight: 600;
}

.sa-q-loading-sub {
  margin: 0;
  color: $sa-muted;
  font-size: 0.88rem;
  max-width: 60ch;
  margin-inline: auto;
}

.sa-q-error-title {
  margin: 0 0 0.45rem;
  color: $sa-ink;
  font-family: $sa-font-display;
  font-size: 1.55rem;
}

.sa-q-error-question {
  margin: 0 auto 0.55rem;
  max-width: 64ch;
  color: $sa-ink-soft;
  font-size: 0.94rem;
}

.sa-q-error-msg {
  margin: 0 auto 1.15rem;
  max-width: 58ch;
  color: $sa-muted;
  font-size: 0.86rem;
}

.sa-q-error-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.55rem;
}

// /questions Index Explorer
.sa-q-index-controls {
  margin-bottom: 0.85rem;
  padding: 0.85rem 1rem 0;
  border-radius: $sa-radius-lg;
  background-color: $sa-paper;
  border: 1px solid $sa-line;
}

.sa-q-search-box {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0 0 0.65rem;
  padding: 0.44rem 0.75rem;
  border: 1px solid $sa-line;
  border-radius: $sa-radius;
  background-color: $sa-canvas;

  &:focus-within {
    border-color: $sa-clay;
    box-shadow: $sa-focus-ring;
    background-color: $sa-paper;
  }
}

.sa-q-search-icon {
  color: $sa-muted;
  flex-shrink: 0;
}

.sa-q-search-input {
  flex: 1 1 auto;
  min-width: 0;
  border: 0;
  background: transparent;
  color: $sa-ink;
  font-size: 0.88rem;
  outline: none;

  &::placeholder {
    color: $sa-muted;
  }
}

.sa-q-search-clear {
  padding: 0.16rem 0.48rem;
  border: 0;
  border-radius: $sa-radius-xs;
  background-color: $sa-sand;
  color: $sa-ink-soft;
  font-size: 0.74rem;
  font-weight: 600;
  cursor: pointer;
}

.sa-q-theme-tabs {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 0.2rem;
  overflow-x: auto;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

.sa-q-theme-tab {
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

  &::after {
    content: "";
    position: absolute;
    right: 0.45rem;
    bottom: 0;
    left: 0.45rem;
    height: 2px;
    border-radius: 2px 2px 0 0;
    background-color: transparent;
  }

  &[aria-selected="true"] {
    color: $sa-ink;
    font-weight: 600;

    &::after {
      background-color: $sa-clay;
    }

    .sa-q-theme-count {
      color: $sa-clay-dark;
    }
  }
}

.sa-q-theme-count {
  color: $sa-muted;
  font-family: $sa-font-mono;
  font-size: 0.72rem;
}

.sa-q-index-status {
  margin: 0 0 0.85rem;
  color: $sa-muted;
  font-family: $sa-font-mono;
  font-size: 0.76rem;
}

.sa-q-index-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.9rem;

  @include media-breakpoint-down(md) {
    grid-template-columns: minmax(0, 1fr);
  }
}

.sa-q-index-card {
  display: flex;
  flex-direction: column;
  padding: 1rem 1.1rem;
  border-radius: $sa-radius;
  background-color: $sa-paper;
  border: 1px solid $sa-line;
  box-shadow: 0 1px 2px rgba($sa-ink, 0.03);
}

.sa-q-card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.45rem;
}

.sa-q-layer-count {
  color: $sa-muted;
  font-family: $sa-font-mono;
  font-size: 0.71rem;
}

#stac-browser .sa-q-index-card-title,
.sa-q-index-card-title {
  margin: 0 0 0.4rem;
  font-family: $sa-font-sans;
  font-size: 0.98rem;
  font-weight: 700;
  line-height: 1.3;

  a {
    color: $sa-ink;
    text-decoration: none;

    &:hover {
      color: $sa-clay-dark;
      text-decoration: underline;
    }
  }
}

.sa-q-teaser-strip {
  margin: 0 0 0.45rem;
  padding: 0.42rem 0.6rem;
  border-left: 3px solid $sa-teal;
  border-radius: 0 $sa-radius-xs $sa-radius-xs 0;
  background-color: $sa-teal-tint;
  color: $sa-teal-dark;
  font-size: 0.82rem;
  font-weight: 600;
  line-height: 1.4;
}

.sa-q-index-card-q {
  margin: 0 0 0.85rem;
  color: $sa-ink-soft;
  font-size: 0.85rem;
  line-height: 1.48;
}

.sa-q-index-card-foot {
  margin-top: auto;
  padding-top: 0.65rem;
  border-top: 1px solid rgba($sa-ink, 0.06);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

#stac-browser .sa-q-card-primary-link,
.sa-q-card-primary-link {
  display: inline-flex;
  align-items: center;
  gap: 0.34rem;
  padding: 0.32rem 0.72rem;
  border-radius: $sa-radius-sm;
  background-color: $sa-clay;
  color: $sa-paper;
  font-size: 0.78rem;
  font-weight: 600;
  text-decoration: none;

  &:hover {
    background-color: $sa-clay-dark;
    color: $sa-paper;
    text-decoration: none;
  }
}
</style>
