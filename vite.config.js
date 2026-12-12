import { defineConfig, loadEnv, searchForWorkspaceRoot } from "vite";
import vue from "@vitejs/plugin-vue";
import { fileURLToPath, pathToFileURL, URL } from "node:url";
import { accessSync, readFileSync } from "fs";
import { resolve } from "node:path";
import { nodePolyfills } from "vite-plugin-node-polyfills";

import Icons from "unplugin-icons/vite";
import IconsResolver from "unplugin-icons/resolver";
import Components from "unplugin-vue-components/vite";
import { FileSystemIconLoader } from "unplugin-icons/loaders";
import { BootstrapVueNextResolver } from "bootstrap-vue-next/resolvers";

import { ViteEjsPlugin } from "vite-plugin-ejs";
import { visualizer } from "rollup-plugin-visualizer";

import yargs from "yargs";

// Read JSON files using fs instead of require
const configSchema = JSON.parse(
  readFileSync(new URL("./config/config.schema.json", import.meta.url), "utf-8")
);
const package_ = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf-8")
);

const isSchemaType = (schema, type) =>
  Array.isArray(schema.type) ? schema.type.includes(type) : (schema.type === type);

const optionsForType = (type) =>
  Object.entries(configSchema.properties)
    .filter(([, schema]) => isSchemaType(schema, type))
    .map(([key]) => key);

const defaultConfigPath = fileURLToPath(new URL("./config/config.js", import.meta.url));

function normalizeBasePath(raw = "/") {
  const s = String(raw || "/").trim();
  const withLead = s.startsWith("/") ? s : `/${s}`;
  return withLead.endsWith("/") ? withLead : `${withLead}/`;
}

// Parse an array-typed option from a single environment variable value.
const parseArrayEnv = (value) => {
  const raw = Array.isArray(value) ? value.join(" ") : String(value);
  const trimmed = raw.trim();
  if (trimmed.startsWith("[")) {
    return JSON.parse(trimmed);
  }
  return trimmed
    .split(",")
    .map((v) => v.trim())
    .filter((v) => v.length > 0);
};

const parseEnvConfig = (rawEnv) => {
  const envArgs = Object.entries(rawEnv)
    .filter(([key]) => key.startsWith("SB_") && key !== "SB_CONFIG")
    .flatMap(([key, value]) => [`--${key.slice(3)}`, value]);

  const env = yargs(envArgs)
    .parserConfiguration({ "camel-case-expansion": false })
    .boolean(optionsForType("boolean"))
    .number(optionsForType("number").concat(optionsForType("integer")))
    .option(
      Object.fromEntries([
        ...optionsForType("array").map((k) => [k, { coerce: parseArrayEnv }]),
        ...optionsForType("object").map((k) => [k, { coerce: JSON.parse }]),
      ])
    ).argv;

  delete env._;
  delete env.$0;

  return env;
};

const resolveExternalConfigPath = (configFile) => {
  if (!configFile) {
    return defaultConfigPath;
  }

  const configPath = resolve(process.cwd(), configFile);

  try {
    accessSync(configPath);
  } catch {
    throw new Error(`The config file "${configFile}" could not be found.`);
  }

  return configPath;
};

