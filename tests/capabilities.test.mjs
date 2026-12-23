import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { validateSpec } from '../skills/feature-spec/scripts/lib/validate.mjs';
import { renderSpec } from '../skills/feature-spec/scripts/lib/render.mjs';
import { buildHandoff } from '../skills/feature-spec/scripts/lib/handoff.mjs';
import { loadUiStrings, UI_FILE } from '../skills/feature-spec/scripts/lib/strings.mjs';
import { EXAMPLES, FIXTURES, SKILL, loadExample, loadFixture, tempExample } from './helpers.mjs';
import { runPage } from './page.mjs';

const CLI = join(SKILL, 'scripts', 'hfa.mjs');
const EN = JSON.parse(readFileSync(join(SKILL, 'assets', 'renderer', 'strings.json'), 'utf8')).en;
const about = (list, re) => list.filter((x) => re.test(x));

/** The spec as it was written before capabilities: "modules" and "module". */
function toOldFormat(spec) {
  const { capabilities, ...rest } = structuredClone(spec);
  const old = { ...rest, modules: capabilities };
  for (const n of old.architecture.nodes) {
    if (!n.impl?.capabilities) continue;
    n.impl.modules = n.impl.capabilities.map(({ capability, ...m }) => ({ module: capability, ...m }));
    delete n.impl.capabilities;
  }
  for (const d of old.discovery || []) {
    if (d.capabilities) { d.modules = d.capabilities; delete d.capabilities; }
  }
  return old;
}

/* ---------- the three cases ---------- */

test('a feature with no split: valid, no warning about it, no switch on the page', () => {
  const spec = loadExample('price-import');
  assert.equal(spec.capabilities, undefined);
  const { errors, warnings } = validateSpec(spec, { dir: join(EXAMPLES, 'price-import') });
  assert.deepEqual(errors, []);
  assert.deepEqual(about(warnings, /capabilit|split|whole/i), []);

  const page = runPage(renderSpec(join(EXAMPLES, 'price-import')).html);
  assert.equal(page.el('capability').hidden, true);
  assert.equal(page.el('capability').innerHTML, '');
  assert.doesNotMatch(page.text(), /data-cap=|Entire feature|Capabilit/);
  // The rest of the context bar still works.
  assert.equal(page.el('context').hidden, false);
  page.setOnlyOpen(true);
  assert.match(page.el('ac-list').innerHTML, /No unspecified criteria/);
  assert.match(page.el('sc-list').innerHTML, /Unknown SKU/);
  assert.doesNotMatch(page.el('sc-list').innerHTML, /Two changed prices/);
});

test('an empty capability list is the same as none', () => {
  const dir = tempExample('price-import', (s) => { s.capabilities = []; });
  const r = renderSpec(dir);
  assert.deepEqual(about(r.warnings, /capabilit/i), []);
  assert.equal(runPage(r.html).el('capability').hidden, true);
});

test('independent capabilities: the switch selects one and highlights its parts', () => {
  const dir = join(FIXTURES, 'voice-assistant');
  const { errors, warnings, derived } = validateSpec(loadFixture('voice-assistant'), { dir });
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);
  assert.deepEqual(derived.capabilitiesByNode.microphone, ['C1', 'C2'], 'a component can serve two capabilities');

  const page = runPage(renderSpec(dir).html);
  const buttons = [...page.el('capability').innerHTML.matchAll(/aria-pressed="(\w+)" data-cap="(\w+)"[^>]*>([^<]+)</g)].map((m) => m.slice(1));
  assert.deepEqual(buttons, [['true', 'all', 'Entire feature'], ['false', 'C1', 'Meeting transcription'], ['false', 'C2', 'Voice control of the app']]);
  assert.equal(page.el('capability').hidden, false);
  assert.doesNotMatch(page.el('ac-list').innerHTML, /class="ac (in|dim)"/);

  page.click({ cap: 'C2' });
  assert.match(page.el('capability').innerHTML, /aria-pressed="true" data-cap="C2"/);
  const ac = (id) => page.el('ac-list').innerHTML.match(new RegExp(`class="ac( in| dim)?" id="${id}"`))[1];
  assert.equal(ac('ac-1'), ' dim');
  assert.equal(ac('ac-3'), ' in');
  const arch = page.el('arch').innerHTML;
  assert.match(arch, /class="node in[^"]*" data-node="command-router"/);
  assert.match(arch, /class="node in[^"]*" data-node="microphone"/);
  assert.match(arch, /class="node dim" data-node="meeting-transcript"/);
  assert.match(page.el('sc-list').innerHTML, /data-sc="S-1" aria-current="true" class="dim"/);
  assert.match(page.el('sources').innerHTML, /class="source dim"><h3>Otter\.ai/);

  page.click({ cap: 'all' });
  assert.doesNotMatch(page.el('arch').innerHTML, /class="node[^"]* (in|dim)/);
});

