// Implementation views: turns code in the spec into rows the renderer only has
// to print. Computes the diff, the links between symbols and the check of
// today's code against the real source. Deterministic, no dependencies.

import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';

const list = (v) => (Array.isArray(v) ? v : []);
const lines = (code) => String(code).replace(/\r\n/g, '\n').replace(/\n+$/, '').split('\n');
const HASH = /^(py|python|sh|bash|yaml|yml|rb|ruby|toml|hcl|tf|terraform|gd|gdscript|r|perl|elixir|ini|dockerfile|make)$/i;
const DASH = /^(sql|lua|haskell|hs)$/i;

/** Old specs mark lines with "+ " and "~ ". Returns null for plain code. */
export function parseMarked(code) {
  const src = lines(code);
  if (!src.some((l) => /^[+~](\s|$)/.test(l))) return null;
  const rows = src.map((l) => (/^[+~]/.test(l) ? { k: 'add', t: l.slice(1).replace(/^ /, '') } : { k: '', t: l }));
  return { code: rows.map((r) => r.t).join('\n'), rows };
}

/** Line diff (longest common subsequence). Rows: k = '' | 'del' | 'add'. */
export function diffLines(before, after) {
  const a = lines(before), b = lines(after);
  const same = (i, j) => a[i].trimEnd() === b[j].trimEnd();
  const t = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i][j] = same(i, j) ? 1 + t[i + 1][j + 1] : Math.max(t[i + 1][j], t[i][j + 1]);
  const rows = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && same(i, j)) { rows.push({ k: '', t: b[j] }); i++; j++; }
    else if (i < a.length && (j === b.length || t[i + 1][j] >= t[i][j + 1])) rows.push({ k: 'del', t: a[i++] });
    else rows.push({ k: 'add', t: b[j++] });
  }
  return markChanged(rows);
}

// A removed line directly replaced by a similar one is a modification: mark
// only the part that differs (m = [from, to]).
function markChanged(rows) {
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].k !== 'del') continue;
    let d = i; while (rows[d]?.k === 'del') d++;
    let a = d; while (rows[a]?.k === 'add') a++;
    for (let k = 0; k < Math.min(d - i, a - d); k++) {
      const x = rows[i + k], y = rows[d + k];
      const max = Math.min(x.t.length, y.t.length);
      let p = 0; while (p < max && x.t[p] === y.t[p]) p++;
      let s = 0; while (s < max - p && x.t[x.t.length - 1 - s] === y.t[y.t.length - 1 - s]) s++;
      const indent = x.t.match(/^\s*/)[0].length;
      if (p + s - indent < 0.4 * (Math.max(x.t.length, y.t.length) - indent)) continue;
      if (x.t.length - s > p) x.m = [p, x.t.length - s];
      if (y.t.length - s > p) y.m = [p, y.t.length - s];
    }
    i = a - 1;
  }
  return rows;
}

/**
 * Check today's code in the spec against the source file. Every line must be in
 * the file, in order. Whitespace is ignored; a line with only "…" or "..."
 * (also as a comment) stands for omitted code.
 * @returns {string|null} the first line that is not in the source
 */
