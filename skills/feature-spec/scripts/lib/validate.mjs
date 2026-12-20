// Deterministic validation of a feature specification.
// Errors block rendering. Warnings are shown to the agent and, where they
// carry meaning for the reader, in the artifact (the "!" and "?" markers).

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateSchema } from './schema.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const SCHEMA_PATH = join(here, '..', '..', 'assets', 'schema', 'spec.schema.json');
const TONES = ['base', 'new', 'changed', 'conflict', 'open', 'muted'];
const LIMITS = { nodes: 14, nodeWords: 5, criterionChars: 200 };

let schemaCache;
function schema() {
  schemaCache ??= JSON.parse(readFileSync(SCHEMA_PATH, 'utf8'));
  return schemaCache;
}

const list = (v) => (Array.isArray(v) ? v : []);

/**
 * @param {object} spec parsed spec.json
 * @param {{dir?: string}} opts dir enables file-existence checks
 * @returns {{errors: string[], warnings: string[], derived: object}}
 */
export function validateSpec(spec, opts = {}) {
  const errors = validateSchema(schema(), spec);
  const warnings = [];
  if (errors.length) return { errors, warnings, derived: emptyDerived() };

  const arch = spec.architecture || { clusters: [], nodes: [], edges: [] };
  const sets = {
    modules: index(spec.modules, 'module', errors),
    clusters: index(arch.clusters, 'cluster', errors),
    nodes: index(arch.nodes, 'node', errors),
    edges: index(arch.edges, 'edge', errors),
    symbols: index(spec.symbols, 'symbol', errors),
    criteria: index(spec.criteria, 'criterion', errors),
    scenarios: index(spec.scenarios, 'scenario', errors),
    questions: index(spec.questions, 'question', errors),
  };
  const anyId = new Set(Object.values(sets).flatMap((m) => [...m.keys()]));
  const ref = (ids, set, where, what) => {
    for (const id of list(ids)) if (!set.has(id)) errors.push(`${where}: unknown ${what} "${id}"`);
  };

  for (const m of list(spec.modules)) {
    ref(m.nodes, sets.nodes, `module ${m.id}.nodes`, 'node');
    ref(m.edges, sets.edges, `module ${m.id}.edges`, 'edge');
    ref(m.criteria, sets.criteria, `module ${m.id}.criteria`, 'criterion');
    if (!list(m.nodes).length) warnings.push(`module ${m.id}: has no architecture nodes; it has no planned responsibility`);
  }
  for (const n of list(arch.nodes)) {
    ref([n.cluster], sets.clusters, `node ${n.id}.cluster`, 'cluster');
    ref(n.questions, sets.questions, `node ${n.id}.questions`, 'question');
    if (n.name.trim().split(/\s+/).length > LIMITS.nodeWords) warnings.push(`node ${n.id}: name is longer than ${LIMITS.nodeWords} words`);
  }
  if (list(arch.nodes).length > LIMITS.nodes) warnings.push(`architecture: ${arch.nodes.length} nodes; above ${LIMITS.nodes} the diagram gets hard to read. Group minor nodes.`);
  for (const e of list(arch.edges)) {
    ref([e.from, e.to], sets.nodes, `edge ${e.id}`, 'node');
  }
  for (const s of list(spec.symbols)) ref(s.questions, sets.questions, `symbol ${s.id}.questions`, 'question');
  for (const c of list(spec.criteria)) ref(c.nodes, sets.nodes, `criterion ${c.id}.nodes`, 'node');
  for (const sc of list(spec.scenarios)) {
    ref(sc.criteria, sets.criteria, `scenario ${sc.id}.criteria`, 'criterion');
    if (sc.then === null && sc.status !== 'open') errors.push(`scenario ${sc.id}: "then" is null, so status must be "open"`);
    if (sc.visual) checkVisual(sc.visual, `scenario ${sc.id}.visual`, errors, opts.dir);
    const altIds = new Set();
    for (const a of list(sc.alternatives)) {
      if (altIds.has(a.id)) errors.push(`scenario ${sc.id}: duplicate alternative "${a.id}"`);
      altIds.add(a.id);
      if (a.visual) checkVisual(a.visual, `scenario ${sc.id}.alternatives.${a.id}.visual`, errors, opts.dir);
    }
  }
  for (const q of list(spec.questions)) {
    for (const id of list(q.affects)) if (!anyId.has(id)) errors.push(`question ${q.id}.affects: unknown id "${id}"`);
  }
  for (const d of list(spec.discovery)) {
    ref(d.modules, sets.modules, `discovery "${d.name}".modules`, 'module');
    if (d.screenshot && opts.dir && !existsSync(join(opts.dir, d.screenshot))) errors.push(`discovery "${d.name}": screenshot file not found: ${d.screenshot}`);
  }
  if (spec.preview && opts.dir && !existsSync(join(opts.dir, spec.preview.file))) {
    errors.push(`preview: file not found: ${spec.preview.file}`);
  }

  const derived = derive(spec, sets);

  if (list(spec.modules).length) {
    for (const c of list(spec.criteria)) {
      const claimed = derived.claimed[c.id];
      const valid = derived.coverage[c.id];
      for (const m of claimed.filter((x) => !valid.includes(x))) {
        warnings.push(`criterion ${c.id}: module ${m} claims it, but the module touches none of the criterion's nodes (${list(c.nodes).join(', ')})`);
      }
      if (c.status === 'confirmed' && !valid.length) warnings.push(`criterion ${c.id}: confirmed, but no module covers it (shown as "!")`);
    }
    const inModule = new Set(list(spec.modules).flatMap((m) => list(m.nodes)));
    for (const n of list(arch.nodes)) {
      if (n.change !== 'reused' && !inModule.has(n.id)) warnings.push(`node ${n.id}: ${n.change} but no delivery module plans it`);
    }
  }
  for (const c of list(spec.criteria)) {
    if (!derived.scenariosByCriterion[c.id].length) warnings.push(`criterion ${c.id}: no scenario shows it`);
  }
  for (const q of list(spec.questions)) {
    if (!list(q.affects).length) warnings.push(`question ${q.id}: affects nothing; link it to the items it blocks`);
  }
  return { errors, warnings, derived };
}