test('capabilities delivered one after another: "uses" and a view for each step', () => {
  for (const name of ['room-booking-conflicts', 'rezervace-mistnosti', 'webhook-retries', 'predani-smeny']) {
    const spec = loadExample(name);
    const { errors, warnings, derived } = validateSpec(spec, { dir: join(EXAMPLES, name) });
    assert.deepEqual(errors, [], name);
    assert.deepEqual(about(warnings, /capabilit/).filter((w) => !/AC-7: confirmed, but no capability delivers it/.test(w)), [], name);
    assert.ok(spec.capabilities.slice(1).every((c) => c.uses?.length), `${name}: later capabilities name what they build on`);
    for (const c of spec.capabilities) {
      assert.ok(c.value, `${name} ${c.id}: value`);
      assert.ok(c.criteria.length, `${name} ${c.id}: own criteria`);
      for (const ac of c.criteria) assert.deepEqual(derived.coverage[ac], [c.id], `${name} ${ac}: one capability delivers it`);
    }
  }
  const { views } = validateSpec(loadExample('room-booking-conflicts')).derived;
  const added = (ctx) => views['n:booking-service'][ctx].diff.filter((r) => r.k === 'add').map((r) => r.s.map((s) => s.t).join('')).join('\n');
  assert.ok(added('C1').includes('ConflictError') && !added('C1').includes('findConflicts'));
  assert.ok(added('C2').includes('findConflicts') && !added('C2').includes('freeSlotsNear') && !added('C2').includes('ConflictError'));
  assert.ok(added('C3').includes('freeSlotsNear') && !added('C3').includes('async findConflicts'));
});

test('the Czech page says Funkcionalita and has no "modul"', () => {
  const html = renderSpec(join(EXAMPLES, 'rezervace-mistnosti')).html;
  const page = runPage(html);
  assert.match(html, /aria-label="Funkcionalita"/);
  assert.match(page.el('capability').innerHTML, />Celá feature</);
  page.click({ cap: 'C1' });
  page.click({ ac: 'AC-3' });
  assert.match(page.el('ac-list').innerHTML, /<dt>Funkcionality<\/dt><dd>Rezervace bez kolizí<\/dd>/);
  page.click({ node: 'conflict-banner' });
  assert.match(page.el('detail').innerHTML, /Tato funkcionalita prvek nemění\. Dodává ho: Varování před uložením, Návrh volných časů\./);
  const visible = `${html.replace(/<script[\s\S]*?<\/script>/g, '')}\n${page.text()}`;
  assert.doesNotMatch(visible, /modul/i);
  const strings = JSON.stringify(JSON.parse(html.match(/id="hfa-data">([\s\S]*?)<\/script>/)[1]).t);
  assert.doesNotMatch(strings, /modul/i);
});

/* ---------- old specs ---------- */

