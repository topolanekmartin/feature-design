// Deterministic validation of a feature specification.
// Errors block rendering. Warnings are shown to the agent and, where they
// carry meaning for the reader, in the artifact (the "!" and "?" markers).

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateSchema } from './schema.mjs';
import { buildViews, inRepo } from './code.mjs';
import { findRoot } from './context.mjs';
import { checkText, isSplit, missingParts, normalizeText, words } from './text.mjs';
import { checkUses, legacyWarning, normalizeCapabilities } from './capabilities.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const SCHEMA_PATH = join(here, '..', '..', 'assets', 'schema', 'spec.schema.json');
const TONES = ['base', 'new', 'changed', 'conflict', 'open', 'muted'];
const LIMITS = { clusterDepth: 3, nodes: 14, nodeWords: 5, skeletonLines: 4, valueWords: 10 };

let schemaCache;
function schema() {
  schemaCache ??= JSON.parse(readFileSync(SCHEMA_PATH, 'utf8'));
  return schemaCache;
}

const list = (v) => (Array.isArray(v) ? v : []);

/**
 * @param {object} spec parsed spec.json
 * @param {{dir?: string}} opts dir enables file-existence checks
 * @returns {{errors: string[], warnings: string[], derived: object, spec: object}}
 *   spec = the input in the current structure (old specs are converted)
 */
