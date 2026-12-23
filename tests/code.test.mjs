import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildViews, diffLines, firstLineNotInSource, parseMarked, rowsToText } from '../skills/feature-spec/scripts/lib/code.mjs';
import { validateSpec } from '../skills/feature-spec/scripts/lib/validate.mjs';
import { buildHandoff } from '../skills/feature-spec/scripts/lib/handoff.mjs';
import { renderSpec } from '../skills/feature-spec/scripts/lib/render.mjs';
import { EXAMPLES, EXAMPLE_NAMES, SKILL, loadExample, tempExample } from './helpers.mjs';

const kinds = (rows) => rows.map((r) => r.k || ' ').map((k) => k[0]).join('');
const node = (id, extra = {}) => ({ id, name: id, cluster: 'c', change: 'modified', ...extra });
const specWith = (nodes, more = {}) => ({
  $schema: 'https://x/feature-design/schema', version: 1, id: 'x', title: 'X', definition: 'X.',
  architecture: { clusters: [{ id: 'c', name: 'C' }], nodes, edges: [] }, ...more,
});
const targets = (rows) => rows.flatMap((r) => r.s).filter((s) => s.l).map((s) => [s.t, s.l]);

test('diff: added, removed and changed lines', () => {
  assert.equal(kinds(diffLines('a\nb\nc', 'a\nb\nc')), '   ');
  assert.equal(kinds(diffLines('a\nc', 'a\nb\nc')), ' a ');
  assert.equal(kinds(diffLines('a\nb\nc', 'a\nc')), ' d ');
  const rows = diffLines('<Button onClick={save}>', '<Button disabled onClick={save}>');
  assert.equal(kinds(rows), 'da');
  assert.equal(rows[1].t.slice(...rows[1].m), 'disabled ');
  assert.equal(rows[0].m, undefined, 'nothing was removed from the line');
});

test('diff: both sides can be restored from the rows', () => {
  const a = 'x\n\ny\nz\nz', b = 'q\nx\nz\n\nz\ny';
  const rows = diffLines(a, b);
  assert.equal(rows.filter((r) => r.k !== 'add').map((r) => r.t).join('\n'), a);
  assert.equal(rows.filter((r) => r.k !== 'del').map((r) => r.t).join('\n'), b);
});

test('old line markers still render, with or without a space', () => {
  assert.equal(parseMarked('a\nb - c'), null);
  const m = parseMarked('func a() {\n+\tif x {\n+ \ty()\n~\tz()\n}');
  assert.equal(m.code, 'func a() {\n\tif x {\n\ty()\n\tz()\n}');
  const { views, warnings } = buildViews(specWith([node('n', { impl: { code: 'a\n+ b' } })]));
  assert.equal(rowsToText(views['n:n'].all.diff, true), ' a\n+b');
  assert.ok(warnings.some((w) => w.includes('old format')));
});

test('links: only to content, never to itself, comments or strings', () => {
  const spec = specWith([
    node('a', { name: 'Alpha', impl: { lang: 'ts', code: 'Alpha(beta, "beta", gamma) // beta\nsvc.beta()' } }),
    node('b', { name: 'Service', impl: { lang: 'ts', code: 'run()' } }),
  ], { symbols: [
    { id: 'beta', name: 'beta', kind: 'function', status: 'proposed', code: 'return beta(gamma)' },
    { id: 'gamma', name: 'gamma', kind: 'function', status: 'proposed', signature: 'gamma()' },
    { id: 'svc', name: 'svc', kind: 'service', status: 'modified', node: 'b' },
  ] });
  const { views, warnings } = buildViews(spec);
  assert.deepEqual(targets(views['n:a'].all.code), [['beta', 's:beta'], ['svc', 'n:b'], ['beta', 's:beta']]);
  assert.deepEqual(targets(views['s:beta'].all.code), [], 'recursion is not a link');
  assert.ok(warnings.some((w) => w.includes('symbol gamma') && w.includes('not a link')));
});