export function firstLineNotInSource(before, source) {
  const norm = (s) => s.replace(/\s+/g, '');
  const src = lines(source).map(norm);
  let at = 0;
  for (const line of lines(before)) {
    const n = norm(line);
    if (!n || /^(\/\/|#|--|\/\*|\{\/\*)?(…|\.\.\.)(\*\/\}?)?$/.test(n)) continue;
    const found = src.indexOf(n, at);
    if (found < 0) return line.trim();
    at = found + 1;
  }
  return null;
}

/** Path inside the repository, or null. "file.ts:12" is accepted. */
export function inRepo(root, path) {
  const file = resolve(root, path.replace(/:\d+(-\d+)?$/, ''));
  const rel = relative(root, file);
  return rel.startsWith('..') || isAbsolute(rel) || !existsSync(file) ? null : file;
}

/** Split one line into segments: t text, l link target, c comment. */
function segments(text, lang, links, self, state) {
  const comment = HASH.test(lang || '') ? '#.*$' : DASH.test(lang || '') ? '--.*$' : '\\/\\/.*$|\\/\\*.*?(?:\\*\\/|$)';
  const re = new RegExp(`(${comment})|("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|\`[^\`]*\`)|([\\p{L}_$][\\p{L}\\p{N}_$]*(?:\\.[\\p{L}_$][\\p{L}\\p{N}_$]*)*)`, 'gu');
  const out = [];
  const push = (t, extra) => {
    if (!t) return;
    const last = out[out.length - 1];
    if (!extra && last && !last.l && !last.c) last.t += t;
    else out.push({ t, ...extra });
  };
  let rest = text;
  if (state.block) {
    const end = rest.indexOf('*/');
    if (end < 0) { push(rest, { c: 1 }); return out; }
    push(rest.slice(0, end + 2), { c: 1 });
    rest = rest.slice(end + 2);
    state.block = false;
  }
  const target = (name) => (Object.hasOwn(links, name) && !self.has(links[name]) ? links[name] : null);
  let at = 0;
  for (const m of rest.matchAll(re)) {
    push(rest.slice(at, m.index));
    at = m.index + m[0].length;
    if (m[1]) {
      push(m[1], { c: 1 });
      if (m[1].startsWith('/*') && !m[1].endsWith('*/')) state.block = true;
    } else if (m[3]) {
      const whole = target(m[3]);
      if (whole) { push(m[3], { l: whole }); continue; }
      m[3].split('.').forEach((part, i) => {
        if (i) push('.');
        const l = target(part);
        push(part, l ? { l } : undefined);
      });
    } else push(m[0]);
  }
  push(rest.slice(at));
  return out;
}

// Split segments at the borders of the changed part and flag it (m).
function flag(segs, range) {
  if (!range) return segs;
  const out = [];
  let pos = 0;
  for (const s of segs) {
    const cuts = [0, range[0] - pos, range[1] - pos, s.t.length].map((x) => Math.max(0, Math.min(s.t.length, x)));
    for (let i = 0; i < 3; i++) {
      const t = s.t.slice(cuts[i], cuts[i + 1]);
      if (t) out.push(i === 1 ? { ...s, t, m: 1 } : { ...s, t });
    }
    pos += s.t.length;
  }
  return out;
}

function toRows(rows, lang, links, self) {
  const state = {};
  return rows.map((r) => {
    // Removed code is history: it has no links.
    const segs = r.k === 'del' ? (r.t ? [{ t: r.t }] : []) : segments(r.t, lang, links, self, state);
    return r.k ? { k: r.k, s: flag(segs, r.m) } : { s: segs };
  });
}

/**
 * @param {object} spec schema-valid spec
 * @param {{root?: string}} opts root enables the check against real source
 * @returns {{views: object, links: object, warnings: string[]}}
 *
 * views[key][context]: key "n:<node id>" or "s:<symbol id>"; context "all" or a
 * capability id. Each view: {code: rows, diff?: rows, verified?: true}.
 */
export function buildViews(spec, { root } = {}) {
  const warnings = [];
  const nodes = list(spec.architecture?.nodes);
  const symbols = list(spec.symbols);
  const check = root && !spec.illustrative;

  // A link exists only when its target has something to show.
  const links = Object.create(null);
  const hasContent = (n) => !!n && (!!n.impl || list(n.contracts).length > 0);
  for (const n of nodes) if (hasContent(n) && /^[\p{L}_$][\p{L}\p{N}_$.]*$/u.test(n.name)) links[n.name] ??= `n:${n.id}`;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const s of symbols) {
    if (s.code) links[s.name] = `s:${s.id}`;
    else if (s.node && hasContent(byId.get(s.node))) links[s.name] = `n:${s.node}`;
    else if (!links[s.name]) warnings.push(`symbol ${s.id}: no code and no node to show, so "${s.name}" is not a link. Add "code" or "node", or remove the symbol`);
  }

  const used = new Set();
  const collect = (rows) => { for (const r of rows) for (const s of r.s) if (s.l) used.add(s.l); return rows; };

  const view = (what, path, lang, code, before, self, base) => {
    const marked = before === undefined ? parseMarked(code) : null;
    if (marked) warnings.push(`${what}: uses "+ " and "~ " line markers (old format). Write the result in "code" and today's code in "before"`);
    const after = marked ? marked.code : code;
    const out = { code: collect(toRows(lines(after).map((t) => ({ k: '', t })), lang, links, self)) };
    // Nothing existed before: the diff would only repeat the proposal.
    const rows = marked ? marked.rows : before?.trim() ? diffLines(before, after) : [];
    if (rows.some((r) => r.k) && rows.some((r) => r.k !== 'add')) out.diff = toRows(rows, lang, links, self);
    if (base) {
      // "before" is the planned result of another capability, not today's file.
      if (base.verified) out.verified = true;
    } else if (before?.trim() && check) {
      const file = path && inRepo(root, path);
      let missing = file ? null : '';
      if (file) {
        try { missing = firstLineNotInSource(before, readFileSync(file, 'utf8')); } catch { missing = ''; }
      }
      if (missing === null) out.verified = true;
      else warnings.push(`${what}: "before" ${missing ? `does not match ${path}: "${missing}"` : `cannot be checked: ${path ? `${path} is not a file in the repository` : 'no path'}`}. Copy today's code from the source; the artifact calls this comparison illustrative`);
    }
    return out;
  };

  const views = {};
  for (const n of nodes) {
    const self = new Set([`n:${n.id}`, ...symbols.filter((s) => s.name === n.name || s.node === n.id).map((s) => `s:${s.id}`)]);
    const v = {};
    if (list(n.contracts).length) v.contracts = collect(toRows(n.contracts.map((t) => ({ k: '', t })), n.impl?.lang, links, self));
    if (n.impl) {
      v.all = view(`node ${n.id}.impl`, n.path, n.impl.lang, n.impl.code, n.impl.before, self);
      // A capability that builds on another one comes after it.
      const left = [...list(n.impl.capabilities)];
      const baseOf = (m) => (m.before === undefined ? undefined : n.impl.capabilities.find((o) => o !== m && lines(o.code).join('\n') === lines(m.before).join('\n')));
      while (left.length) {
        const ready = left.findIndex((m) => !left.includes(baseOf(m)));
        const [m] = left.splice(Math.max(ready, 0), 1);
        v[m.capability] = view(`node ${n.id}.impl.capabilities ${m.capability}`, n.path, n.impl.lang, m.code, m.before ?? n.impl.before, self, v[baseOf(m)?.capability]);
      }
    }
    if (n.impl || v.contracts) views[`n:${n.id}`] = v;
  }
  for (const s of symbols) {
    if (s.code) views[`s:${s.id}`] = { all: view(`symbol ${s.id}`, s.path, s.lang, s.code, s.before, new Set([`s:${s.id}`])) };
  }
  for (const s of symbols) {
    if (s.code && !used.has(`s:${s.id}`)) warnings.push(`symbol ${s.id}: no code uses "${s.name}", so the reader cannot open it`);
  }
  return { views, links, warnings: [...new Set(warnings)] };
}

/** Plain text of a view, for the handoff. */
export function rowsToText(rows, withMarks) {
  return rows.map((r) => (withMarks ? { add: '+', del: '-' }[r.k] || ' ' : '') + r.s.map((s) => s.t).join('')).join('\n');
}