export function validateSpec(input, opts = {}) {
  const errors = validateSchema(schema(), input);
  const warnings = [];
  if (errors.length) return { errors, warnings, derived: emptyDerived(), spec: input };
  const named = normalizeCapabilities(input);
  const { spec, legacy } = normalizeText(named.spec);
  errors.push(...named.errors, ...missingParts(spec));
  if (errors.length) return { errors, warnings, derived: emptyDerived(), spec };
  if (named.legacy.length) warnings.push(legacyWarning(named.legacy));
  if (legacy.length) warnings.push(`old text format in ${legacy.join(', ')}: use "name", "value", "definition" for criteria and "preconditions", "steps", "actual", "expected" for scenarios`);
  warnings.push(...checkText(spec, legacy));

  const arch = spec.architecture || { clusters: [], nodes: [], edges: [] };
  const sets = {
    capabilities: index(spec.capabilities, 'capability', errors),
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

  const capabilities = list(spec.capabilities);
  for (const c of capabilities) {
    ref(c.nodes, sets.nodes, `capability ${c.id}.nodes`, 'node');
    ref(c.edges, sets.edges, `capability ${c.id}.edges`, 'edge');
    ref(c.criteria, sets.criteria, `capability ${c.id}.criteria`, 'criterion');
    if (!list(c.nodes).length) warnings.push(`capability ${c.id}: has no architecture nodes; it has no planned responsibility`);
    if (!list(c.criteria).length) warnings.push(`capability ${c.id}: has no acceptance criteria of its own; a part without them is an implementation step, not a capability`);
    if (c.value && (isSplit(c.value) || words(c.value) > LIMITS.valueWords)) warnings.push(`capability ${c.id}: value ${isSplit(c.value) ? 'holds more than one sentence' : `has ${words(c.value)} words`}; say in one short sentence what stays usable (up to ${LIMITS.valueWords} words). The reader sees it`);
  }
  errors.push(...checkUses(capabilities));
  if (capabilities.length === 1) warnings.push(`capability ${capabilities[0].id}: one capability is the whole feature; remove it or leave the feature whole`);
  const clusterSet = new Map(list(arch.clusters).map((c) => [c.id, c]));
  for (const c of list(arch.clusters)) {
    if (c.parent === undefined) continue;
    if (c.parent === c.id) { errors.push(`cluster ${c.id}.parent: a cluster cannot contain itself`); continue; }
    ref([c.parent], sets.clusters, `cluster ${c.id}.parent`, 'cluster');
    const seen = new Set([c.id]);
    let depth = 1;
    for (let p = clusterSet.get(c.parent); p; p = clusterSet.get(p.parent), depth++) {
      if (seen.has(p.id)) { errors.push(`cluster ${c.id}.parent: the clusters contain each other in a cycle`); break; }
      seen.add(p.id);
    }
    if (depth > LIMITS.clusterDepth && !errors.some((e) => e.startsWith(`cluster ${c.id}.parent`))) warnings.push(`cluster ${c.id}: ${depth} levels deep; above ${LIMITS.clusterDepth} levels the diagram gets hard to read`);
  }
  const holdsNodes = (id, seen = new Set()) => !seen.has(id) && (seen.add(id), list(arch.nodes).some((n) => n.cluster === id) || list(arch.clusters).some((c) => c.parent === id && holdsNodes(c.id, seen)));
  for (const c of list(arch.clusters)) if (!holdsNodes(c.id)) warnings.push(`cluster ${c.id}: has no nodes; it is not drawn`);
  for (const n of list(arch.nodes)) {
    ref([n.cluster], sets.clusters, `node ${n.id}.cluster`, 'cluster');
    ref(n.questions, sets.questions, `node ${n.id}.questions`, 'question');
    for (const m of list(n.impl?.capabilities)) {
      const where = `node ${n.id}.impl.capabilities`;
      ref([m.capability], sets.capabilities, where, 'capability');
      if (sets.capabilities.has(m.capability) && !list(sets.capabilities.get(m.capability).nodes).includes(n.id)) errors.push(`${where}: capability ${m.capability} does not list this node`);
    }
    if (n.name.trim().split(/\s+/).length > LIMITS.nodeWords) warnings.push(`node ${n.id}: name is longer than ${LIMITS.nodeWords} words`);
  }
  if (list(arch.nodes).length > LIMITS.nodes) warnings.push(`architecture: ${arch.nodes.length} nodes; above ${LIMITS.nodes} the overview diagram gets hard to read. Group minor nodes.`);
  for (const e of list(arch.edges)) {
    ref([e.from, e.to], sets.nodes, `edge ${e.id}`, 'node');
  }
  for (const s of list(spec.symbols)) {
    ref(s.questions, sets.questions, `symbol ${s.id}.questions`, 'question');
    if (s.node) ref([s.node], sets.nodes, `symbol ${s.id}.node`, 'node');
  }
  for (const c of list(spec.criteria)) ref(c.nodes, sets.nodes, `criterion ${c.id}.nodes`, 'node');
  for (const sc of list(spec.scenarios)) {
    ref(sc.criteria, sets.criteria, `scenario ${sc.id}.criteria`, 'criterion');
    if (sc.expected === null && sc.status !== 'open') errors.push(`scenario ${sc.id}: "expected" is null, so status must be "open"`);
    if (sc.visual) checkVisual(sc.visual, `scenario ${sc.id}.visual`, errors, opts.dir);
    const altIds = new Set();
    for (const a of list(sc.alternatives)) {
      if (altIds.has(a.id)) errors.push(`scenario ${sc.id}: duplicate alternative "${a.id}"`);
      altIds.add(a.id);
      if (a.visual) checkVisual(a.visual, `scenario ${sc.id}.alternatives.${a.id}.visual`, errors, opts.dir);
    }
    if (list(sc.alternatives).length) {
      const mine = list(spec.questions).filter((x) => list(x.affects).includes(sc.id));
      const q = mine.find((x) => list(x.options).length) || mine[0];
      warnings.push(q ? `scenario ${sc.id}: "alternatives" repeat question ${q.id}; move "expected" and "visual" onto its options and remove the alternatives` : `scenario ${sc.id}: "alternatives" without a question; add a question that affects ${sc.id} and put the choices on its options`);
    }
  }
  for (const q of list(spec.questions)) {
    for (const id of list(q.affects)) if (!anyId.has(id)) errors.push(`question ${q.id}.affects: unknown id "${id}"`);
    const options = list(q.options).map((o) => (typeof o === 'string' ? { label: o } : o));
    if (options.filter((o) => o.recommended).length > 1) errors.push(`question ${q.id}: more than one option is recommended`);
    options.forEach((o) => { if (o.reason && !o.recommended) warnings.push(`question ${q.id}: option "${o.label}" has a reason but is not recommended`); });
    if (options.length === 1) warnings.push(`question ${q.id}: a single option is not a choice; ask without options or add the real alternatives`);
    const labels = options.map((o) => o.label.trim().toLowerCase());
    if (new Set(labels).size !== labels.length) warnings.push(`question ${q.id}: two options have the same label`);
    options.forEach((o, i) => { if (o.visual) checkVisual(o.visual, `question ${q.id}.options[${i}].visual`, errors, opts.dir); });
    const shared = (a, b) => { const w = (t) => new Set(String(t).toLowerCase().match(/\p{L}{4,}/gu) || []); const x = w(a), y = w(b); return x.size && [...x].filter((v) => y.has(v)).length / x.size; };
    options.forEach((o) => { if (o.reason && o.impact && shared(o.reason, o.impact) >= 0.6) warnings.push(`question ${q.id}: option "${o.label}": the reason repeats the impact; give another argument or leave the reason out`); });
    if (q.recommendation && options.some((o) => o.recommended)) warnings.push(`question ${q.id}: "recommendation" repeats the recommended option; remove it`);
    else if (q.recommendation && options.length) warnings.push(`question ${q.id}: free-text "recommendation"; mark the option with "recommended" and "reason"`);
  }
  for (const d of list(spec.discovery)) {
    ref(d.capabilities, sets.capabilities, `discovery "${d.name}".capabilities`, 'capability');
    if (d.screenshot && opts.dir && !existsSync(join(opts.dir, d.screenshot))) errors.push(`discovery "${d.name}": screenshot file not found: ${d.screenshot}`);
  }
  if (spec.preview && opts.dir && !existsSync(join(opts.dir, spec.preview.file))) {
    errors.push(`preview: file not found: ${spec.preview.file}`);
  }

  const derived = derive(spec, sets);
  if (errors.length) return { errors, warnings, derived, spec };

  const root = opts.dir && findRoot(opts.dir);
  const code = buildViews(spec, { root });
  Object.assign(derived, { views: code.views, links: code.links });
  warnings.push(...code.warnings);
  checkImplementation(spec, derived, root, warnings);

  if (capabilities.length) {
    for (const c of list(spec.criteria)) {
      const claimed = derived.claimed[c.id];
      const valid = derived.coverage[c.id];
      for (const m of claimed.filter((x) => !valid.includes(x))) {
        warnings.push(`criterion ${c.id}: capability ${m} claims it, but the capability touches none of the criterion's nodes (${list(c.nodes).join(', ')})`);
      }
      if (claimed.length > 1) warnings.push(`criterion ${c.id}: capabilities ${claimed.join(', ')} all claim it. A capability has its own criteria; parts that need each other for one criterion are likely implementation steps of one capability`);
      if (c.status === 'confirmed' && !valid.length) warnings.push(`criterion ${c.id}: confirmed, but no capability delivers it (shown as "!")`);
    }
    const planned = new Set(capabilities.flatMap((m) => list(m.nodes)));
    for (const n of list(arch.nodes)) {
      if (n.change !== 'reused' && !planned.has(n.id)) warnings.push(`node ${n.id}: ${n.change} but no capability plans it`);
    }
  }
  for (const c of list(spec.criteria)) {
    if (!derived.scenariosByCriterion[c.id].length) warnings.push(`criterion ${c.id}: no scenario shows it`);
  }
  for (const q of list(spec.questions)) {
    if (!list(q.affects).length) warnings.push(`question ${q.id}: affects nothing; link it to the items it blocks`);
  }
  return { errors, warnings, derived, spec };
}

/** A skeleton must explain the component; the paths must be real. */
function checkImplementation(spec, derived, root, warnings) {
  for (const n of list(spec.architecture?.nodes)) {
    if (n.path && n.change !== 'new' && root && !spec.illustrative && !inRepo(root, n.path)) warnings.push(`node ${n.id}: ${n.change}, but ${n.path} is not in the repository`);
    if (n.change === 'reused') continue;
    const size = n.impl ? n.impl.code.split('\n').filter((l) => l.trim()).length : 0;
    if (!n.impl && !list(n.contracts).length) warnings.push(`node ${n.id}: ${n.change}, but it has no implementation skeleton or contract`);
    else if (n.impl && size < LIMITS.skeletonLines) warnings.push(`node ${n.id}: ${size} line(s) of code is a signature, not a skeleton. Show the data source, processing, decisions and output`);
    if (n.change === 'modified' && n.impl && n.impl.before === undefined && !derived.views[`n:${n.id}`].all.diff) warnings.push(`node ${n.id}: modified, but without "before" the reader cannot see the changes`);
    const planned = derived.capabilitiesByNode[n.id];
    if (n.impl && planned.length > 1 && planned.some((m) => !list(n.impl.capabilities).some((x) => x.capability === m))) {
      warnings.push(`node ${n.id}: capabilities ${planned.join(', ')} change it; without "impl.capabilities" each of them shows the changes of the whole feature`);
    }
  }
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
  return { coverage: {}, claimed: {}, marker: {}, scenariosByCriterion: {}, capabilitiesByNode: {}, capabilityEdges: {}, questionsByTarget: {}, unresolved: [], views: {}, links: {} };
}

/** Relationships the renderer and the handoff need. Computed here once. */
export function derive(spec, sets) {
  const d = emptyDerived();
  const arch = spec.architecture || { nodes: [], edges: [] };
  const capabilities = list(spec.capabilities);
  for (const n of list(arch.nodes)) d.capabilitiesByNode[n.id] = capabilities.filter((m) => list(m.nodes).includes(n.id)).map((m) => m.id);
  for (const m of capabilities) {
    const own = new Set(list(m.nodes));
    d.capabilityEdges[m.id] = list(arch.edges)
      .filter((e) => list(m.edges).includes(e.id) || (own.has(e.from) && own.has(e.to)))
      .map((e) => e.id);
  }
  for (const q of list(spec.questions)) {
    for (const id of list(q.affects)) (d.questionsByTarget[id] ??= []).push(q.id);
  }
  for (const n of list(arch.nodes)) for (const q of list(n.questions)) pushUnique(d.questionsByTarget, n.id, q);
  for (const s of list(spec.symbols)) for (const q of list(s.questions)) pushUnique(d.questionsByTarget, s.id, q);

  for (const c of list(spec.criteria)) {
    const claimed = capabilities.filter((m) => list(m.criteria).includes(c.id)).map((m) => m.id);
    const cNodes = list(c.nodes);
    // Coverage = a claim backed by responsibility: the capability plans at least
    // one node where the criterion's behaviour lives. A criterion without
    // nodes cannot be checked, so the claim is accepted.
    const valid = claimed.filter((id) => !cNodes.length || list(sets.capabilities.get(id).nodes).some((n) => cNodes.includes(n)));
    d.claimed[c.id] = claimed;
    d.coverage[c.id] = valid;
    d.scenariosByCriterion[c.id] = list(spec.scenarios).filter((s) => list(s.criteria).includes(c.id)).map((s) => s.id);
    const open = c.status === 'open' || (d.questionsByTarget[c.id] || []).length > 0;
    d.marker[c.id] = open ? '?' : c.status === 'confirmed' && capabilities.length && !valid.length ? '!' : '';
  }
  const unresolved = new Set(Object.keys(d.questionsByTarget));
  for (const c of list(spec.criteria)) if (d.marker[c.id]) unresolved.add(c.id);
  for (const s of list(spec.scenarios)) if (s.status === 'open' || s.expected === null) unresolved.add(s.id);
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
    case 'change':
      if (!isArr(v.items) || !v.items.length) { errors.push(`${where}: change needs "items"`); break; }
      v.items.forEach((it, i) => {
        const value = (x) => isStr(x) || typeof x === 'number';
        if (!isStr(it?.label) || !value(it.from) || !value(it.to)) errors.push(`${where}.items[${i}]: needs "label", "from" and "to"`);
        else if (it.max !== undefined && !(Number.isInteger(it.max) && it.max <= 10 && [it.from, it.to].every((x) => Number.isInteger(x) && x >= 0 && x <= it.max))) errors.push(`${where}.items[${i}]: "max" is a whole number up to 10, and "from" and "to" are whole numbers from 0 to "max"`);
        else checkTone(it.tone, `${where}.items[${i}]`, errors);
      });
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
