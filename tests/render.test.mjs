import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { renderSpec, splitFragment } from '../skills/feature-spec/scripts/lib/render.mjs';
import { EXAMPLES, EXAMPLE_NAMES, SKILL, tempExample } from './helpers.mjs';

test('rendering is deterministic', () => {
  for (const name of EXAMPLE_NAMES) {
    const a = renderSpec(join(EXAMPLES, name));
    const b = renderSpec(join(EXAMPLES, name));
    assert.ok(a.html, name);
    assert.equal(a.html, b.html, name);
  }
});

test('output is self-contained: no external scripts, styles or images', () => {
  for (const name of EXAMPLE_NAMES) {
    const { html } = renderSpec(join(EXAMPLES, name));
    assert.doesNotMatch(html, /<script[^>]+src=/i, name);
    assert.doesNotMatch(html, /<link[^>]+rel=["']?stylesheet/i, name);
    assert.doesNotMatch(html, /<img[^>]+src=["']https?:/i, name);
    assert.doesNotMatch(html, /\{\{[A-Z_]+\}\}/, `${name}: placeholder left`);
    assert.match(html, /^<!DOCTYPE html>/);
    assert.match(html, /<meta name="claude:search"/);
  }
});

test('embedded scripts parse', () => {
  for (const name of EXAMPLE_NAMES) {
    const { html } = renderSpec(join(EXAMPLES, name));
    const scripts = [...html.matchAll(/<script(?![^>]*application\/json)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    assert.ok(scripts.length >= 2);
    for (const src of scripts) assert.doesNotThrow(() => new vm.Script(src), name);
    const json = html.match(/<script type="application\/json" id="hfa-data">([\s\S]*?)<\/script>/)[1];
    const data = JSON.parse(json);
    assert.equal(data.spec.id, name);
  }
});

test('hostile text cannot break out of the data block or the title', () => {
  const dir = tempExample('webhook-retries', (s) => {
    s.title = '</title><script>alert(1)</script>';
    s.definition = '</script><script>alert(2)</script>';
  });
  const { html } = renderSpec(dir);
  assert.equal(html.match(/<script>alert/g), null);
  assert.ok(html.includes('&lt;/title&gt;'));
});

test('fragment scripts are split out and wrapped as functions', () => {
  const f = splitFragment('<style>a{}</style><p id="x"></p><script>root.getElementById("x").textContent = "</script" + ">";</script>');
  assert.equal(f.html, '<style>a{}</style><p id="x"></p>');
  assert.ok(f.js.includes('root.getElementById'));
  const { html } = renderSpec(join(EXAMPLES, 'price-import'));
  assert.ok(html.includes('HFA_FRAGMENT_JS["preview.html"]=function(root,host)'));
  assert.ok(html.includes('HFA_FRAGMENT_JS["visuals/margin-calculator.html"]'));
});

test('invalid spec is not rendered', () => {
  const dir = tempExample('webhook-retries', (s) => { s.capabilities[0].nodes.push('ghost'); });
  const r = renderSpec(dir);
  assert.equal(r.html, null);
  assert.ok(r.errors.length);
});

test('invalid JSON is reported with the file name', () => {
  const dir = tempExample('webhook-retries');
  writeFileSync(join(dir, 'spec.json'), '{ broken');
  assert.throws(() => renderSpec(dir), /invalid JSON/);
});

test('renderer assets carry no feature content', () => {
  const app = readFileSync(join(SKILL, 'assets', 'renderer', 'app.js'), 'utf8');
  for (const word of ['Orion', 'webhook', 'SKU']) assert.ok(!app.includes(word), word);
});

test('every language has the same UI string keys as English', () => {
  const all = JSON.parse(readFileSync(join(SKILL, 'assets', 'renderer', 'strings.json'), 'utf8'));
  const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${p}${k}.`) : [`${p}${k}`])).sort();
  for (const lang of Object.keys(all)) assert.deepEqual(keys(all[lang]), keys(all.en), lang);
  const pattern = new RegExp(JSON.parse(readFileSync(join(SKILL, 'assets', 'schema', 'spec.schema.json'), 'utf8')).properties.lang.pattern);
  for (const lang of Object.keys(all)) assert.match(lang, pattern, lang);
});

test('lang "cs" renders a Czech interface; default stays English', () => {
  const cs = renderSpec(join(EXAMPLES, 'rezervace-mistnosti')).html;
  assert.match(cs, /<html lang="cs">/);
  assert.match(cs, />Akceptační kritéria</);
  assert.ok(!cs.includes('{{t:'), 'unfilled placeholder');
  assert.ok(!/>(Acceptance criteria|Scenarios|Architecture)</.test(cs));
  const en = renderSpec(join(EXAMPLES, 'room-booking-conflicts')).html;
  assert.match(en, /<html lang="en">/);
  assert.match(en, />Acceptance criteria</);
});

test('a malformed lang is a validation error', () => {
  const dir = tempExample('webhook-retries');
  const p = join(dir, 'spec.json');
  writeFileSync(p, JSON.stringify({ ...JSON.parse(readFileSync(p, 'utf8')), lang: 'English' }));
  assert.equal(renderSpec(dir).html, null);
});

test('question options: one recommendation at most, reason only with it', () => {
  const dir = tempExample('rezervace-mistnosti', (s) => {
    s.questions[0].options = [{ label: 'A', recommended: true }, { label: 'B', recommended: true }, { label: 'C', reason: 'x.' }];
  });
  const r = renderSpec(dir);
  assert.equal(r.html, null);
  assert.ok(r.errors.some((e) => /more than one option is recommended/.test(e)));
});

test('question warnings: no "?", single option, old recommendation', () => {
  const dir = tempExample('room-booking-conflicts', (s) => {
    s.questions[1].text = 'Clash check timing';
    s.questions[1].options = ['On Save'];
    s.questions[2].recommendation = 'Book free weeks only.';
  });
  const w = renderSpec(dir).warnings.join('\n');
  assert.match(w, /Q-2: ask a question/);
  assert.match(w, /Q-2: a single option is not a choice/);
  assert.match(w, /Q-3: free-text "recommendation"/);
});

test('a reason that repeats the impact is a warning', () => {
  const dir = tempExample('rezervace-mistnosti', (s) => {
    s.questions[0].options[0].reason = 'Dialog je jednodušší a nabízí méně možností.';
  });
  assert.match(renderSpec(dir).warnings.join('\n'), /reason repeats the impact/);
});

test('old scenario alternatives still render and get a move hint', () => {
  const dir = tempExample('price-import', (s) => {
    const q = s.questions.find((x) => x.id === 'Q-2');
    s.scenarios.find((x) => x.id === 'S-4').alternatives = q.options.map((o, i) => ({ id: `a${i}`, label: o.label, expected: o.expected }));
    delete q.options;
  });
  const r = renderSpec(dir);
  assert.ok(r.html);
  assert.match(r.warnings.join('\n'), /S-4: "alternatives" repeat question Q-2; move "expected" and "visual" onto its options/);
});

test('an option visual is validated like a scenario visual', () => {
  const dir = tempExample('rezervace-mistnosti', (s) => { s.questions.find((q) => q.id === 'Q-3').options[0].visual = { kind: 'timeline' }; });
  const r = renderSpec(dir);
  assert.equal(r.html, null);
  assert.ok(r.errors.some((e) => e.startsWith('question Q-3.options[0].visual')));
});

test('status marks are inline icons, not "?" or "!" text', () => {
  const html = renderSpec(join(EXAMPLES, 'rezervace-mistnosti')).html;
  assert.match(html, /circle cx="12" cy="12" r="10"/);
  const app = readFileSync(join(SKILL, 'assets', 'renderer', 'app.js'), 'utf8');
  assert.doesNotMatch(app, /flag\('\?', [^)]*\) : ''\}<\/button>.*\? \$\{esc/);
  assert.doesNotMatch(app, />\?<\/text>/);
  assert.doesNotMatch(app, /class="q-text">\? /);
});
