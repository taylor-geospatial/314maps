// Sanitizes incoming STAC catalog/collection metadata for the 314maps UI:
// - Normalizes mirror host provider attribution to Taylor Geospatial Engine
// - Hides repository, issue-tracker, and legacy mirror links from rendered pages
// - Rewrites legacy browser/hosting links in descriptions

import homeConfig from '../../config/home.config.js';

const HIDDEN_RELS = new Set(['vcs', 'issues', 'about', 'alternate']);
const GITHUB_RE = /github\.com/i;
const HOST_PORTAL_RE = /^https?:\/\/source\.coop\//i;
const HOST_NAME = homeConfig.builderName || 'Taylor Geospatial Engine';
const HOST_URL = homeConfig.builderUrl || 'https://taylorgeospatial.org';

export function cleanStacEntity(stac) {
  if (!stac || typeof stac !== 'object') {
    return stac;
  }

  const siteUrl = `${String(homeConfig.siteUrl || 'https://research.taylorgeospatial.org/314maps').replace(/\/+$/, '')}/`;

  if (Array.isArray(stac.providers)) {
    stac.providers = stac.providers.map(provider => {
      if (!provider || typeof provider !== 'object') {
        return provider;
      }
      const roles = Array.isArray(provider.roles) ? provider.roles : [];
      const url = String(provider.url || '');
      if (roles.includes('host') || GITHUB_RE.test(url)) {
        const { email: _ignoredEmail, ...rest } = provider;
        return {
          ...rest,
          name: HOST_NAME,
          url: HOST_URL
        };
      }
      return provider;
    });
  }

  if (Array.isArray(stac.links)) {
    stac.links = stac.links.filter(link => {
      const rel = String(link?.rel || '').toLowerCase();
      const href = String(link?.href || '');
      if (HIDDEN_RELS.has(rel)) {
        return false;
      }
      if (rel !== 'self' && rel !== 'root' && rel !== 'parent' && rel !== 'child' && rel !== 'item') {
        if (GITHUB_RE.test(href) || HOST_PORTAL_RE.test(href)) {
          return false;
        }
      }
      return true;
    });
  }

  if (typeof stac.description === 'string' && stac.description) {
    stac.description = stac.description
      .replace(/\[Source Cooperative\]\(https?:\/\/source\.coop\/[^)]+\)/gi, 'cloud-native open data storage')
      .replace(/\[(?:314|956|210)maps data browser\]\(https?:\/\/[^)]+\)/gi, `[314maps](${siteUrl})`)
      .replace(/https?:\/\/github\.com\/[^\s)]+/gi, siteUrl);
  }

  return stac;
}
