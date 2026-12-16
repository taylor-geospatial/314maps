import { cleanStacEntity } from '../src/utils/saStacClean.js';

export default {
  // The 314maps St. Louis open-data mirror on Source Cooperative.
  // Override with SB_catalogUrl to point at a local catalog while developing.
  catalogUrl: "https://data.source.coop/tge-labs/314maps/catalog.json",
  catalogTitle: "314maps — St. Louis Open Data",
  catalogTitleAfterImage: null,
  // SaHeader renders the logo and wordmark itself.
  catalogImage: null,
  // Single-catalog civic browser, not a general STAC viewer.
  allowExternalAccess: false,
  // tiles.portolan-sdi.org: the CDN-cached collection-thumbnail mirror
  // (home.config.js thumbnailCdnBase).
  allowedDomains: ["data.source.coop", "parquetry.geomermaids.com", "tiles.portolan-sdi.org"],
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
  // Org Pages custom domain https://research.taylorgeospatial.org/314maps/; overridable via SITE_BASE_PATH or SB_pathPrefix.
  pathPrefix: "/314maps/",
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
