import { cleanStacEntity } from '../src/utils/saStacClean.js';

export default {
  // The 956maps Cameron County open-data mirror on Source Cooperative.
  // Override with SB_catalogUrl to point at a local catalog while developing.
  catalogUrl: "https://data.source.coop/isaaccorley/956maps/catalog.json",
  catalogTitle: "956maps — Cameron County Open Data",
  catalogTitleAfterImage: null,
  // SaHeader renders the logo and wordmark itself.
  catalogImage: null,
  // Single-catalog civic browser, not a general STAC viewer.
  allowExternalAccess: false,
  allowedDomains: ["data.source.coop"],
  // High-contrast light theme only; upstream dark-mode map controls are out of scope.
  enforcedColorMode: "light",
  detectLocaleFromBrowser: true,
  storeLocale: true,
  locale: "en",
  fallbackLocale: "en",
  supportedLocales: ["en"],
  apiCatalogPriority: null,
  useTileLayerAsFallback: false,
  displayGeoTiffByDefault: false,
  displayPreview: true,
  displayOverview: true,
  displayPreviewsForChildren: true,
  displayOverviewsForChildren: false,
  maxDisplayPixels: null,
  buildTileUrlTemplate: null,
  getMapSourceOptions: null,
  getStacLayerOptions: null,
  // Apex custom domain https://956maps.com/; overridable via SITE_BASE_PATH or SB_pathPrefix.
  pathPrefix: "/",
  historyMode: "hash",
  cardViewMode: "cards",
  showFavorites: false,
  defaultCollectionSort: "title",
  defaultItemSort: null,
  showKeywordsInItemCards: false,
  showKeywordsInCatalogCards: false,
  preferredAssets: true,
  showThumbnailsAsAssets: false,
  searchResultsPerPage: null,
  itemsPerPage: null,
  collectionsPerPage: null,
  maxEntriesPerPage: 1000,
  defaultThumbnailSize: null,
  crossOriginMedia: null,
  requestHeaders: {},
  requestQueryParameters: {},
  socialSharing: ['email', 'bsky', 'mastodon', 'x'],
  preprocessSTAC: cleanStacEntity,
  authConfig: null,
  transactions: 'auto',
  transactionsRequireLogin: true,
  transactionsRequirePreflight: true,
  crs: {},
  // SaFooter renders the multi-column civic footer via widgets.config.js (footer-start).
  footerLinks: null
};
