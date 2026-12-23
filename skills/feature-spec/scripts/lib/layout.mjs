// "Advanced" architecture layout, computed when the artifact is generated.
// The spec holds the architecture only; positions are derived here and go to
// the payload, never back to the spec. The "Overview" layout stays in the
// browser (assets/renderer/app.js). Both read the same architecture.

import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RUNNER = join(dirname(fileURLToPath(import.meta.url)), 'elk-run.cjs');

// Same box geometry as the Overview layout in app.js.
export const NODE = { min: 60, max: 190, line: 18, padY: 11, left: 32, right: 26 };
const CL = { head: 34, pad: 14 };

// Advance widths (px) of 13px system-ui (Segoe UI), measured in Chrome. The sum of
// a text's characters equals the browser's measurement; SLACK covers other
// system fonts (San Francisco, Roboto), which are a little wider.
const WIDTHS = {"0":7.01,"1":7.01,"2":7.01,"3":7.01,"4":7.01,"5":7.01,"6":7.01,"7":7.01,"8":7.01,"9":7.01," ":3.56,"!":3.69,"\"":5.1,"#":7.68,"$":7.01,"%":10.64,"&":10.4,"'":2.99,"(":3.92,")":3.92,"*":5.42,"+":8.89,",":2.82,"-":5.2,".":2.82,"/":5.07,":":2.82,";":2.82,"<":8.89,"=":8.89,">":8.89,"?":5.83,"@":12.42,"A":8.39,"B":7.45,"C":8.05,"D":9.12,"E":6.58,"F":6.35,"G":8.92,"H":9.23,"I":3.46,"J":4.64,"K":7.54,"L":6.12,"M":11.67,"N":9.72,"O":9.8,"P":7.28,"Q":9.8,"R":7.78,"S":6.91,"T":6.81,"U":8.93,"V":8.07,"W":12.14,"X":7.67,"Y":7.19,"Z":7.41,"[":3.92,"\\":4.93,"]":3.92,"^":8.89,"_":5.4,"`":3.48,"a":6.61,"b":7.64,"c":6,"d":7.66,"e":6.8,"f":4.07,"g":7.66,"h":7.36,"i":3.15,"j":3.15,"k":6.46,"l":3.15,"m":11.2,"n":7.36,"o":7.62,"p":7.64,"q":7.66,"r":4.52,"s":5.52,"t":4.41,"u":7.36,"v":6.23,"w":9.39,"x":5.97,"y":6.29,"z":5.88,"{":3.92,"|":3.11,"}":3.92,"~":8.89,"á":6.61,"č":6,"ď":8.77,"é":6.8,"ě":6.8,"í":3.15,"ň":7.36,"ó":7.62,"ř":4.52,"š":5.52,"ť":5.72,"ú":7.36,"ů":7.36,"ý":6.29,"ž":5.88,"Á":8.39,"Č":8.05,"Ď":9.12,"É":6.58,"Ě":6.58,"Í":3.46,"Ň":9.72,"Ó":9.8,"Ř":7.78,"Š":6.91,"Ť":6.81,"Ú":8.93,"Ů":8.93,"Ý":7.19,"Ž":7.41,"ä":6.61,"ö":7.62,"ü":7.36,"ß":7.07,"Ä":8.39,"Ö":9.8,"Ü":8.93,"„":4.9,"“":4.9,"”":4.9,"‘":2.98,"’":2.98,"–":6.5,"—":13,"…":9.53,"→":11.22,"←":11.22,"·":2.82,"×":8.89,"§":5.83,"°":4.9,"€":7.01};
const SLACK = 1.1;
const charWidth = (ch) => WIDTHS[ch] ?? (ch.codePointAt(0) >= 0x2e80 ? 13 : 8);
export const textWidth = (text) => [...String(text)].reduce((sum, ch) => sum + charWidth(ch), 0) * SLACK;

/** Break a name into lines that fit max px, at spaces, separators and camelCase. */
export function wrap(name, max) {
  if (textWidth(name) <= max) return [name];
  const out = [''];
  for (const part of name.split(/(?<=[\s/._:-])|(?<=[\p{Ll}\d])(?=\p{Lu})/u)) {
    if (out[out.length - 1] && textWidth((out[out.length - 1] + part).trimEnd()) > max) out.push(part);
    else out[out.length - 1] += part;
  }
  return out.map((s) => s.trim());
}

const list = (v) => (Array.isArray(v) ? v : []);
const r1 = (n) => Math.round(n * 10) / 10;

