// Deterministic renderer: spec directory -> one self-contained artifact.html.
// The layout, styles and behaviour come from immutable assets/renderer files.
// Only the data and the feature-specific fragments change per feature.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateSpec } from './validate.mjs';
import { advancedLayout } from './layout.mjs';
import { loadUiStrings } from './strings.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ASSETS = join(here, '..', '..', 'assets', 'renderer');
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };

export function loadSpec(dirOrFile) {
  const file = dirOrFile.endsWith('.json') ? dirOrFile : join(dirOrFile, 'spec.json');
  const dir = dirname(file);
  if (!existsSync(file)) throw new Error(`spec not found: ${file}`);
  let spec;
  try {
    spec = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`${file}: invalid JSON: ${e.message}`);
  }
  return { spec, dir, file };
}

/** Split an HTML fragment into markup and script source. */
export function splitFragment(source) {
  const scripts = [];
  const html = source.replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gi, (_, js) => {
    scripts.push(js);
    return '';
  });
  return { html: html.trim(), js: scripts.join('\n').trim() };
}

const jsonForScript = (value) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const jsForScript = (src) => src.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function fragmentFiles(spec) {
  const files = [];
  if (spec.preview) files.push(spec.preview.file);
  for (const s of spec.scenarios || []) {
    if (s.visual?.kind === 'custom') files.push(s.visual.file);
    for (const a of s.alternatives || []) if (a.visual?.kind === 'custom') files.push(a.visual.file);
  }
  return [...new Set(files)];
}

/**
 * Render a spec directory. Returns {html, errors, warnings}. html is null when
 * there are errors.
 */
/** opts.layout: false skips the Advanced layout; an object is passed to advancedLayout. */
export function renderSpec(dirOrFile, opts = {}) {
  const { spec: input, dir } = loadSpec(dirOrFile);
  const { errors, warnings, derived, spec } = validateSpec(input, { dir });
  if (errors.length) return { html: null, errors, warnings };

  // Positions for the Advanced view. They are derived data: the spec never holds them.
  const advanced = opts.layout === false ? { layout: null, warning: null } : advancedLayout(spec.architecture, opts.layout);
  if (advanced.warning) warnings.push(advanced.warning);
  derived.layout = advanced.layout;

  const fragments = {};
  const fragmentJs = [];
  for (const f of fragmentFiles(spec)) {
    const { html, js } = splitFragment(readFileSync(join(dir, f), 'utf8'));
    fragments[f] = html;
    if (js) fragmentJs.push(`HFA_FRAGMENT_JS[${JSON.stringify(f)}]=function(root,host){\n${jsForScript(js)}\n};`);
  }
  const images = {};
  for (const d of spec.discovery || []) {
    if (!d.screenshot) continue;
    const mime = MIME[extname(d.screenshot).toLowerCase()];
    images[d.screenshot] = `data:${mime};base64,${readFileSync(join(dir, d.screenshot)).toString('base64')}`;
  }

  const template = readFileSync(join(ASSETS, 'template.html'), 'utf8');
  const styles = readFileSync(join(ASSETS, 'styles.css'), 'utf8');
  const app = readFileSync(join(ASSETS, 'app.js'), 'utf8');
  const lang = spec.lang || 'en';
  const { t, warnings: textWarnings } = loadUiStrings(lang, dir);
  warnings.push(...textWarnings);
  const payload = { spec, derived, fragments, images, lang, t };
  const search = t.search.replace('{title}', spec.title);

  const textKeys = Object.fromEntries([...new Set(template.match(/\{\{t:\w+\}\}/g) || [])].map((k) => {
    const v = t[k.slice(4, -2)];
    if (typeof v !== 'string') throw new Error(`ui string missing: ${k}`);
    return [k, escapeHtml(v)];
  }));
  const html = fill(template, {
    ...textKeys,
    '{{LANG}}': lang,
    '{{TITLE}}': escapeHtml(spec.title),
    '{{SEARCH}}': escapeHtml(search.slice(0, 590)),
    '/*{{STYLES}}*/': styles,
    '{{DATA}}': jsonForScript(payload),
    '/*{{FRAGMENT_JS}}*/': fragmentJs.join('\n'),
    '/*{{APP}}*/': jsForScript(app),
  });
  return { html, errors, warnings };
}

/** UI strings for a language; English fills any key a language lacks. */
export const uiStrings = (lang, dir) => loadUiStrings(lang, dir).t;

// One pass, so text inside inserted values is never treated as a placeholder.
function fill(template, values) {
  const keys = Object.keys(values);
  for (const key of keys) if (!template.includes(key)) throw new Error(`template placeholder missing: ${key}`);
  const pattern = new RegExp(keys.map((k) => k.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).join('|'), 'g');
  return template.replace(pattern, (key) => values[key]);
}

export function renderToFile(dirOrFile, outFile) {
  const result = renderSpec(dirOrFile);
  if (result.html) {
    const { dir } = loadSpec(dirOrFile);
    const target = outFile || join(dir, 'artifact.html');
    writeFileSync(target, result.html);
    result.file = target;
  }
  return result;
}
