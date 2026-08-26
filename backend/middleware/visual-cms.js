/**
 * Zeyad For Business - Visual CMS Public & Preview Middleware
 * Intercepts HTML pages and dynamically injects Canonical Published CMS overrides
 * (or Draft content when accessed via Admin Visual Editor in preview mode).
 */

const fs = require('fs');
const path = require('path');
const cheerio = require('cheerio');
const { cmsService } = require('../services/cms-service');

function cssPropertyNameToKebab(prop) {
  return prop.replace(/([a-z0-9]|(?=[A-Z]))([A-Z])/g, '$1-$2').toLowerCase();
}

function buildResponsiveCssBlock(overridesMap) {
  let desktopRules = [];
  let tabletRules = [];
  let mobileRules = [];
  let globalRules = [];

  overridesMap.forEach((item, vid) => {
    if (!item.styles) return;

    // Global
    if (item.styles.global && Object.keys(item.styles.global).length > 0) {
      let decls = [];
      for (const [k, v] of Object.entries(item.styles.global)) {
        decls.push(`${cssPropertyNameToKebab(k)}: ${v} !important;`);
      }
      if (decls.length > 0) {
        globalRules.push(`[data-vid="${vid}"] { ${decls.join(' ')} }`);
      }
    }

    // Desktop
    if (item.styles.desktop && Object.keys(item.styles.desktop).length > 0) {
      let decls = [];
      for (const [k, v] of Object.entries(item.styles.desktop)) {
        decls.push(`${cssPropertyNameToKebab(k)}: ${v} !important;`);
      }
      if (decls.length > 0) {
        desktopRules.push(`[data-vid="${vid}"] { ${decls.join(' ')} }`);
      }
    }

    // Tablet
    if (item.styles.tablet && Object.keys(item.styles.tablet).length > 0) {
      let decls = [];
      for (const [k, v] of Object.entries(item.styles.tablet)) {
        decls.push(`${cssPropertyNameToKebab(k)}: ${v} !important;`);
      }
      if (decls.length > 0) {
        tabletRules.push(`[data-vid="${vid}"] { ${decls.join(' ')} }`);
      }
    }

    // Mobile
    if (item.styles.mobile && Object.keys(item.styles.mobile).length > 0) {
      let decls = [];
      for (const [k, v] of Object.entries(item.styles.mobile)) {
        decls.push(`${cssPropertyNameToKebab(k)}: ${v} !important;`);
      }
      if (decls.length > 0) {
        mobileRules.push(`[data-vid="${vid}"] { ${decls.join(' ')} }`);
      }
    }
  });

  let css = '';
  if (globalRules.length > 0) css += globalRules.join('\n') + '\n';
  if (desktopRules.length > 0) css += `@media (min-width: 1025px) {\n${desktopRules.join('\n')}\n}\n`;
  if (tabletRules.length > 0) css += `@media (min-width: 481px) and (max-width: 1024px) {\n${tabletRules.join('\n')}\n}\n`;
  if (mobileRules.length > 0) css += `@media (max-width: 480px) {\n${mobileRules.join('\n')}\n}\n`;

  return css.trim();
}

async function visualCmsMiddleware(req, res, next) {
  // Skip API, Admin, and non-GET requests
  if (req.method !== 'GET') return next();
  if (req.path.startsWith('/api') || req.path.startsWith('/admin') || req.path.startsWith('/admin-assets') || req.path.startsWith('/uploads')) {
    return next();
  }

  let reqPath = req.path === '/' ? '/index.html' : req.path;

  // Auto-append .html if extension is missing and file exists
  if (!path.extname(reqPath)) {
    const htmlPath = path.join(__dirname, '..', '..', reqPath + '.html');
    if (fs.existsSync(htmlPath)) {
      reqPath += '.html';
    }
  }

  // Only intercept HTML files
  if (reqPath.endsWith('.html')) {
    const fullPath = path.join(__dirname, '..', '..', reqPath);
    if (fs.existsSync(fullPath)) {
      try {
        const html = fs.readFileSync(fullPath, 'utf8');
        const $ = cheerio.load(html, { decodeEntities: false });

        const baseSlug = path.basename(reqPath, '.html');
        const isEditorMode = req.query.visual_editor === 'true';
        const isPreviewDraft = isEditorMode && req.query.preview_draft === 'true';

        try {
          // Read from CmsService (Draft if preview_draft=true, otherwise Canonical Published)
          const overrides = isPreviewDraft
            ? await cmsService.getDraftContent(baseSlug)
            : await cmsService.getPublishedContent(baseSlug);

          overrides.forEach((item, vid) => {
            const el = $(`[data-vid="${vid}"]`);
            if (el.length > 0) {
              if (item.type === 'image') {
                el.attr('src', item.value);
              } else if (item.type === 'bg-image' || item.type === 'background') {
                let style = el.attr('style') || '';
                style = style.replace(/background-image:\s*url\([^)]+\);?/gi, '');
                el.attr('style', `background-image: url('${item.value}'); ${style}`.trim());
              } else if (item.type === 'link') {
                try {
                  const linkData = JSON.parse(item.value);
                  if (linkData.href) el.attr('href', linkData.href);
                  if (linkData.text) el.text(linkData.text);
                } catch (_) {
                  el.attr('href', item.value);
                }
              } else {
                // Text or standard HTML block
                el.html(item.value);
              }
            }
          });

          // Inject Responsive CSS block
          const responsiveCss = buildResponsiveCssBlock(overrides);
          if (responsiveCss) {
            $('head').append(`<style id="cms-responsive-overrides">${responsiveCss}</style>`);
          }
        } catch (dbErr) {
          console.error('Visual CMS Service Error:', dbErr.message);
        }

        // Inject Editor Client Script only if accessed via Visual Editor
        if (isEditorMode) {
          $('head').append('<script src="/admin-assets/visual-editor-client.js"></script>');
          $('head').append('<link rel="stylesheet" href="/admin-assets/visual-editor-client.css">');
        }

        return res.send($.html());
      } catch (err) {
        return next(err);
      }
    }
  }

  next();
}

module.exports = visualCmsMiddleware;
