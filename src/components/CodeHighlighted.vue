<template>
  <div class="code">
    <div class="actions">
      <b-button
        :title="$t('assets.download.generic')"
        size="sm" variant="primary"
        @click.prevent.stop="download"
      >
        <b-icon-download />
      </b-button>
      <CopyButton
        :copyText="code" size="sm"
        :button-props="{id: 'exampleCodeCopyExampleCode'}"
      />
    </div>
    <div class="code-scroll">
      <div class="code-inner" v-if="highlightedCode" v-html="highlightedCode" />
      <pre class="code-inner" v-else><code>{{ code }}</code></pre>
    </div>
  </div>
</template>

<script>
import { createHighlighterCore } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import { defineComponent } from 'vue';
import { mapState } from 'vuex';
import CopyButton from './CopyButton.vue';

const LANG_LOADERS = {
  bash: () => import('shiki/dist/langs/bash.mjs'),
  sh: () => import('shiki/dist/langs/bash.mjs'),
  shell: () => import('shiki/dist/langs/bash.mjs'),
  curl: () => import('shiki/dist/langs/bash.mjs'),
  csharp: () => import('shiki/dist/langs/csharp.mjs'),
  cs: () => import('shiki/dist/langs/csharp.mjs'),
  go: () => import('shiki/dist/langs/go.mjs'),
  html: () => import('shiki/dist/langs/html.mjs'),
  java: () => import('shiki/dist/langs/java.mjs'),
  javascript: () => import('shiki/dist/langs/javascript.mjs'),
  js: () => import('shiki/dist/langs/javascript.mjs'),
  json: () => import('shiki/dist/langs/json.mjs'),
  markdown: () => import('shiki/dist/langs/markdown.mjs'),
  md: () => import('shiki/dist/langs/markdown.mjs'),
  python: () => import('shiki/dist/langs/python.mjs'),
  py: () => import('shiki/dist/langs/python.mjs'),
  r: () => import('shiki/dist/langs/r.mjs'),
  rust: () => import('shiki/dist/langs/rust.mjs'),
  rs: () => import('shiki/dist/langs/rust.mjs'),
  sql: () => import('shiki/dist/langs/sql.mjs'),
  yaml: () => import('shiki/dist/langs/yaml.mjs'),
  yml: () => import('shiki/dist/langs/yaml.mjs')
};

const LANG_CANONICAL = {
  sh: 'bash',
  shell: 'bash',
  curl: 'bash',
  cs: 'csharp',
  js: 'javascript',
  md: 'markdown',
  py: 'python',
  rs: 'rust',
  yml: 'yaml'
};

const THEME_LOADERS = {
  'github-light': () => import('shiki/dist/themes/github-light.mjs'),
  'github-dark': () => import('shiki/dist/themes/github-dark.mjs')
};

let highlighterPromise = null;
const loadedLangs = new Set();
const loadedThemes = new Set();

function getHighlighter() {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighterCore({
      themes: [],
      langs: [],
      engine: createJavaScriptRegexEngine()
    }).catch(err => {
      highlighterPromise = null;
      throw err;
    });
  }
  return highlighterPromise;
}

export default defineComponent({
  name: 'CodeHighlighted',
  components: {
    CopyButton
  },
  props: {
    code: {
      type: String,
      required: true
    },
    language: {
      type: String,
      required: true
    },
    file: {
      type: String,
      default: null
    }
  },
  data() {
    return {
      highlightedCode: ''
    };
  },
  computed: {
    ...mapState(['colorMode']),
  },
  watch: {
    code: {
      immediate: true,
      handler() {
        this.renderCode();
      }
    },
    language() {
      this.renderCode();
    },
    colorMode() {
      this.renderCode();
    }
  },
  methods: {
    async renderCode() {
      const rawLang = String(this.language || '').trim().toLowerCase();
      const langLoader = LANG_LOADERS[rawLang];
      const themeName = this.colorMode === 'dark' ? 'github-dark' : 'github-light';
      const themeLoader = THEME_LOADERS[themeName];
      if (!langLoader || !themeLoader) {
        this.highlightedCode = '';
        return;
      }
      const canonical = LANG_CANONICAL[rawLang] || rawLang;
      try {
        const hl = await getHighlighter();
        if (!loadedThemes.has(themeName)) {
          const themeMod = await themeLoader();
          await hl.loadTheme(themeMod.default || themeMod);
          loadedThemes.add(themeName);
        }
        if (!loadedLangs.has(canonical)) {
          const langMod = await langLoader();
          await hl.loadLanguage(langMod.default || langMod);
          loadedLangs.add(canonical);
        }
        this.highlightedCode = hl.codeToHtml(this.code, {
          lang: canonical,
          theme: themeName
        });
      }
      catch {
        this.highlightedCode = '';
      }
    },
    download() {
      const blob = new Blob([this.code], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = this.file || `code.${this.language}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  }
});
</script>

<style lang="scss" scoped>
@import '../theme/variables.scss';

.code {
  position: relative;
  border: var(--bs-border-width) var(--bs-border-style) var(--bs-border-color);
  border-radius: var(--bs-border-radius);
  background: var(--bs-light);

  :deep(pre) {
    margin: 0;
    padding: 0 !important;
    background: transparent !important;
    overflow: visible !important;
  }
  :deep(code) {
    padding: 0;
    font-size: $font-size-sm;
  }

  .code-scroll {
    padding: var(--sb-code-padding);
    overflow: auto;

    // Make sure we can scroll the full code into view, even if the action buttons may block it
    > * {
      display: inline-block;
      min-width: 100%;
      padding-right: 3rem;
      box-sizing: border-box;
    }
  }

  .actions {
    position: absolute;
    top: var(--sb-code-padding);
    right: var(--sb-code-padding);
    display: flex;
    gap: calc(var(--sb-code-padding) / 2);
    flex-direction: column;
  }
}
</style>
