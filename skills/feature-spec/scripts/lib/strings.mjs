// Interface text of the artifact in the language of the spec.
// Built in: assets/renderer/strings.json (en, cs). Any other language: the agent
// translates the English strings once into <spec dir>/ui-strings.json.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const BUILT_IN = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets', 'renderer', 'strings.json');
export const UI_FILE = 'ui-strings.json';
export const LANG_PATTERN = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;

const builtIn = () => JSON.parse(readFileSync(BUILT_IN, 'utf8'));
const base = (lang) => lang.split('-')[0].toLowerCase();
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
// Names used before "module" became "capability". A translated ui-strings.json may
// still have them: they are read as the new names, with no warning.
const OLD_KEYS = { module_aria: 'capability_aria', other_module: 'other_capability', modules: 'capabilities', no_module: 'no_capability' };
const OLD_PLACEHOLDERS = { modules: 'capabilities' };
function currentNames(own) {
  const out = {};
  for (const [k, v] of Object.entries(own)) {
    const key = OLD_KEYS[k] || k;
    if (key !== k && Object.hasOwn(own, key)) continue; // the new name wins
    out[key] = typeof v === 'string' ? v.replace(/\{(\w+)\}/g, (m, p) => (Object.hasOwn(OLD_PLACEHOLDERS, p) ? `{${OLD_PLACEHOLDERS[p]}}` : m)) : v;
  }
  return out;
}
const placeholders = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

/** Languages with built-in interface text. */
export const builtInLanguages = () => Object.keys(builtIn());

/** A language whose interface text is built in: exact tag, then its base ("cs-CZ" → "cs"). */
export function builtInFor(lang) {
  const all = builtIn();
  return all[lang] ? lang : all[base(lang)] ? base(lang) : null;
}

/**
 * Interface strings for a language. English fills every key a language lacks.
 * @returns {{t: object, warnings: string[]}}
 */
export function loadUiStrings(lang = 'en', dir) {
  const all = builtIn(), en = all.en;
  const known = builtInFor(lang);
  if (known) return { t: { ...en, ...all[known] }, warnings: [] };
  const file = dir && join(dir, UI_FILE);
  if (!file || !existsSync(file)) {
    return { t: en, warnings: [`lang "${lang}": no built-in interface text and no ${UI_FILE}; the interface is in English. Run "hfa.mjs strings <dir>" and translate the values`] };
  }
  let own;
  try {
    own = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    return { t: en, warnings: [`${UI_FILE}: invalid JSON (${e.message}); the interface is in English`] };
  }
  const warnings = [];
  if (!isObj(own)) return { t: en, warnings: [`${UI_FILE}: must be an object of strings; the interface is in English`] };
  const merge = (ref, given, path) => {
    const out = {};
    for (const [k, v] of Object.entries(ref)) {
      const g = given?.[k], at = path ? `${path}.${k}` : k;
      if (isObj(v)) out[k] = merge(v, isObj(g) ? g : {}, at);
      else if (typeof g !== 'string' || !g.trim()) { out[k] = v; warnings.push(`${UI_FILE}: "${at}" is missing; English is used`); }
      else if (placeholders(g) !== placeholders(v)) { out[k] = v; warnings.push(`${UI_FILE}: "${at}" must keep the placeholders ${placeholders(v).split(',').map((p) => `{${p}}`).join(' ')}; English is used`); }
      else out[k] = g;
    }
    for (const k of Object.keys(given || {})) if (!(k in ref)) warnings.push(`${UI_FILE}: unknown key "${path ? `${path}.` : ''}${k}"`);
    return out;
  };
  const t = merge(en, currentNames(own), '');
  // Many missing keys: report once, not one line each.
  const missing = warnings.filter((w) => w.includes('is missing'));
  if (missing.length > 3) return { t, warnings: [...warnings.filter((w) => !w.includes('is missing')), `${UI_FILE}: ${missing.length} keys are missing; English is used for them`] };
  return { t, warnings };
}

/** Write ui-strings.json with the English text to translate. Never overwrites. */
export function writeStringsTemplate(dir) {
  const file = join(dir, UI_FILE);
  if (existsSync(file)) return { file, created: false };
  writeFileSync(file, JSON.stringify(builtIn().en, null, 2) + '\n');
  return { file, created: true };
}