test('links: block comments over several lines, hash comments, member names such as "constructor"', () => {
  const symbols = [{ id: 'b', name: 'beta', kind: 'function', status: 'proposed', code: 'x' }];
  const of = (lang, code) => targets(buildViews(specWith([node('a', { impl: { lang, code } })], { symbols })).views['n:a'].all.code).length;
  assert.equal(of('ts', '/* beta\nbeta */ beta\nconstructor toString'), 1);
  assert.equal(of('gd', 'beta() # beta'), 1);
  assert.equal(of('sql', 'SELECT beta -- beta'), 1);
});

test('every link in every example opens something', () => {
  for (const name of EXAMPLE_NAMES) {
    const { derived } = validateSpec(loadExample(name));
    for (const [key, views] of Object.entries(derived.views)) {
      for (const v of Object.values(views)) {
        for (const [text, l] of targets(Array.isArray(v) ? v : [...v.code, ...(v.diff || [])])) {
          assert.ok(derived.views[l], `${name} ${key}: ${text} → ${l}`);
          assert.notEqual(l, key);
        }
      }
    }
  }
});

test('the source check accepts omitted code and other whitespace', () => {
  const src = 'class A {\n  one() {}\n\n  two() {}\n  three() {}\n}\n';
  assert.equal(firstLineNotInSource('class A {\n\tone() {}\n\t// …\n\tthree() {}\n}', src), null);
  assert.equal(firstLineNotInSource('class A {\n  four() {}\n}', src), 'four() {}');
  assert.equal(firstLineNotInSource('three() {}\none() {}', src), 'one() {}', 'order matters');
});

test('"before" is verified against the repository', () => {
  const root = mkdtempSync(join(tmpdir(), 'hfa-src-'));
  mkdirSync(join(root, '.git'));
  mkdirSync(join(root, 'docs', 'specs', 'x'), { recursive: true });
  writeFileSync(join(root, 'a.ts'), 'one();\ntwo();\n');
  const dir = join(root, 'docs', 'specs', 'x');
  const run = (extra, more) => {
    const r = validateSpec(specWith([node('a', { path: 'a.ts', ...extra })], more), { dir });
    assert.deepEqual(r.errors, []);
    return { view: r.derived.views['n:a'].all, text: r.warnings.join('\n') };
  };
  const code = 'one();\nnew1();\nnew2();\ntwo();';
  const good = run({ impl: { code, before: 'one();\ntwo();' } });
  assert.equal(good.view.verified, true);
  assert.equal(good.text, '');
  const bad = run({ impl: { code, before: 'one();\nthree();' } });
  assert.equal(bad.view.verified, undefined);
  assert.match(bad.text, /does not match a\.ts: "three\(\);"/);
  assert.match(run({ path: '../../outside.ts', impl: { code, before: 'one();' } }).text, /not a file in the repository/);
  const idea = run({ path: 'missing.ts', impl: { code, before: 'zzz();' } }, { illustrative: true });
  assert.equal(idea.view.verified, undefined);
  assert.equal(idea.text, '');
});

test('a capability that builds on another capability inherits its verification', () => {
  const root = mkdtempSync(join(tmpdir(), 'hfa-src-'));
  mkdirSync(join(root, '.git'));
  writeFileSync(join(root, 'a.ts'), 'one();\ntwo();\n');
  const run = (c1Before, c2Before) => buildViews(specWith([node('a', { path: 'a.ts', impl: { code: 'one();\nx();\ny();\ntwo();', before: c1Before, capabilities: [
    { capability: 'C2', code: 'one();\nx();\ny();\ntwo();', before: c2Before },
    { capability: 'C1', code: 'one();\nx();\ntwo();' },
  ] } })]), { root });
  const good = run('one();\ntwo();', 'one();\nx();\ntwo();');
  assert.equal(good.views['n:a'].C2.verified, true);
  assert.deepEqual(good.warnings, []);
  assert.equal(run('zero();', 'one();\nx();\ntwo();').views['n:a'].C2.verified, undefined);
  assert.equal(run('one();\ntwo();', 'invented();').views['n:a'].C2.verified, undefined);
});