test('an old spec with "modules" gives the same result, with one conversion warning', () => {
  for (const name of ['webhook-retries', 'room-booking-conflicts']) {
    const current = validateSpec(loadExample(name));
    const old = validateSpec(toOldFormat(loadExample(name)));
    assert.deepEqual(old.errors, [], name);
    assert.deepEqual(old.derived, current.derived, name);
    assert.deepEqual(old.spec, current.spec, name);
    const hint = about(old.warnings, /old format "modules"/);
    assert.equal(hint.length, 1, name);
    assert.match(hint[0], /top level.*rename "modules" to "capabilities", and "module" to "capability" inside "impl"/);
    assert.deepEqual(old.warnings.filter((w) => w !== hint[0]), current.warnings, name);
  }
});

test('an old spec still renders, and its page works like the current one', () => {
  const dir = tempExample('webhook-retries', (s) => { Object.assign(s, toOldFormat(s)); delete s.capabilities; });
  assert.ok(JSON.parse(readFileSync(join(dir, 'spec.json'), 'utf8')).modules, 'the file on disk is in the old format');
  const r = renderSpec(dir);
  assert.ok(r.html);
  assert.equal(about(r.warnings, /old format "modules"/).length, 1);
  const page = runPage(r.html);
  assert.match(page.el('capability').innerHTML, /data-cap="C1"[^>]*>Retries with backoff</);
  page.click({ cap: 'C2' });
  assert.match(page.el('arch').innerHTML, /class="node dim" data-node="attempts-table"/);
  assert.equal(buildHandoff(toOldFormat(loadExample('webhook-retries'))), buildHandoff(loadExample('webhook-retries')));
});

test('an old spec with an empty "modules" list gets no conversion warning', () => {
  const s = loadExample('price-import');
  delete s.capabilities;
  const { errors, warnings } = validateSpec({ ...s, modules: [] });
  assert.deepEqual(errors, []);
  assert.deepEqual(about(warnings, /old format "modules"/), []);
});

test('a spec written with ids M1, M2 keeps them', () => {
  const old = toOldFormat(loadExample('webhook-retries'));
  const text = JSON.stringify(old).replaceAll('"C1"', '"M1"').replaceAll('"C2"', '"M2"');
  const { errors, derived } = validateSpec(JSON.parse(text));
  assert.deepEqual(errors, []);
  assert.deepEqual(derived.coverage['AC-4'], ['M2']);
});

test('"modules" together with "capabilities" is an error, in every place', () => {
  const s = loadExample('webhook-retries');
  s.modules = [];
  s.architecture.nodes.find((n) => n.id === 'dispatcher').impl.modules = [];
  s.discovery[0].modules = ['C1'];
  const { errors } = validateSpec(s);
  assert.deepEqual(errors, [
    'top level: has "modules" and "capabilities"; keep "capabilities" only',
    'node dispatcher.impl: has "modules" and "capabilities"; keep "capabilities" only',
    'discovery "Stripe webhooks": has "modules" and "capabilities"; keep "capabilities" only',
  ]);
  assert.equal(renderSpec(tempExample('webhook-retries', (x) => { x.modules = []; })).html, null);
});

test('the value of the selected capability is one line with the switch; nothing else shows it', () => {
  const dir = tempExample('room-booking-conflicts', (s) => { delete s.capabilities[2].value; });
  const page = runPage(renderSpec(dir).html);
  const line = page.el('capability-value');
  assert.equal(line.hidden, true, 'entire feature');
  assert.equal(line.textContent, '');
  assert.match(page.el('capability').innerHTML, /data-cap="C2" title="Staff see the clash before they save\."/);
  assert.doesNotMatch(page.el('capability').innerHTML, /data-cap="(all|C3)" title=/);
  page.click({ cap: 'C2' });
  assert.equal(line.hidden, false);
  assert.equal(line.textContent, 'Staff see the clash before they save.');
  page.click({ cap: 'C3' });
  assert.equal(line.hidden, true, 'a capability with no value');
  assert.equal(line.textContent, '');
  page.click({ cap: 'C1' });
  assert.equal(line.textContent, 'Two bookings of one room never overlap.');
  page.click({ cap: 'all' });
  assert.equal(line.hidden, true);
  assert.equal(runPage(renderSpec(join(EXAMPLES, 'price-import')).html).el('capability-value').hidden, true);
});

