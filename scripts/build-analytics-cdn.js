// Builds the jsDelivr / Webflow version of Truth Map Analytics (analytics-dashboard/).
//
//   npm run analytics:cdn
//
// Writes:
//   cdn/truth-map-analytics.js            → commit to the PUBLIC GitHub repo (no key, no PIN inside)
//   handoff/analytics-webflow-embed.html  → paste into a Webflow Code Embed (contains the key: never commit it)
//
// Same approach as the Truth Map (scripts/build-cdn.js): the whole dashboard (HTML, CSS, every local
// script and the Kenya boundaries) is inlined into one page, carried as a string, and shown in an
// iframe on the Webflow page. Libraries (Chart.js, D3, Leaflet…) still load from their public CDNs.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const dir = path.join(root, 'analytics-dashboard');
require('dotenv').config({ path: path.join(root, '.env'), quiet: true });
const env = (k, d = '') => (process.env[k] || '').trim() || d;

const REPO = env('DASHBOARD_CDN_REPO', 'YOUR-GITHUB-ORG/truth-map');
const VERSION = env('DASHBOARD_ANALYTICS_VERSION', env('DASHBOARD_CDN_VERSION', 'v1.0.0'));
const FILE = 'cdn/truth-map-analytics.js';
const CDN_URL = `https://cdn.jsdelivr.net/gh/${REPO}@${VERSION}/${FILE}`;

// 1. inline the page
let html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const read = rel => fs.readFileSync(path.join(dir, rel), 'utf8');
const safeJs = s => s.replace(/<\/script/gi, '<\\/script');
html = html.replace(/<link rel="icon"[^>]*>\n?/, '');
html = html.replace(/<link rel="stylesheet" href="(css\/[^"]+)">/g, (_, f) => `<style>\n${read(f)}\n</style>`);
const cfgTag = /<script src="\.\.\/truth-map-config\.js"[^>]*><\/script>/;
if (!cfgTag.test(html)) throw new Error('config <script> tag not found in analytics-dashboard/index.html');
html = html.replace(cfgTag, '<!--TRUTH_MAP_CONFIG-->');
html = html.replace(/<script src="((?:js|data)\/[^"]+)"><\/script>/g, (_, f) => `<script>/* ${f} */\n${safeJs(read(f))}\n</script>`);
if (/<script src="(?!https:)/.test(html)) throw new Error('a local <script src> was left un-inlined');
for (const secret of [env('DASHBOARD_API_KEY'), env('DASHBOARD_ADMIN_PIN')].filter(s => s.length >= 4)) {
  if (html.includes(secret)) throw new Error('refusing to build: a secret from .env appears in the analytics dashboard');
}

// 2. the loader (pure ASCII: non-ASCII characters are \u-escaped, so the file is safe whatever charset it is served with)
const ascii = s => s.replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const loader = `/*! Truth Map Analytics ${VERSION} - loads into a Webflow Code Embed. Settings come from window.TRUTH_MAP_CONFIG on the host page. */
(function () {
  var PAGE = ${ascii(JSON.stringify(html))};
  var me = document.currentScript;
  var sel = (me && me.getAttribute('data-target')) || '#truth-map-analytics';
  function mount() {
    var box = document.querySelector(sel);
    if (!box) { box = document.createElement('div'); box.id = 'truth-map-analytics'; (me && me.parentNode ? me.parentNode : document.body).appendChild(box); }
    if (box.getAttribute('data-truth-map') === 'on') return;
    box.setAttribute('data-truth-map', 'on');
    var cfg = window.TRUTH_MAP_CONFIG || {};
    var cfgTag = '<scr' + 'ipt>window.TRUTH_MAP_CONFIG=' + JSON.stringify(cfg).replace(/</g, '\\\\u003c') + ';</scr' + 'ipt>';
    var url = URL.createObjectURL(new Blob([PAGE.replace('<!--TRUTH_MAP_CONFIG-->', cfgTag)], { type: 'text/html;charset=utf-8' }));
    // a deep link on the Webflow page (.../analytics#country=Kenya&tab=labour) opens that view
    var deep = /^#(country|tab|course)=/.test(location.hash) ? location.hash : '';
    var f = document.createElement('iframe');
    f.src = url + deep;
    f.title = 'Truth Map Analytics';
    f.setAttribute('allow', 'clipboard-write; fullscreen');
    f.style.cssText = 'display:block;width:100%;height:100%;min-height:' + (box.getAttribute('data-min-height') || '720px') + ';border:0;';
    if (!box.style.height) box.style.height = box.getAttribute('data-height') || '100vh';
    box.appendChild(f);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
`;
fs.mkdirSync(path.join(root, 'cdn'), { recursive: true });
fs.writeFileSync(path.join(root, FILE), loader);

// 3. the Webflow embed snippet, settings from truth-map-config.js (shared with the Truth Map)
global.window = {};
eval(fs.readFileSync(path.join(root, 'truth-map-config.js'), 'utf8'));
const cfg = global.window.TRUTH_MAP_CONFIG || {};
const snippet = `<div id="truth-map-analytics" data-height="100vh" data-min-height="720px"></div>
<script>window.TRUTH_MAP_CONFIG=${JSON.stringify(cfg).replace(/</g, '\\u003c')};</script>
<script src="${CDN_URL}" data-target="#truth-map-analytics"></script>
`;
fs.mkdirSync(path.join(root, 'handoff'), { recursive: true });
fs.writeFileSync(path.join(root, 'handoff', 'analytics-webflow-embed.html'), snippet);

const kb = n => (n / 1024).toFixed(0) + ' KB';
console.log(`✓ ${FILE} (${kb(loader.length)}) → commit, tag ${VERSION}, served at ${CDN_URL}`);
console.log(`✓ handoff/analytics-webflow-embed.html (${snippet.length} characters, Webflow limit 50,000) → paste into a Code Embed`);
console.log('⚠ analytics-webflow-embed.html contains the API key and PIN: never commit it to GitHub.');
