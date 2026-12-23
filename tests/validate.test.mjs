import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { validateSpec } from '../skills/feature-spec/scripts/lib/validate.mjs';
import { validateSchema } from '../skills/feature-spec/scripts/lib/schema.mjs';
import { EXAMPLES, EXAMPLE_NAMES, loadExample } from './helpers.mjs';

const clone = (o) => structuredClone(o);

test('every example is valid', () => {
  for (const name of EXAMPLE_NAMES) {
    const { errors } = validateSpec(loadExample(name), { dir: join(EXAMPLES, name) });
    assert.deepEqual(errors, [], name);
  }
});

test('schema subset: type, enum, pattern, required, additionalProperties', () => {
  const schema = { type: 'object', required: ['a'], additionalProperties: false, properties: { a: { enum: ['x'] }, b: { type: 'string', pattern: '^b' } } };
  assert.deepEqual(validateSchema(schema, { a: 'x', b: 'bb' }), []);
  const errs = validateSchema(schema, { b: 'c', z: 1 });
  assert.equal(errs.length, 3);
});

test('unknown references are errors', () => {
  const s = clone(loadExample('room-booking-conflicts'));
  s.capabilities[0].nodes.push('ghost-node');
  s.scenarios[0].criteria.push('AC-99');
  s.questions[0].affects.push('nothing-here');
  const { errors } = validateSpec(s);
  assert.ok(errors.some((e) => e.includes('ghost-node')));
  assert.ok(errors.some((e) => e.includes('AC-99')));
  assert.ok(errors.some((e) => e.includes('nothing-here')));
});

test('duplicate ids are errors', () => {
  const s = clone(loadExample('webhook-retries'));
  s.criteria.push({ ...s.criteria[0] });
  assert.ok(validateSpec(s).errors.some((e) => e.includes('duplicate criterion id "AC-1"')));
});

test('expected:null requires status open', () => {
  const s = clone(loadExample('webhook-retries'));
  s.scenarios[0].expected = null;
  assert.ok(validateSpec(s).errors.some((e) => e.includes('S-1') && e.includes('open')));
});

test('a capability claim without a shared node is not coverage', () => {
  const s = clone(loadExample('room-booking-conflicts'));
  // C1 claims AC-2, which lives only in conflict-banner (a node of C2 and C3).
  s.capabilities[0].criteria.push('AC-2');
  const { warnings, derived } = validateSpec(s);
  assert.deepEqual(derived.claimed['AC-2'], ['C1', 'C2']);
  assert.deepEqual(derived.coverage['AC-2'], ['C2']);
  assert.ok(warnings.some((w) => w.includes('AC-2') && w.includes('capability C1 claims it')));
});

test('markers: ! for confirmed without coverage, ? for open or questioned', () => {
  const { derived } = validateSpec(loadExample('room-booking-conflicts'));
  assert.equal(derived.marker['AC-7'], '!');
  assert.equal(derived.marker['AC-6'], '?');
  assert.equal(derived.marker['AC-4'], '?'); // Q-1 affects it
  assert.equal(derived.marker['AC-1'], '');
  assert.ok(derived.unresolved.includes('S-5'));
  assert.ok(!derived.unresolved.includes('S-1'));
});

test('without capabilities there is no ! marker', () => {
  const s = clone(loadExample('room-booking-conflicts'));
  delete s.capabilities;
  for (const d of s.discovery) delete d.capabilities;
  for (const n of s.architecture.nodes) delete n.impl?.capabilities;
  const { derived, errors } = validateSpec(s);
  assert.deepEqual(errors, []);
  assert.equal(derived.marker['AC-7'], '');
});

test('visual shapes are checked', () => {
  const s = clone(loadExample('webhook-retries'));
  s.scenarios[1].visual.cells = [['✓']];
  s.scenarios[2].visual.transitions.push({ from: 'closed', to: 'nowhere' });
  s.scenarios[0].visual.messages.push({ from: 'Nobody', to: 'Dispatcher', label: 'x' });
  const { errors } = validateSpec(s);
  assert.ok(errors.some((e) => e.includes('rows × cols')));
  assert.ok(errors.some((e) => e.includes('unknown state')));
  assert.ok(errors.some((e) => e.includes('unknown actor')));
});

test('missing fragment files are errors when dir is given', () => {
  const s = clone(loadExample('price-import'));
  s.preview.file = 'missing.html';
  const { errors } = validateSpec(s, { dir: join(EXAMPLES, 'price-import') });
  assert.ok(errors.some((e) => e.includes('missing.html')));
});

test('minimal spec is valid', () => {
  const { errors } = validateSpec({ $schema: 'https://x/feature-design/schema', version: 1, id: 'csv-export', title: 'CSV export', definition: 'Export.' });
  assert.deepEqual(errors, []);
});