/** Clusters in tree order with their depth; a cluster with an unknown parent is a root. */
export function clusterTree(clusters) {
  const ids = new Set(list(clusters).map((c) => c.id));
  const kids = new Map();
  for (const c of list(clusters)) {
    const p = ids.has(c.parent) && c.parent !== c.id ? c.parent : null;
    if (!kids.has(p)) kids.set(p, []);
    kids.get(p).push(c);
  }
  const out = [], seen = new Set();
  const walk = (parent, depth) => {
    for (const c of kids.get(parent) || []) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      out.push({ c, depth });
      walk(c.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

/** The ELK graph for an architecture. Pure, so it can be tested without ELK. */
export function buildGraph(architecture, direction = 'RIGHT', extra = {}) {
  const clusters = list(architecture.clusters), nodes = list(architecture.nodes);
  const pad = `[top=${CL.head},left=${CL.pad},bottom=${CL.pad},right=${CL.pad}]`;
  const box = new Map();
  for (const c of clusters) {
    const members = nodes.filter((n) => n.cluster === c.id);
    if (!members.length) continue;
    const longestWord = Math.max(...members.flatMap((n) => n.name.split(/\s+/).map(textWidth)));
    const inner = Math.max(longestWord + 4, Math.min(NODE.max, Math.max(NODE.min, ...members.map((n) => textWidth(n.name) + 4))));
    for (const n of members) {
      const text = wrap(n.name, inner);
      box.set(n.id, { w: Math.ceil(inner + NODE.left + NODE.right), h: text.length * NODE.line + 2 * NODE.padY, text });
    }
  }
  const children = new Map();
  for (const { c } of clusterTree(clusters)) {
    children.set(c.id, {
      id: `c:${c.id}`,
      layoutOptions: { 'elk.padding': pad, 'elk.nodeSize.constraints': '[MINIMUM_SIZE]', 'elk.nodeSize.minimum': `(${Math.ceil(textWidth(c.name) + 2 * CL.pad)}, ${CL.head + CL.pad})` },
      children: nodes.filter((n) => n.cluster === c.id && box.has(n.id)).map((n) => ({ id: `n:${n.id}`, width: box.get(n.id).w, height: box.get(n.id).h })),
    });
  }
  const roots = [];
  for (const { c } of clusterTree(clusters)) {
    const parent = children.get(c.parent);
    (parent && c.parent !== c.id ? parent.children : roots).push(children.get(c.id));
  }
  // A cluster without any node in its subtree is not drawn.
  const filled = (g) => (g.children = g.children.filter((x) => !x.id.startsWith('c:') || filled(x))).length > 0;
  const graph = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': direction,
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.json.shapeCoords': 'ROOT',
      'elk.json.edgeCoords': 'ROOT',
      'elk.randomSeed': '1',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      // Compact layers with short edges; a cycle is broken against the order of the spec.
      'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
      'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER',
      'elk.spacing.nodeNode': '18',
      'elk.layered.spacing.nodeNodeBetweenLayers': '36',
      'elk.spacing.edgeNode': '14',
      'elk.spacing.edgeEdge': '10',
      'elk.layered.spacing.edgeNodeBetweenLayers': '14',
      'elk.layered.spacing.edgeEdgeBetweenLayers': '10',
      'elk.padding': '[top=0,left=0,bottom=0,right=0]',
      ...extra,
    },
    children: roots.filter(filled),
    edges: list(architecture.edges).filter((e) => e.from !== e.to && box.has(e.from) && box.has(e.to)).map((e) => ({ id: e.id, sources: [`n:${e.from}`], targets: [`n:${e.to}`] })),
  };
  return { graph, box };
}

// Half of the edit hook's limit (hooks/hooks.json): the fallback to the Overview must still run.
export const ELK_TIMEOUT = 15000;

/** Run ELK on several graphs in one child process. Throws on failure or time-out. */
export function runElk(graphs, { timeout = ELK_TIMEOUT } = {}) {
  const out = execFileSync(process.execPath, [RUNNER], { input: JSON.stringify(graphs), timeout, maxBuffer: 64 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] });
  return JSON.parse(out.toString('utf8'));
}

/** Turn ELK output into the compact payload the renderer draws. */
export function toPayload(result, box, architecture) {
  const clusters = [], nodes = {}, edges = {};
  const depthOf = new Map(clusterTree(architecture.clusters).map((x) => [x.c.id, x.depth]));
  const walk = (g) => {
    for (const x of g.children || []) {
      if (x.id.startsWith('c:')) {
        const id = x.id.slice(2);
        clusters.push({ id, x: r1(x.x), y: r1(x.y), w: r1(x.width), h: r1(x.height), depth: depthOf.get(id) ?? 0 });
        walk(x);
      } else {
        const id = x.id.slice(2);
        nodes[id] = { x: r1(x.x), y: r1(x.y), w: r1(x.width), h: r1(x.height), text: box.get(id).text };
      }
    }
  };
  walk(result);
  const collect = (g) => {
    for (const e of g.edges || []) {
      const s = (e.sections || [])[0];
      if (s) edges[e.id] = straighten([s.startPoint, ...(s.bendPoints || []), s.endPoint].map((p) => [r1(p.x), r1(p.y)]));
    }
    for (const x of g.children || []) collect(x);
  };
  collect(result);
  return { width: Math.ceil(result.width), height: Math.ceil(result.height), clusters, nodes, edges };
}

