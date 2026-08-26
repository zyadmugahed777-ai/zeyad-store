/**
 * Global Constants & Configuration
 * Single Source of Truth for Site Identity & SEO
 */

const SITE_URL = (process.env.SITE_URL || 'https://zeyad.store').trim().replace(/\/+$/, '');

module.exports = {
  SITE_URL,
  SITE_NAME_AR: 'زياد للأعمال',
  SITE_NAME_EN: 'Zeyad For Business',
  DEFAULT_OG_IMAGE: SITE_URL + '/assets/placeholder-logo.webp',
  SITEMAP_URL: SITE_URL + '/sitemap.xml'
};
