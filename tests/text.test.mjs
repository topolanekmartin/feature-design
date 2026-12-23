import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkText, normalizeText } from '../skills/feature-spec/scripts/lib/text.mjs';
import { validateSpec } from '../skills/feature-spec/scripts/lib/validate.mjs';
import { buildHandoff } from '../skills/feature-spec/scripts/lib/handoff.mjs';
import { renderSpec } from '../skills/feature-spec/scripts/lib/render.mjs';
import { EXAMPLE_NAMES, loadExample, tempExample } from './helpers.mjs';

const criterion = (extra = {}) => ({ id: 'AC-1', name: 'Player lives', definition: ['The player has 3 lives.'], status: 'confirmed', ...extra });
const scenario = (extra = {}) => ({ id: 'S-1', title: 'First hit', kind: 'normal', status: 'confirmed', criteria: ['AC-1'], preconditions: ['The player has 3 lives.'], steps: ['The player touches an enemy.'], expected: ['The player loses 1 life.'], ...extra });
const specWith = (criteria, scenarios = [scenario()]) => ({ $schema: 'https://x/feature-design/schema', version: 1, id: 'x', title: 'X', definition: 'X.', criteria, scenarios });

test('an old spec is converted without a change of its words', () => {
  const old = specWith(
    [{ id: 'AC-1', text: 'Save fails with 409. Nothing is stored.', status: 'confirmed', nodes: [] }],
    [{ id: 'S-1', title: 'T', kind: 'normal', status: 'open', criteria: ['AC-1'], given: 'A. B.', when: 'C.', then: null, alternatives: [{ id: 'a', label: 'A', then: 'D.' }] }],
  );
  const before = structuredClone(old);
  const { spec, legacy } = normalizeText(old);
  assert.deepEqual(old, before, 'the input stays the same');
  assert.deepEqual(legacy, ['AC-1', 'S-1']);
  assert.deepEqual(spec.criteria[0].definition, ['Save fails with 409. Nothing is stored.']);
  assert.deepEqual(spec.scenarios[0].preconditions, ['A. B.']);
  assert.equal(spec.scenarios[0].expected, null);
  assert.deepEqual(spec.scenarios[0].alternatives[0].expected, ['D.']);
  const r = validateSpec(old);
  assert.deepEqual(r.errors, []);
  assert.equal(r.warnings.filter((w) => w.includes('old text format')).length, 1);
  assert.equal(r.derived.marker['AC-1'], '');
  assert.ok(r.derived.unresolved.includes('S-1'));
  assert.match(buildHandoff(old), /\? not decided/);
});

test('an old spec renders', () => {
  const dir = tempExample('webhook-retries', (s) => {
    s.criteria = s.criteria.map(({ name, value, definition, ...c }) => ({ ...c, text: definition.join(' ') }));
    s.scenarios = s.scenarios.map(({ preconditions, steps, actual, expected, ...x }) => ({ ...x, given: preconditions.join(' '), when: steps.join(' '), then: expected && expected.join(' ') }));
  });
  assert.ok(renderSpec(dir).html);
});

test('missing parts are errors', () => {
  const errors = (c, s) => validateSpec(specWith([c], [s])).errors.join('\n');
  assert.equal(errors(criterion(), scenario()), '');
  assert.match(errors({ id: 'AC-1', name: 'Lives', status: 'confirmed' }, scenario()), /AC-1: missing "definition"/);
  assert.match(errors({ id: 'AC-1', definition: ['X.'], status: 'confirmed' }, scenario()), /AC-1: missing "name"/);
  assert.match(errors(criterion({ definition: [] }), scenario()), /at least 1 item/);
  assert.match(errors(criterion(), scenario({ steps: undefined })), /steps/);
  assert.match(errors(criterion(), scenario({ expected: undefined })), /expected/);
  assert.match(errors(criterion(), scenario({ expected: null })), /status must be "open"/);
  assert.match(errors(criterion(), scenario({ alternatives: [{ id: 'a', label: 'A' }] })), /alternatives\.a: missing "expected"/);
});

test('"actual" is optional', () => {
  assert.deepEqual(validateSpec(specWith([criterion()], [scenario({ actual: ['Nothing happens.'] })])).errors, []);
});

test('text advice: long and equal names, long and joined sentences, lost value', () => {
  const advice = (c, s) => checkText(specWith(c, s)).join('\n');
  assert.equal(advice([criterion({ value: '3 lives' })]), '');
  assert.match(advice([criterion({ name: 'The player always starts the game with three lives' })]), /name has 9 words/);
  assert.match(advice([criterion(), criterion({ id: 'AC-2', name: 'player lives' })]), /same name as criterion AC-1/);
  assert.match(advice([criterion({ value: '1.5 s' })]), /value "1\.5 s" is not in the definition/);
  assert.match(advice([criterion({ definition: ['The player has 3 lives. The player blinks.'] })]), /more than one sentence/);
  assert.match(advice([criterion()], [scenario({ expected: [`The player ${'very '.repeat(16)}slowly stops.`] })]), /scenario S-1\.expected: .* words/);
});

test('text advice accepts decimals, times, abbreviations and quoted messages', () => {
  const definition = ['Nezranitelnost trvá 1,5 s.', 'Orion je volný 14:00–15:00.', 'Formulář hlásí „Uložení se nepovedlo. Zkus to znovu.“', 'Attempts run at 0, +1 m and +6 m.', 'Version 1.2.3 starts v3.0 Beta.'];
  assert.deepEqual(checkText(specWith([criterion({ definition })])), []);
});

test('text advice never blocks rendering', () => {
  const dir = tempExample('webhook-retries', (s) => { s.criteria[0].name = 'A name that has many more words than the reader needs'; });
  const r = renderSpec(dir);
  assert.ok(r.html);
  assert.ok(r.warnings.some((w) => w.includes('AC-1: name has')));
});

test('the "change" visual is checked', () => {
  const errors = (item) => validateSpec(specWith([criterion()], [scenario({ visual: { kind: 'change', items: [item] } })])).errors;
  assert.deepEqual(errors({ label: 'Lives', from: 3, to: 2, max: 3 }), []);
  assert.deepEqual(errors({ label: 'State', from: 'draft', to: 'sent', tone: 'new' }), []);
  assert.equal(errors({ label: 'Lives', from: 3 }).length, 1);
  assert.equal(errors({ label: 'Lives', from: 4, to: 2, max: 3 }).length, 1);
  assert.equal(errors({ label: 'Rows', from: 1, to: 2, max: 5000 }).length, 1);
  assert.equal(errors(null).length, 1);
});

test('examples follow the writing rules', () => {
  for (const name of EXAMPLE_NAMES) {
    const spec = loadExample(name);
    assert.deepEqual(checkText(spec), [], name);
    assert.deepEqual(normalizeText(spec).legacy, [], name);
  }
});

test('the handoff has the name, the value and the complete definition', () => {
  const md = buildHandoff(loadExample('webhook-retries'), { capabilityId: 'C1' });
  assert.match(md, /\*\*AC-1\*\* Retry schedule — 6 retries\n  - A failed delivery is retried 6 times\.\n  - The delays are 1 m, 5 m/);
  assert.match(md, /- Actual behavior\n\s+- The dispatcher makes 1 attempt\./);
});
