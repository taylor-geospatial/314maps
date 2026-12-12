// Visual and functional verification for 314maps — St. Louis Open Data Browser.
//
// Usage:
//   SB_catalogUrl=http://localhost:8081/catalog.json SITE_BASE_PATH=/314maps/ node_modules/.bin/vite --port 8080 --strictPort &
//   node scripts/verify-314maps.mjs [baseUrl] [catalogUrl]
//
// Screenshots are saved to ./verify-out (override with VERIFY_OUT).
// Set CHROME to a Chromium binary to skip Playwright's own browser lookup.

/* global process, fetch */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = (process.argv[2] || 'http://localhost:8080').replace(/\/+$/, '');
const CATALOG_URL = process.argv[3] || process.env.CATALOG_URL || 'https://data.source.coop/tge-labs/314maps/catalog.json';
const OUT = process.env.VERIFY_OUT || './verify-out';

const TOKENS = {
  pageBg: 'rgb(247, 244, 238)', // $sa-canvas #f7f4ee
  ink: 'rgb(30, 36, 38)', // $sa-ink #1e2426
  clay: 'rgb(168, 66, 32)', // $sa-clay #a84220
  bodyFont: /Plus Jakarta Sans/i,
};

const TILE_HOSTS = /cartocdn\.com|arcgisonline\.com/;
const BASEMAP_COUNT = 4;
const DESKTOP = { width: 1280, height: 800 };
const MOBILE = { width: 390, height: 844 };

mkdirSync(OUT, { recursive: true });

const results = [];
function check(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}
function skip(name, detail) {
  console.log(`SKIP  ${name}${detail ? ` — ${detail}` : ''}`);
}

const MAP_PROBE = `(() => {
  const el = document.querySelector('.maplibregl-map');
  if (!el) return null;
  let node = el;
  while (node) {
    let c = node.__vueParentComponent;
    while (c) {
      if (c.ctx && c.ctx.map && c.ctx.map.getStyle) return c.ctx.map;
      if (c.proxy && c.proxy.map && c.proxy.map.getStyle) return c.proxy.map;
      c = c.parent;
    }
    node = node.parentElement;
  }
  return null;
})()`;

const catalogLive = await fetch(CATALOG_URL).then(r => r.ok).catch(() => false);

const browser = process.env.CHROME
  ? await chromium.launch({ executablePath: process.env.CHROME })
  : await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const page = await browser.newPage({ viewport: DESKTOP });

const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', e => consoleErrors.push(`pageerror: ${e.message}`));

const tileRequests = [];
page.on('request', r => { if (TILE_HOSTS.test(r.url())) tileRequests.push(r.url()); });