function index(items, what, errors) {
  const map = new Map();
  for (const item of list(items)) {
    if (map.has(item.id)) errors.push(`duplicate ${what} id "${item.id}"`);
    map.set(item.id, item);
  }
  return map;
}

function emptyDerived() {
  return { coverage: {}, claimed: {}, marker: {}, scenariosByCriterion: {}, modulesByNode: {}, moduleEdges: {}, questionsByTarget: {}, unresolved: [] };
}

/** Relationships the renderer and the handoff need. Computed here once. */
export function derive(spec, sets) {
  const d = emptyDerived();
  const arch = spec.architecture || { nodes: [], edges: [] };
  const modules = list(spec.modules);
  for (const n of list(arch.nodes)) d.modulesByNode[n.id] = modules.filter((m) => list(m.nodes).includes(n.id)).map((m) => m.id);
  for (const m of modules) {
    const own = new Set(list(m.nodes));
    d.moduleEdges[m.id] = list(arch.edges)
      .filter((e) => list(m.edges).includes(e.id) || (own.has(e.from) && own.has(e.to)))
      .map((e) => e.id);
  }
  for (const q of list(spec.questions)) {
    for (const id of list(q.affects)) (d.questionsByTarget[id] ??= []).push(q.id);
  }
  for (const n of list(arch.nodes)) for (const q of list(n.questions)) pushUnique(d.questionsByTarget, n.id, q);
  for (const s of list(spec.symbols)) for (const q of list(s.questions)) pushUnique(d.questionsByTarget, s.id, q);

  for (const c of list(spec.criteria)) {
    const claimed = modules.filter((m) => list(m.criteria).includes(c.id)).map((m) => m.id);
    const cNodes = list(c.nodes);
    // Coverage = a claim backed by responsibility: the module plans at least
    // one node where the criterion's behaviour lives. A criterion without
    // nodes cannot be checked, so the claim is accepted.
    const valid = claimed.filter((id) => !cNodes.length || list(sets.modules.get(id).nodes).some((n) => cNodes.includes(n)));
    d.claimed[c.id] = claimed;
    d.coverage[c.id] = valid;
    d.scenariosByCriterion[c.id] = list(spec.scenarios).filter((s) => list(s.criteria).includes(c.id)).map((s) => s.id);
    const open = c.status === 'open' || (d.questionsByTarget[c.id] || []).length > 0;
    d.marker[c.id] = open ? '?' : c.status === 'confirmed' && modules.length && !valid.length ? '!' : '';
  }
  const unresolved = new Set(Object.keys(d.questionsByTarget));
  for (const c of list(spec.criteria)) if (d.marker[c.id]) unresolved.add(c.id);
  for (const s of list(spec.scenarios)) if (s.status === 'open' || s.then === null) unresolved.add(s.id);
  // A scenario is unresolved when one of its criteria is.
  for (const s of list(spec.scenarios)) if (list(s.criteria).some((c) => d.marker[c] === '?')) unresolved.add(s.id);
  d.unresolved = [...unresolved].sort();
  return d;
}