// ELK leaves jogs below 1 px where an edge crosses a cluster border. Align them,
// so every segment is exactly horizontal or vertical, and drop repeated points.
function straighten(points) {
  const out = [points[0]];
  for (const p of points.slice(1)) {
    const q = out[out.length - 1], next = [Math.abs(p[0] - q[0]) < 1 ? q[0] : p[0], Math.abs(p[1] - q[1]) < 1 ? q[1] : p[1]];
    if (next[0] !== q[0] || next[1] !== q[1]) out.push(next);
  }
  // Three points on one line: the middle one is not a bend.
  return out.filter((p, i) => i === 0 || i === out.length - 1 || !((out[i - 1][0] === p[0] && p[0] === out[i + 1][0]) || (out[i - 1][1] === p[1] && p[1] === out[i + 1][1])));
}

const inside = (a, b, m = 0) => a.x >= b.x + m - 0.5 && a.y >= b.y + m - 0.5 && a.x + a.w <= b.x + b.w - m + 0.5 && a.y + a.h <= b.y + b.h - m + 0.5;
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Problems that make a layout unreadable. Empty when it is fine. */
export function checkLayout(layout, architecture) {
  const problems = [];
  const cl = new Map(layout.clusters.map((c) => [c.id, c]));
  const parentOf = new Map(list(architecture.clusters).map((c) => [c.id, c.parent]));
  const ids = Object.keys(layout.nodes);
  for (const n of list(architecture.nodes)) {
    const p = layout.nodes[n.id];
    if (!p) { problems.push(`node ${n.id} has no position`); continue; }
    if (cl.has(n.cluster) && !inside(p, cl.get(n.cluster))) problems.push(`node ${n.id} is outside its cluster`);
  }
  ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => { if (overlap(layout.nodes[a], layout.nodes[b])) problems.push(`nodes ${a} and ${b} overlap`); }));
  layout.clusters.forEach((a, i) => layout.clusters.slice(i + 1).forEach((b) => {
    const nested = (x, y) => { for (let p = parentOf.get(x.id); p; p = p === x.id ? null : parentOf.get(p)) if (p === y.id) return true; return false; };
    if (nested(a, b)) { if (!inside(a, b)) problems.push(`cluster ${a.id} is outside ${b.id}`); }
    else if (nested(b, a)) { if (!inside(b, a)) problems.push(`cluster ${b.id} is outside ${a.id}`); }
    else if (overlap(a, b)) problems.push(`clusters ${a.id} and ${b.id} overlap`);
  }));
  for (const e of list(architecture.edges)) if (e.from !== e.to && !layout.edges[e.id]) problems.push(`edge ${e.id} has no route`);
  return problems;
}

/**
 * The Advanced layout of an architecture, or null with a warning. A failure
 * never blocks the artifact: the Overview layout still works.
 * @returns {{layout: object|null, warning: string|null}}
 */
const cache = new Map();
export function advancedLayout(architecture, { run = runElk, timeout, directions, options } = {}) {
  if (!list(architecture?.nodes).length) return { layout: null, warning: null };
  // The result depends on the architecture only, so a repeated render reuses it.
  const key = run === runElk ? JSON.stringify([architecture, directions, options]) : null;
  if (key && cache.has(key)) return structuredClone(cache.get(key));
  const result = computeAdvanced(architecture, run, timeout, directions, options);
  if (key) { if (cache.size > 50) cache.clear(); cache.set(key, structuredClone(result)); }
  return result;
}

// Why the layout failed, in one line. A crashed child process says it on stderr; the
// message of execFileSync holds only the command.
function reason(e) {
  const lines = String(e.stderr || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const detail = e.code === 'ETIMEDOUT' ? null : lines.find((l) => /^\w*(Error|Exception)\b/.test(l)) || lines[0];
  return (detail || String(e.message || e).split('\n')[0]).slice(0, 160);
}

// Left to right, like the Overview. Top-down was tried: edges then enter the
// clusters through their names and cycles loop around the whole diagram.
function computeAdvanced(architecture, run, timeout, directions = ['RIGHT'], options = {}) {
  try {
    // With several directions (tests, experiments) the most balanced result wins.
    const candidates = directions.map((direction) => ({ direction, ...buildGraph(architecture, direction, options) }));
    const results = run(candidates.map((c) => c.graph), { timeout });
    let best = null;
    for (const [i, { direction, box }] of candidates.entries()) {
      const layout = toPayload(results[i], box, architecture);
      const problems = checkLayout(layout, architecture);
      if (problems.length) { best ??= { problems }; continue; }
      const score = Math.max(layout.width / 1100, 1) * Math.max(layout.height / 700, 1) + (direction === 'RIGHT' ? 0 : 0.05);
      if (!best?.layout || score < best.score) best = { layout, score };
    }
    if (best.layout) return { layout: best.layout, warning: null };
    return { layout: null, warning: `advanced architecture layout not shown: ${best.problems.slice(0, 3).join('; ')}` };
  } catch (e) {
    return { layout: null, warning: `advanced architecture layout not shown: ${reason(e)}` };
  }
}