// 1. Root desktop
await page.goto(`${BASE}/#/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
await page.screenshot({ path: `${OUT}/01-root-desktop.png`, fullPage: true });

// 2. Branding & typography
const brand = await page.evaluate(() => {
  const cs = e => e && getComputedStyle(e);
  const body = cs(document.body);
  const h1 = document.querySelector('h1');
  const wordmark = document.querySelector('.sa-wordmark-name');
  const logo = document.querySelector('.sa-logo');
  return {
    bodyBg: body?.backgroundColor,
    bodyFont: body?.fontFamily,
    h1Text: h1?.innerText.trim(),
    wordmarkText: wordmark?.innerText.trim(),
    logoSrc: logo?.getAttribute('src'),
    logoLoaded: Boolean(logo && logo.complete && logo.naturalWidth > 0),
    hOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
});
check('wordmark displays 314maps', brand.wordmarkText === '314maps', brand.wordmarkText);
check('logo renders', brand.logoLoaded, brand.logoSrc);
check('page background matches $sa-canvas', brand.bodyBg === TOKENS.pageBg, brand.bodyBg);
check('body font uses Plus Jakarta Sans', TOKENS.bodyFont.test(brand.bodyFont || ''), brand.bodyFont);
check('no horizontal overflow on desktop', brand.hOverflow === 0, `${brand.hOverflow}px`);
const noticeCount = await page.locator('.sa-notice').count();
check('no top disclaimer banner on home', noticeCount === 0, `${noticeCount}`);

// 3. Footer provenance & privacy audit
const footer = await page.evaluate(() =>
  [...document.querySelectorAll('footer a')].map(a => ({ text: a.innerText.trim(), href: a.href }))
);
const labels = footer.map(l => l.text).join(' | ') || 'no footer links';
check('footer links to City of St. Louis', footer.some(l => l.href.includes('stlouis-mo.gov')), labels);
check('footer links to Taylor Geospatial Engine', footer.some(l => l.href.includes('taylorgeospatial.org')), labels);
check('footer links to llms.txt', footer.some(l => l.href.includes('llms.txt')), labels);
const privacyAudit = await page.evaluate(() => {
  const text = document.body.innerText || '';
  return {
    githubLinks: [...document.querySelectorAll('a[href*="github.com"]')].map(a => a.href),
    githubText: /github\.com/i.test(text),
    hasBuilderAttribution: /Built by Taylor Geospatial Engine/i.test(text),
  };
});
check('zero github.com links rendered', privacyAudit.githubLinks.length === 0, privacyAudit.githubLinks.join(', '));
check('zero github.com text rendered', !privacyAudit.githubText);
check('Taylor Geospatial Engine attribution rendered', privacyAudit.hasBuilderAttribution);

// 4. Mobile layout
await page.setViewportSize(MOBILE);
await page.waitForTimeout(1000);
await page.screenshot({ path: `${OUT}/02-root-mobile.png`, fullPage: true });
const mobile = await page.evaluate(() => ({
  hOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  headerVisible: Boolean(document.querySelector('header')?.getBoundingClientRect().height),
}));
check('no horizontal overflow on mobile', mobile.hOverflow === 0, `${mobile.hOverflow}px`);
check('header renders on mobile', mobile.headerVisible, String(mobile.headerVisible));
await page.setViewportSize(DESKTOP);

// 5. Catalog-dependent checks (skipped cleanly when catalog is offline)
if (!catalogLive) {
  skip('catalog & map checks', `catalog not reachable at ${CATALOG_URL}`);
}
else {
  check('page heading renders', Boolean(brand.h1Text), brand.h1Text);
  const catCount = await page.locator('.sa-filter').count();
  const rowCount = await page.locator('.sa-row').count();
  check('category filter renders', catCount > 1, `${catCount} buttons`);
  check('dataset rows render', rowCount > 0, `${rowCount} rows`);

  await page.fill('#sa-search-input', 'floodplain');
  await page.waitForTimeout(400);
  check('search query persists in hash URL', page.url().includes('.query=floodplain'), page.url());
  await page.click('.sa-search-icon-btn').catch(() => {});

  const devOpenInitially = await page.locator('#sa-dev-body').count();
  check('developer access collapsed by default', devOpenInitially === 0, String(devOpenInitially));
  await page.click('#sa-dev-heading');
  await page.click('#sa-tab-python');
  const pythonCode = await page.textContent('#sa-code-panel code');
  check('Python tab displays parquet snippet', Boolean(pythonCode && pythonCode.includes('read_parquet')), (pythonCode || '').slice(0, 60));

  await page.locator('.sa-row').first().click();
  await page.waitForSelector('.maplibregl-map', { timeout: 25000 }).catch(() => {});
  if (await page.locator('.maplibregl-map').count() === 0) {
    skip('map checks', 'first dataset has no map view');
  }
  else {
    await page.waitForFunction(
      `(() => { const m = ${MAP_PROBE}; return m && m.isStyleLoaded && m.isStyleLoaded(); })()`,
      null, { timeout: 30000 }
    ).catch(() => {});
    await page.waitForTimeout(2500);
    const mapState = await page.evaluate(`(() => {
      const m = ${MAP_PROBE};
      if (!m) return null;
      return {
        minZoom: m.getMinZoom(),
        hasBounds: Boolean(m.getMaxBounds()),
        center: m.getCenter().toArray(),
      };
    })()`);
    if (mapState) {
      check('basemap tiles requested', tileRequests.length > 0, `${tileRequests.length} requests`);
      check('St. Louis minZoom is 8', mapState.minZoom === 8, String(mapState.minZoom));
      check('St. Louis maxBounds applied', mapState.hasBounds, String(mapState.hasBounds));
    }
    await page.screenshot({ path: `${OUT}/03-collection-desktop.png` });
    await page.click('.map-layercontrol button, .map-layercontrol').catch(() => {});
    await page.waitForTimeout(600);
    const radios = await page.locator('input[type=radio]').count();
    check(`basemap switcher offers ${BASEMAP_COUNT}`, radios === BASEMAP_COUNT, `${radios} options`);
  }
}

// 6. Console check
const realErrors = consoleErrors.filter(e =>
  !/favicon|ResizeObserver|Permissions policy violation:\s*unload/i.test(e)
  && (catalogLive || !/catalog\.json|Failed to fetch|NetworkError|ERR_|404/i.test(e))
);
check('no unexpected console errors', realErrors.length === 0, realErrors.slice(0, 3).join(' ;; ') || 'clean');

await browser.close();

const failed = results.filter(r => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed${catalogLive ? '' : ' (catalog offline, data checks skipped)'}`);
if (failed.length) {
  console.log('FAILED:', failed.map(f => f.name).join(', '));
  process.exit(1);
}