/* ---------- validator ---------- */

test('a long value or one with two sentences is a warning', () => {
  const check = (value) => {
    const s = loadExample('webhook-retries');
    s.capabilities[0].value = value;
    return about(validateSpec(s).warnings, /capability C1: value/);
  };
  assert.deepEqual(check('Short failures recover with no manual resend.'), []);
  assert.deepEqual(check('One two three four five six seven eight nine ten.'), []);
  assert.deepEqual(check('One two three four five six seven eight nine ten eleven.'), ['capability C1: value has 11 words; say in one short sentence what stays usable (up to 10 words). The reader sees it']);
  assert.match(check('Failures recover. Nobody resends.')[0], /value holds more than one sentence; say in one short sentence what stays usable/);
});

test('"uses": unknown id, itself and a circle are errors', () => {
  const withUses = (uses) => {
    const s = loadExample('room-booking-conflicts');
    s.capabilities.forEach((c, i) => { if (uses[i]) c.uses = uses[i]; else delete c.uses; });
    return validateSpec(s).errors;
  };
  assert.deepEqual(withUses([null, ['C1'], ['C1', 'C2']]), []);
  assert.deepEqual(withUses([['C9']]), ['capability C1.uses: unknown capability "C9"']);
  assert.deepEqual(withUses([['C1']]), ['capability C1.uses: a capability cannot use itself']);
  const circle = withUses([['C3'], ['C1'], ['C2']]);
  assert.equal(circle.length, 1);
  assert.match(circle[0], /^capability C1\.uses: circle C1 → C3 → C2 → C1;/);
});

test('exactly one capability is a warning; two or none are not', () => {
  const s = loadExample('webhook-retries');
  const one = structuredClone(s);
  one.capabilities = [{ ...one.capabilities[0], nodes: [...new Set(one.capabilities.flatMap((c) => c.nodes))], criteria: one.capabilities.flatMap((c) => c.criteria) }];
  for (const n of one.architecture.nodes) delete n.impl?.capabilities;
  for (const d of one.discovery) d.capabilities = ['C1'];
  const w = validateSpec(one);
  assert.deepEqual(w.errors, []);
  assert.deepEqual(about(w.warnings, /one capability/), ['capability C1: one capability is the whole feature; remove it or leave the feature whole']);
  assert.deepEqual(about(validateSpec(s).warnings, /one capability/), []);
});

test('a capability without its own criteria is a warning', () => {
  const s = loadFixture('voice-assistant');
  s.capabilities[1].criteria = [];
  const { warnings } = validateSpec(s);
  assert.ok(warnings.some((w) => w.startsWith('capability C2: has no acceptance criteria of its own; a part without them is an implementation step')));
  assert.ok(!warnings.some((w) => w.startsWith('capability C1: has no acceptance criteria')));
});

test('a criterion that two capabilities deliver is a warning; the gap logic stays', () => {
  const s = loadFixture('voice-assistant');
  s.capabilities[1].criteria.push('AC-1'); // AC-1 lives in transcribe-api, a node of both
  s.criteria.push({ id: 'AC-5', name: 'Audit of commands', definition: ['Each command is logged.'], status: 'confirmed', nodes: ['command-router'] });
  const { warnings, derived } = validateSpec(s);
  assert.deepEqual(derived.coverage['AC-1'], ['C1', 'C2']);
  assert.ok(warnings.some((w) => w.startsWith('criterion AC-1: capabilities C1, C2 all claim it.') && w.includes('implementation steps of one capability')));
  assert.equal(derived.marker['AC-1'], '');
  assert.equal(derived.marker['AC-5'], '!');
  assert.ok(warnings.some((w) => w === 'criterion AC-5: confirmed, but no capability delivers it (shown as "!")'));
  assert.ok(!warnings.some((w) => /criterion AC-3: capabilities/.test(w)));
});