test('a capability shows its own changes; the entire feature shows all', () => {
  const { views } = validateSpec(loadExample('webhook-retries')).derived;
  const added = (ctx) => views['n:dispatcher'][ctx].diff.filter((r) => r.k === 'add').map((r) => r.s.map((s) => s.t).join('')).join('\n');
  assert.ok(added('C1').includes('nextAttempt') && !added('C1').includes('health'));
  assert.ok(added('C2').includes('health') && !added('C2').includes('nextAttempt'));
  assert.ok(added('all').includes('health') && added('all').includes('nextAttempt'));
  assert.equal(views['n:endpoint-health'].all.diff, undefined, 'a new component has nothing to compare');
});

test('impl.capabilities must name a capability that delivers the node', () => {
  const s = loadExample('webhook-retries');
  s.architecture.nodes.find((n) => n.id === 'dispatcher').impl.capabilities.push({ capability: 'C9', code: 'x' });
  s.architecture.nodes.find((n) => n.id === 'endpoint-health').impl.capabilities = [{ capability: 'C1', code: 'x' }];
  const { errors } = validateSpec(s);
  assert.ok(errors.some((e) => e.includes('unknown capability "C9"')));
  assert.ok(errors.some((e) => e.includes('capability C1 does not list this node')));
});

test('weak implementation proposals are reported', () => {
  const { warnings } = validateSpec(specWith([
    node('none'),
    node('thin', { change: 'new', impl: { code: 'thin(): void' } }),
    node('blind', { impl: { code: 'a\nb\nc\nd' } }),
    node('old', { change: 'reused' }),
  ]));
  assert.ok(warnings.some((w) => w.startsWith('node none') && w.includes('no implementation skeleton')));
  assert.ok(warnings.some((w) => w.startsWith('node thin') && w.includes('signature')));
  assert.ok(warnings.some((w) => w.startsWith('node blind') && w.includes('"before"')));
  assert.ok(!warnings.some((w) => w.startsWith('node old')));
});

test('the handoff of a capability contains the changes of that capability only', () => {
  const md = buildHandoff(loadExample('webhook-retries'), { capabilityId: 'C1' });
  const block = md.slice(md.indexOf('#### Dispatcher'), md.indexOf('#### delivery_attempts'));
  assert.match(block, /```diff/);
  assert.match(block, /^\+\tatt := NewAttempt/m);
  assert.match(block, /^-\tif res\.Code >= 300/m);
  assert.match(block, /illustrative/);
  assert.doesNotMatch(block, /health/);
});

test('the interface has no ids, legends or badges', () => {
  const asset = (f) => readFileSync(join(SKILL, 'assets', 'renderer', f), 'utf8');
  assert.doesNotMatch(asset('template.html') + asset('app.js') + asset('styles.css'), /legend|badge/i);
  // An id may be an attribute value or a key, never element text.
  assert.doesNotMatch(asset('app.js'), />\$\{esc\(\w+\.id\)\}</);
});

test('every interface string is used', () => {
  const asset = (f) => readFileSync(join(SKILL, 'assets', 'renderer', f), 'utf8');
  const code = asset('template.html') + asset('app.js') + readFileSync(join(SKILL, 'scripts', 'lib', 'render.mjs'), 'utf8');
  for (const key of Object.keys(JSON.parse(asset('strings.json')).en)) assert.match(code, new RegExp(`['":.]${key}\\b`), key);
});

test('code cannot break out of the page', () => {
  const dir = tempExample('webhook-retries', (s) => { s.architecture.nodes[1].impl.code = 'a\n</script><script>alert(1)</script>\nb\nc'; });
  assert.doesNotMatch(renderSpec(dir).html, /<script>alert/);
});

test('examples explain every new and modified component', () => {
  for (const name of EXAMPLE_NAMES) {
    const { warnings } = validateSpec(loadExample(name), { dir: join(EXAMPLES, name) });
    assert.deepEqual(warnings.filter((w) => /^(node|symbol)/.test(w)), [], name);
  }
});