function pushUnique(map, key, value) {
  const arr = (map[key] ??= []);
  if (!arr.includes(value)) arr.push(value);
}

const isTime = (v) => typeof v === 'number' || (typeof v === 'string' && /^\d{1,2}:\d{2}$/.test(v));
const isStr = (v) => typeof v === 'string';
const isArr = Array.isArray;

function checkTone(t, where, errors) {
  if (t !== undefined && !TONES.includes(t)) errors.push(`${where}: tone must be one of ${TONES.join(', ')}`);
}

export function checkVisual(v, where, errors, dir) {
  switch (v.kind) {
    case 'text':
      if (!isStr(v.text)) errors.push(`${where}: text visual needs "text"`);
      break;
    case 'timeline':
      if (!isArr(v.lanes) || !v.lanes.length) { errors.push(`${where}: timeline needs "lanes"`); break; }
      v.lanes.forEach((lane, i) => {
        if (!isStr(lane.label) || !isArr(lane.items)) { errors.push(`${where}.lanes[${i}]: needs "label" and "items"`); return; }
        lane.items.forEach((it, j) => {
          if (!isTime(it.from) || !isTime(it.to)) errors.push(`${where}.lanes[${i}].items[${j}]: "from"/"to" must be numbers or "HH:MM"`);
          checkTone(it.tone, `${where}.lanes[${i}].items[${j}]`, errors);
        });
      });
      break;
    case 'compare':
      for (const side of ['before', 'after']) {
        const t = v[side];
        if (!t || !isArr(t.columns) || !isArr(t.rows)) { errors.push(`${where}: compare needs "${side}" with "columns" and "rows"`); continue; }
        t.rows.forEach((r, i) => { if (!isArr(r) || r.length !== t.columns.length) errors.push(`${where}.${side}.rows[${i}]: needs ${t.columns.length} cells`); });
      }
      break;
    case 'matrix':
      if (!isArr(v.rows) || !isArr(v.cols) || !isArr(v.cells)) { errors.push(`${where}: matrix needs "rows", "cols", "cells"`); break; }
      if (v.cells.length !== v.rows.length || v.cells.some((r) => !isArr(r) || r.length !== v.cols.length)) errors.push(`${where}: matrix "cells" must be rows × cols`);
      break;
    case 'tree': {
      const walkTree = (n, p) => {
        if (!n || !isStr(n.label)) { errors.push(`${p}: tree node needs "label"`); return; }
        checkTone(n.tone, p, errors);
        (n.children || []).forEach((c, i) => walkTree(c, `${p}.children[${i}]`));
      };
      walkTree(v.root, `${where}.root`);
      break;
    }
    case 'states': {
      if (!isArr(v.states) || !isArr(v.transitions)) { errors.push(`${where}: states needs "states" and "transitions"`); break; }
      const ids = new Set(v.states.map((s) => s.id));
      v.states.forEach((s, i) => checkTone(s.tone, `${where}.states[${i}]`, errors));
      v.transitions.forEach((t, i) => { if (!ids.has(t.from) || !ids.has(t.to)) errors.push(`${where}.transitions[${i}]: unknown state`); });
      if (v.current !== undefined && !ids.has(v.current)) errors.push(`${where}: unknown current state "${v.current}"`);
      break;
    }
    case 'sequence': {
      if (!isArr(v.actors) || !isArr(v.messages)) { errors.push(`${where}: sequence needs "actors" and "messages"`); break; }
      v.messages.forEach((m, i) => {
        if (!v.actors.includes(m.from) || !v.actors.includes(m.to)) errors.push(`${where}.messages[${i}]: unknown actor`);
        checkTone(m.tone, `${where}.messages[${i}]`, errors);
      });
      break;
    }
    case 'custom':
      if (!isStr(v.file) || !v.file.endsWith('.html')) errors.push(`${where}: custom visual needs an .html "file"`);
      else if (dir && !existsSync(join(dir, v.file))) errors.push(`${where}: file not found: ${v.file}`);
      break;
    default:
      errors.push(`${where}: unknown kind "${v.kind}"`);
  }
}