/* ---------- interface text of existing translations ---------- */

test('ui-strings.json with the old keys and the old placeholder still works, with no warning', () => {
  const dir = tempExample('webhook-retries', (s) => { s.lang = 'de'; });
  const { capability_aria, other_capability, capabilities, no_capability, ...rest } = structuredClone(EN);
  const old = { ...rest, module_aria: 'Liefermodul', other_module: 'Dieses Modul ändert es nicht. Geliefert von: {modules}.', modules: 'Module', no_module: 'Kein Modul' };
  writeFileSync(join(dir, UI_FILE), JSON.stringify(old));
  const { t, warnings } = loadUiStrings('de', dir);
  assert.deepEqual(warnings, []);
  assert.equal(t.capability_aria, 'Liefermodul');
  assert.equal(t.other_capability, 'Dieses Modul ändert es nicht. Geliefert von: {capabilities}.');
  assert.equal(t.capabilities, 'Module');
  assert.equal(t.no_capability, 'Kein Modul');
  assert.equal(t.module_aria, undefined);

  const r = renderSpec(dir);
  assert.match(r.html, /aria-label="Liefermodul"/);
  assert.deepEqual(about(r.warnings, /ui-strings/), []);
  const page = runPage(r.html);
  page.click({ cap: 'C1' });
  page.click({ node: 'endpoint-health' });
  assert.match(page.el('detail').innerHTML, /Dieses Modul ändert es nicht\. Geliefert von: Pause of failing endpoints\./);
});

test('a new key wins over its old name; a broken old placeholder still falls back', () => {
  const dir = tempExample('webhook-retries', (s) => { s.lang = 'de'; });
  writeFileSync(join(dir, UI_FILE), JSON.stringify({ ...structuredClone(EN), capabilities: 'Funktionen', modules: 'Module', other_capability: undefined, other_module: 'Geliefert von anderen.' }));
  const { t, warnings } = loadUiStrings('de', dir);
  assert.equal(t.capabilities, 'Funktionen');
  assert.equal(t.other_capability, EN.other_capability);
  assert.deepEqual(warnings, [`${UI_FILE}: "other_capability" must keep the placeholders {capabilities}; English is used`]);
});

/* ---------- handoff ---------- */

test('handoff --capability and the old --module give the same capability', () => {
  const dir = join(EXAMPLES, 'room-booking-conflicts');
  const run = (...args) => execFileSync(process.execPath, [CLI, 'handoff', dir, ...args], { encoding: 'utf8' });
  const md = run('--capability', 'C2');
  assert.match(md, /^## Capability C2: Clash warning before save$/m);
  assert.match(md, /^Value on its own: Staff see the clash before they save\.$/m);
  assert.match(md, /^Builds on: C1 Clash-free bookings\. Deliver it first\.$/m);
  assert.doesNotMatch(md, /## Capability C1|## Capability C3/);
  assert.equal(run('--module', 'C2'), md);
  assert.match(run(), /## Capability C1: Clash-free bookings[\s\S]*## Capability C3: Free slot suggestions/);
  const bad = spawnSync(process.execPath, [CLI, 'handoff', dir, '--capability', 'C9'], { encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /unknown capability "C9"/);
});

test('a capability without "value" and "uses" prints neither line', () => {
  const s = loadExample('webhook-retries');
  for (const c of s.capabilities) { delete c.value; delete c.uses; }
  assert.doesNotMatch(buildHandoff(s), /Value on its own|Builds on/);
});

test('init writes no capability list: a new feature starts whole', () => {
  const dir = join(tempExample('price-import'), 'new-spec');
  execFileSync(process.execPath, [CLI, 'init', dir, '--id', 'x', '--title', 'X']);
  const spec = JSON.parse(readFileSync(join(dir, 'spec.json'), 'utf8'));
  assert.equal(spec.capabilities, undefined);
  assert.equal(spec.modules, undefined);
});
