import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { loadUiStrings, builtInFor, writeStringsTemplate, UI_FILE } from '../skills/feature-spec/scripts/lib/strings.mjs';
import { renderSpec } from '../skills/feature-spec/scripts/lib/render.mjs';
import { SKILL, tempExample } from './helpers.mjs';

const EN = JSON.parse(readFileSync(join(SKILL, 'assets', 'renderer', 'strings.json'), 'utf8')).en;
const CLI = join(SKILL, 'scripts', 'hfa.mjs');
const withLang = (lang, strings) => tempExample('webhook-retries', (s) => { s.lang = lang; }) && (() => {
  const dir = tempExample('webhook-retries', (s) => { s.lang = lang; });
  if (strings) writeFileSync(join(dir, UI_FILE), JSON.stringify(strings));
  return dir;
})();
const german = () => ({ ...structuredClone(EN), arch_h: 'Architektur', ac_h: 'Akzeptanzkriterien', change: { ...EN.change, new: 'neu' }, other_capability: 'Diese Funktion ändert es nicht. Geliefert von: {capabilities}.' });
const data = (html) => JSON.parse(html.match(/id="hfa-data">([\s\S]*?)<\/script>/)[1]);

test('built-in languages, also with a region', () => {
  assert.equal(builtInFor('cs'), 'cs');
  assert.equal(builtInFor('cs-CZ'), 'cs');
  assert.equal(builtInFor('en-GB'), 'en');
  assert.equal(builtInFor('de'), null);
  assert.equal(loadUiStrings('cs-CZ').t.arch_h, 'Architektura');
});

test('another language uses its translated ui-strings.json', () => {
  const r = renderSpec(withLang('de', german()));
  assert.ok(r.html);
  assert.match(r.html, /<html lang="de">/);
  assert.match(r.html, />Architektur</);
  assert.match(r.html, />Akzeptanzkriterien</);
  assert.equal(data(r.html).t.change.new, 'neu');
  assert.ok(!r.warnings.some((w) => w.includes(UI_FILE)));
});

test('without ui-strings.json the interface is English, with a warning', () => {
  const r = renderSpec(withLang('pt-BR'));
  assert.ok(r.html);
  assert.match(r.html, /<html lang="pt-BR">/);
  assert.match(r.html, />Architecture</);
  assert.ok(r.warnings.some((w) => /lang "pt-BR".*hfa\.mjs strings/.test(w)));
});

test('missing keys, lost placeholders and unknown keys fall back to English with warnings', () => {
  const s = german();
  delete s.ac_h;
  s.other_capability = 'Geliefert von Funktionen.';
  s.extra = 'x';
  const { t, warnings } = loadUiStrings('de', withLang('de', s));
  assert.equal(t.ac_h, EN.ac_h);
  assert.equal(t.other_capability, EN.other_capability);
  assert.equal(t.arch_h, 'Architektur');
  const all = warnings.join('\n');
  assert.match(all, /"ac_h" is missing/);
  assert.match(all, /"other_capability" must keep the placeholders \{capabilities\}/);
  assert.match(all, /unknown key "extra"/);
});

test('many missing keys are one warning', () => {
  const { warnings } = loadUiStrings('de', withLang('de', { arch_h: 'Architektur' }));
  assert.equal(warnings.filter((w) => w.includes('missing')).length, 1);
});

test('broken ui-strings.json never blocks the artifact', () => {
  const dir = withLang('de');
  writeFileSync(join(dir, UI_FILE), '{ not json');
  const r = renderSpec(dir);
  assert.ok(r.html);
  assert.ok(r.warnings.some((w) => w.includes('invalid JSON')));
});

test('"strings" creates the template once and never overwrites it', () => {
  const dir = withLang('de');
  const out = execFileSync(process.execPath, [CLI, 'strings', dir], { encoding: 'utf8' });
  assert.match(out, /created .*ui-strings\.json/);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, UI_FILE), 'utf8')), EN);
  writeFileSync(join(dir, UI_FILE), JSON.stringify(german()));
  assert.equal(writeStringsTemplate(dir).created, false);
  assert.equal(JSON.parse(readFileSync(join(dir, UI_FILE), 'utf8')).arch_h, 'Architektur');
  const cs = withLang('cs');
  assert.match(execFileSync(process.execPath, [CLI, 'strings', cs], { encoding: 'utf8' }), /built-in/);
  assert.ok(!existsSync(join(cs, UI_FILE)));
});

test('init sets the language', () => {
  const dir = join(tempExample('webhook-retries'), 'new-spec');
  execFileSync(process.execPath, [CLI, 'init', dir, '--id', 'x', '--title', 'X', '--lang', 'de']);
  assert.equal(JSON.parse(readFileSync(join(dir, 'spec.json'), 'utf8')).lang, 'de');
});