export default defineConfig(async ({ mode }) => {
  const rawEnv = {
    ...loadEnv(mode, process.cwd(), ""),
    ...process.env,
  };
  const env = parseEnvConfig(rawEnv);
  const externalConfigPath = resolveExternalConfigPath(rawEnv.SB_CONFIG);
  const defaultConfig = (await import(pathToFileURL(defaultConfigPath).href)).default ?? {};
  const externalConfig = (await import(pathToFileURL(externalConfigPath).href)).default ?? {};
  const config = Object.assign({}, defaultConfig, externalConfig, env);

  // Dual-host support: SITE_BASE_PATH drives both Vite base and config.pathPrefix
  // unless SB_pathPrefix was explicitly passed.
  const resolvedBasePath = normalizeBasePath(
    env.pathPrefix ?? rawEnv.SITE_BASE_PATH ?? config.pathPrefix ?? "/956maps/"
  );
  config.pathPrefix = resolvedBasePath;

  const siteOrigin = String(
    rawEnv.SITE_ORIGIN || (resolvedBasePath === "/" ? "https://956maps.com" : "https://isaaccorley.github.io")
  ).trim().replace(/\/+$/, "");
  const siteUrl = `${siteOrigin}${resolvedBasePath.replace(/\/+$/, "")}`;
  const catalogBaseUrl = String(
    rawEnv.CATALOG_BASE_URL || "https://data.source.coop/isaaccorley/956maps"
  ).trim().replace(/\/+$/, "");

  const dynamicConfig = ["true", "1", "yes"].includes(
    String(rawEnv.DYNAMIC_CONFIG || "").toLowerCase()
  );
  const configFromEnv = dynamicConfig
    ? Object.fromEntries(Object.entries(env).filter(([k]) => k !== "pathPrefix"))
    : { ...env, pathPrefix: resolvedBasePath };

  return ({
    base: dynamicConfig ? "./" : resolvedBasePath,
    build: {
      manifest: true,
      sourcemap: false,
      rollupOptions: {
        input: {
          main: fileURLToPath(new URL("./index.html", import.meta.url)),
          questionMap: fileURLToPath(new URL("./src/question-map-entry.js", import.meta.url)),
        },
        external: ["fs/promises"],
      },
    },
    worker: {
      format: "es",
    },
    css: {
      preprocessorOptions: {
        scss: {
          api: "modern-compiler",
          silenceDeprecations: ["color-functions", "global-builtin", "import", "if-function"],
        },
      },
    },
    define: {
      STAC_BROWSER_VERSION: JSON.stringify(package_.version),
      CONFIG_FROM_ENV: JSON.stringify(configFromEnv),
      __SITE_URL__: JSON.stringify(siteUrl),
      __SITE_BASE_PATH__: JSON.stringify(resolvedBasePath),
      __CATALOG_BASE_URL__: JSON.stringify(catalogBaseUrl),
      __VUE_PROD_DEVTOOLS__: process.env.STAC_BROWSER_E2E === "true",
    },
    optimizeDeps: {
      include: [
        "bootstrap-vue-next/components/*",
        "commonmark",
        "@radiantearth/stac-fields/*",
        "content-type",
        "json-source-map",
        "stac-node-validator",
        "stac-node-validator/src/baseValidator.js",
        "@musement/iso-duration"
      ],
    },
    plugins: [
      vue({
        template: {
          compilerOptions: {
            whitespace: "preserve",
          },
        },
      }),
      ViteEjsPlugin({
        ...config,
        siteOrigin,
        siteUrl,
        catalogBaseUrl,
      }),
      Components({
        dirs: [],
        globs: [],
        resolvers: [
          BootstrapVueNextResolver({
            components: {
              BContainer: true,
              BRow: true,
              BCol: true,
              BAlert: true,
              BButton: true,
              BButtonGroup: true,
              BBadge: true,
              BForm: true,
              BFormGroup: true,
              BFormInput: true,
              BFormInvalidFeedback: true,
              BFormSelect: true,
              BFormCheckbox: true,
              BFormRadio: true,
              BFormRadioGroup: true,
              BInputGroup: true,
              BListGroup: true,
              BListGroupItem: true,
              BSpinner: true,
            },
          }),
          IconsResolver({
            prefix: false,
            enabledCollections: ["bi"],
            alias: {
              "b-icon": "bi",
            },
            customCollections: ["share"],
          }),
        ],
      }),
      Icons({
        compiler: "vue3",
        customCollections: {
          share: FileSystemIconLoader("./src/media/"),
        },
      }),
      nodePolyfills({
        include: ["buffer", "path", "process"],
        globals: {
          Buffer: true,
          process: true,
        },
      }),
      mode === "report" &&
        visualizer({
          filename: "./dist/report.html",
          gzipSize: true,
          brotliSize: true,
          open: true,
        }),
    ],
    resolve: {
      dedupe: ["ol", "stac-js", "proj4", "wkt-parser"],
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
        "@stac-browser-external-config": externalConfigPath,
      },
    },
    server: {
      fs: {
        allow: [
          searchForWorkspaceRoot(process.cwd()),
          externalConfigPath
        ],
      },
      port: 8080,
      warmup: process.env.STAC_BROWSER_E2E === "true"
        ? { clientFiles: ["./src/**/*.vue"] }
        : undefined,
    },
  });
});
