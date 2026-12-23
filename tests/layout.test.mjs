import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { advancedLayout, buildGraph, checkLayout, clusterTree, ELK_TIMEOUT, runElk, wrap, textWidth } from '../skills/feature-spec/scripts/lib/layout.mjs';
import { renderSpec } from '../skills/feature-spec/scripts/lib/render.mjs';
import { validateSpec } from '../skills/feature-spec/scripts/lib/validate.mjs';
import { ROOT, SKILL, tempExample } from './helpers.mjs';
import { runPage } from './page.mjs';

const VENDOR = join(SKILL, 'vendor', 'elkjs');
const LARGE = join(ROOT, 'tests', 'fixtures', 'large-architecture');
const large = () => JSON.parse(readFileSync(join(LARGE, 'spec.json'), 'utf8'));
const fresh = (graphs, o) => runElk(graphs, o); // bypasses the cache

test('the vendored ELK file is the recorded release', () => {
  const source = JSON.parse(readFileSync(join(VENDOR, 'source.json'), 'utf8'));
  const sha = createHash('sha256').update(readFileSync(join(VENDOR, source.file))).digest('hex');
  assert.equal(sha, source.sha256);
  assert.equal(source.license, 'EPL-2.0');
  assert.match(readFileSync(join(VENDOR, 'LICENSE.md'), 'utf8'), /Eclipse Public License - v 2\.0/);
  assert.match(readFileSync(join(VENDOR, 'README.md'), 'utf8'), new RegExp(source.sha256));
  assert.match(readFileSync(join(ROOT, 'THIRD-PARTY-NOTICES.md'), 'utf8'), new RegExp(`elkjs ${source.version.replace(/\./g, '\\.')}`));
});

test('the ELK graph mirrors the cluster tree and never carries positions from the spec', () => {
  const a = large().architecture;
  const { graph } = buildGraph(a);
  const services = graph.children.find((c) => c.id === 'c:services');
  const orders = services.children.find((c) => c.id === 'c:orders');
  assert.deepEqual(orders.children.map((c) => c.id), ['c:orders-domain', 'c:orders-data']);
  assert.ok(orders.children[0].children.some((n) => n.id === 'n:refund-service'));
  assert.equal(graph.edges.length, a.edges.length);
  for (const n of graph.children.flatMap(function all(x) { return [x, ...(x.children || []).flatMap(all)]; })) assert.equal(n.x, undefined);
});

test('a cluster without nodes is left out, a self-edge is ignored', () => {
  const a = large().architecture;
  a.clusters.push({ id: 'empty', name: 'Empty', parent: 'services' });
  a.edges.push({ id: 'self', from: 'graphql', to: 'graphql' });
  const { graph } = buildGraph(a);
  assert.ok(!JSON.stringify(graph).includes('c:empty'));
  assert.ok(!graph.edges.some((e) => e.id === 'self'));
});

test('cluster tree: order, depth, and a broken parent becomes a root', () => {
  const tree = clusterTree([{ id: 'a' }, { id: 'b', parent: 'a' }, { id: 'c', parent: 'b' }, { id: 'd', parent: 'missing' }]);
  assert.deepEqual(tree.map((x) => `${x.c.id}${x.depth}`), ['a0', 'b1', 'c2', 'd0']);
});

test('names wrap at word, path and camelCase boundaries', () => {
  assert.deepEqual(wrap('Refund webhook handler', 90), ['Refund', 'webhook', 'handler']);
  const max = textWidth('useBooking') + 1, lines = wrap('useBookingSlotsRemove', max);
  assert.equal(lines[0], 'useBooking');
  assert.equal(lines.join(''), 'useBookingSlotsRemove');
  for (const l of lines) assert.ok(textWidth(l) <= max);
});

test('a large, nested architecture with a cycle gets a readable layout', () => {
  const a = large().architecture;
  const { layout, warning } = advancedLayout(a, { run: fresh });
  assert.equal(warning, null);
  assert.deepEqual(checkLayout(layout, a), []);
  assert.deepEqual(Object.keys(layout.nodes).sort(), a.nodes.map((n) => n.id).sort());
  for (const id of ['e10', 'e11', 'e21']) assert.ok(layout.edges[id].length >= 2, `cycle edge ${id}`);
  // Every route is orthogonal.
  for (const pts of Object.values(layout.edges)) for (let i = 1; i < pts.length; i++) assert.ok(pts[i][0] === pts[i - 1][0] || pts[i][1] === pts[i - 1][1]);
  const depth = Object.fromEntries(layout.clusters.map((c) => [c.id, c.depth]));
  assert.equal(depth['orders-domain'], 2);
});

test('the layout is deterministic', () => {
  const a = large().architecture;
  assert.deepEqual(advancedLayout(a, { run: fresh }), advancedLayout(a, { run: fresh }));
});

test('checkLayout finds overlaps and nodes outside their cluster', () => {
  const a = { clusters: [{ id: 'c' }], nodes: [{ id: 'x', cluster: 'c' }, { id: 'y', cluster: 'c' }], edges: [{ id: 'e', from: 'x', to: 'y' }] };
  const layout = { clusters: [{ id: 'c', x: 0, y: 0, w: 100, h: 100 }], nodes: { x: { x: 10, y: 10, w: 50, h: 30 }, y: { x: 40, y: 20, w: 80, h: 30 } }, edges: {} };
  const problems = checkLayout(layout, a).join('\n');
  assert.match(problems, /nodes x and y overlap/);
  assert.match(problems, /node y is outside its cluster/);
  assert.match(problems, /edge e has no route/);
});

test('the artifact carries positions as derived data; the spec stays unchanged', () => {
  const before = readFileSync(join(LARGE, 'spec.json'), 'utf8');
  const { html, warnings } = renderSpec(LARGE);
  const data = JSON.parse(html.match(/<script type="application\/json" id="hfa-data">([\s\S]*?)<\/script>/)[1]);
  assert.ok(data.derived.layout.nodes['refund-service']);
  assert.ok(!JSON.stringify(data.spec.architecture).includes('"x":'));
  assert.equal(readFileSync(join(LARGE, 'spec.json'), 'utf8'), before);
  assert.ok(!warnings.some((w) => w.includes('advanced')));
  assert.ok(!html.includes('elk.bundled') && !/Eclipse Layout Kernel/.test(html), 'no ELK code in the artifact');
});

test('a failed layout keeps the artifact and the Overview', () => {
  const r = renderSpec(LARGE, { layout: { run: () => { throw new Error('boom'); } } });
  assert.ok(r.html);
  assert.ok(r.warnings.some((w) => /advanced architecture layout not shown: boom/.test(w)));
  const data = JSON.parse(r.html.match(/id="hfa-data">([\s\S]*?)<\/script>/)[1]);
  assert.equal(data.derived.layout, null);
});

test('a layout that time-outs is a warning, not an error', () => {
  const r = advancedLayout(large().architecture, { run: (g) => runElk(g, { timeout: 1 }) });
  assert.equal(r.layout, null);
  assert.match(r.warning, /not shown/);
});

test('the layout stops before the edit hook is killed, so the Overview is still written', () => {
  const hooks = JSON.parse(readFileSync(join(ROOT, 'hooks', 'hooks.json'), 'utf8')).hooks;
  assert.ok(ELK_TIMEOUT <= hooks.PostToolUse[0].hooks[0].timeout * 1000 / 2);
});

test('a crash of the layout process is reported with its own message', () => {
  const broken = { id: 'root', children: [], edges: [{ id: 'e', sources: ['missing'], targets: ['missing'] }] };
  const { layout, warning } = advancedLayout(large().architecture, { run: () => runElk([broken]) });
  assert.equal(layout, null);
  assert.match(warning, /not shown: .*missing/);
  assert.doesNotMatch(warning, /Command failed/);
});

test('a reload keeps the Advanced view, but only when the layout exists', () => {
  const pressed = (html, saved) => runPage(html, { saved }).el('arch-view');
  const html = renderSpec(LARGE).html;
  assert.match(pressed(html, { view: 'advanced' }).innerHTML, /data-view="advanced" aria-pressed="true"/);
  assert.match(pressed(html, { view: 'nonsense' }).innerHTML, /data-view="overview" aria-pressed="true"/);
  const none = runPage(renderSpec(LARGE, { layout: false }).html, { saved: { view: 'advanced' } });
  assert.equal(none.el('arch-view').hidden, true);
  assert.match(none.el('arch').innerHTML, /data-node="refund-service"/);
});

test('cluster nesting is validated', () => {
  const errors = (mutate) => { const s = large(); mutate(s.architecture.clusters); return validateSpec(s); };
  assert.deepEqual(errors(() => {}).errors, []);
  assert.match(errors((c) => { c[0].parent = 'nope'; }).errors.join(), /cluster apps\.parent.*unknown cluster/);
  assert.match(errors((c) => { c[0].parent = 'apps'; }).errors.join(), /cannot contain itself/);
  assert.match(errors((c) => { c[0].parent = 'admin'; }).errors.join(), /cycle/);
  const deep = errors((c) => { c.push({ id: 'x1', name: 'X', parent: 'orders-domain' }); });
  assert.match(deep.warnings.join(), /x1: 4 levels deep/);
  assert.match(deep.warnings.join(), /x1: has no nodes/);
});

test('the renderer has the layout switch and both views share one data source', () => {
  const app = readFileSync(join(SKILL, 'assets', 'renderer', 'app.js'), 'utf8');
  assert.match(app, /data-view="\$\{v\}"/);
  assert.ok(existsSync(join(SKILL, 'scripts', 'lib', 'elk-run.cjs')));
  const dir = tempExample('room-booking-conflicts');
  const html = renderSpec(dir, { layout: false }).html;
  assert.match(html, /"layout":null/);
});
