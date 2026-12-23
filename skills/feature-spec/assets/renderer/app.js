/* Feature Design — immutable renderer runtime.
   Reads #hfa-data and renders every section. Feature content is data;
   this file never changes per feature. Vanilla JS, no dependencies.
   Ids (C1, AC-1, S-1) are references: they never appear in visible text. */
{
  const DATA = JSON.parse(document.getElementById('hfa-data').textContent);
  const { spec, derived, fragments, images, t: T = {} } = DATA;
  /* UI text comes from assets/renderer/strings.json via the data block. */
  const tr = (key, vars = {}) => String(T[key] ?? key).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  const arr = (v) => (Array.isArray(v) ? v : []);
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const OP = { new: '+', modified: '~', reused: '=' };

  const arch = { clusters: arr(spec.architecture?.clusters), nodes: arr(spec.architecture?.nodes), edges: arr(spec.architecture?.edges) };
  const byId = (items) => new Map(arr(items).map((x) => [x.id, x]));
  const capabilities = arr(spec.capabilities), criteria = arr(spec.criteria), scenarios = arr(spec.scenarios);
  const capById = byId(capabilities), nodes = byId(arch.nodes), symById = byId(spec.symbols), critById = byId(criteria), scById = byId(scenarios), questions = byId(spec.questions);
  const unresolved = new Set(derived.unresolved);

  // First selection: the changed component that carries the most criteria.
  function mainNode() {
    const weight = (n) => (n.change === 'reused' ? -1 : criteria.filter((c) => arr(c.nodes).includes(n.id)).length);
    return arch.nodes.reduce((best, n) => (best && weight(best) >= weight(n) ? best : n), null)?.id || null;
  }

  const state = {
    capability: 'all', // 'all' = the entire feature
    onlyOpen: false,
    node: mainNode(),
    view: 'overview',
    stack: [], // opened definitions: "s:<symbol>" or "n:<node>"
    diff: false,
    scenario: scenarios[0]?.id || null,
    alt: {},
    openAc: [],
  };

  /* ---------- helpers ---------- */
  const focused = () => state.capability !== 'all';
  const names = (ids) => ids.map((id) => capById.get(id)?.name || id).join(', ');
  const inCapability = (nodeId) => focused() && arr(capById.get(state.capability)?.nodes).includes(nodeId);
  const questionsFor = (id) => (derived.questionsByTarget[id] || []).map((q) => questions.get(q)).filter(Boolean);
  const isOpen = (s) => unresolved.has(s.id);
  const points = (items) => `<ul class="points">${arr(items).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  // Status icons in the style of Lucide (circle-help, circle-alert), inline.
  const ICON = {
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
    alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  };
  const iconSvg = (kind) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICON[kind]}</svg>`;
  const icon = (kind, text) => `<span class="icon ${kind}" role="img" aria-label="${esc(text)}" title="${esc(text)}">${iconSvg(kind)}</span>`;
  const flag = (mark, text) => icon(mark === '!' ? 'alert' : 'help', text);
  const noFlag = '<span class="icon"></span>';

  // One option card for criteria and scenarios. A card never approves: in a
  // criterion it has no action; in a scenario it only shows the consequence.
  const optionOf = (o) => (typeof o === 'string' ? { label: o } : o);
  const optionCard = (o, key, active) => {
    const inner = `<span class="opt-head"><span>${esc(o.label)}</span>${o.recommended ? `<span class="opt-rec">${esc(tr('recommended'))}</span>` : ''}</span>${o.impact ? `<span class="muted">${esc(o.impact)}</span>` : ''}${o.recommended && o.reason ? `<span class="muted">${esc(o.reason)}</span>` : ''}`;
    const cls = `option${o.recommended ? ' rec' : ''}`;
    return key ? `<button type="button" class="${cls}" data-alt="${esc(key)}" aria-pressed="${active}">${inner}</button>` : `<div class="${cls}">${inner}</div>`;
  };
  const qText = (q) => `<p class="q-text">${icon('help', tr('unresolved'))}<span>${esc(q.text)}</span></p>`;
  // cards: [{o, key}] for a scenario; default: the plain options of the question.
  const question = (q, cards, activeKey = '') => {
    const list = cards || arr(q.options).map((o) => ({ o: optionOf(o) }));
    const rec = list.some(({ o }) => o.recommended);
    const legacy = q.recommendation && !rec ? `<p class="muted">${esc(tr('recommendation'))}: ${esc(q.recommendation)}</p>` : '';
    return `<div class="question">${q.text ? qText(q) : ''}${list.length ? `<div class="options">${list.map(({ o, key }) => optionCard(o, key, key === activeKey)).join('')}</div>` : ''}${legacy}</div>`;
  };
  const qBlock = (id) => questionsFor(id).map((q) => question(q)).join('');
  const fact = (label, value) => (value ? `<dt>${esc(tr(label))}</dt><dd>${value}</dd>` : '');
  const linkList = (items) => (items.length ? `<ul>${items.map((x) => `<li>${x}</li>`).join('')}</ul>` : '');
  const nodeLink = (id) => `<button type="button" class="link" data-goto-node="${esc(id)}">${esc(nodes.get(id).name)}</button>`;
  const flash = (el) => { if (!el) return; el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); };
  const scrollTo = (el, block = 'start') => el?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block });

  /* ---------- fragments (preview, custom visuals) in shadow DOM ---------- */
  function mountFragment(host, file) {
    const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
    root.innerHTML = fragments[file] || '';
    const fn = window.HFA_FRAGMENT_JS[file];
    if (fn) {
      try { fn(root, host); } catch (e) { root.innerHTML += `<p>${esc(tr('fragment_error', { file }))}: ${esc(e.message)}</p>`; }
    }
  }

  /* ---------- header + preview (independent of the context) ---------- */
  function renderHeader() {
    $('title').textContent = spec.title;
    $('definition').textContent = spec.definition;
    if (!spec.preview) return;
    $('preview').hidden = false;
    $('preview-note').hidden = spec.preview.fidelity !== 'approximation';
    mountFragment($('preview-host'), spec.preview.file);
  }

  /* ---------- global context ---------- */
  function renderContext() {
    $('context').hidden = !(nodes.size || criteria.length || scenarios.length);
    // A feature that is not split has no switch: there is nothing to choose.
    $('capability').hidden = !capabilities.length;
    $('capability').innerHTML = capabilities.length ? [{ id: 'all', name: tr('entire') }, ...capabilities]
      .map((m) => `<button type="button" class="choice" aria-pressed="${m.id === state.capability}" data-cap="${esc(m.id)}"${m.value ? ` title="${esc(m.value)}"` : ''}>${esc(m.name)}</button>`)
      .join('') : '';
    // The value of the selected capability: one line, no label.
    const value = capById.get(state.capability)?.value || '';
    $('capability-value').hidden = !value;
    $('capability-value').textContent = value;
    $('only-open').checked = state.onlyOpen;
  }

  /* ---------- architecture diagram ---------- */
  /* The layout depends on the spec only, so positions never move when the
     context changes. Every edge has its own port on the node and its own
     vertical track between columns. An edge that skips a column runs below the
     clusters, never behind other nodes. */
  const NODE = { min: 60, max: 190, line: 18, padY: 11, gap: 14, left: 32, right: 26 }, CL = { head: 34, pad: 14, sub: 26 }, TRACK = 11;
  // Clusters may contain clusters. The Overview has one column per top-level
  // cluster; a nested cluster is a heading inside that column.
  const clusterById = byId(arch.clusters);
  const clusterOrder = (() => {
    const out = [], seen = new Set();
    const walk = (parent) => arch.clusters.filter((c) => (clusterById.has(c.parent) && c.parent !== c.id ? c.parent : null) === parent).forEach((c) => { if (!seen.has(c.id)) { seen.add(c.id); out.push(c); walk(c.id); } });
    walk(null);
    return out;
  })();
  function topCluster(id) {
    const seen = new Set();
    let c = clusterById.get(id);
    while (c && clusterById.has(c.parent) && !seen.has(c.id)) { seen.add(c.id); c = clusterById.get(c.parent); }
    return c;
  }
  let layout = null;
  let textContext = null;
  function measure(text) {
    if (!textContext) {
      textContext = document.createElement('canvas').getContext('2d');
      textContext.font = `13px ${getComputedStyle(document.body).fontFamily}`;
    }
    return textContext.measureText(text).width;
  }
  function wrapName(name, max) {
    if (measure(name) <= max) return [name];
    const out = [''];
    for (const part of name.split(/(?<=[\s/._:-])|(?<=[\p{Ll}\d])(?=\p{Lu})/u)) {
      if (out[out.length - 1] && measure((out[out.length - 1] + part).trimEnd()) > max) out.push(part);
      else out[out.length - 1] += part;
    }
    return out.map((s) => s.trim());
  }
  function computeLayout() {
    const rank = new Map(clusterOrder.map((c, i) => [c.id, i]));
    const cols = clusterOrder.filter((c) => topCluster(c.id) === c).map((c) => ({
      c,
      members: arch.nodes.filter((n) => topCluster(n.cluster) === c).map((n, i) => [n, i]).sort((a, b) => rank.get(a[0].cluster) - rank.get(b[0].cluster) || a[1] - b[1]).map((x) => x[0]),
    })).filter((c) => c.members.length);
    const pos = new Map();
    cols.forEach((col, i) => {
      const longestWord = Math.max(...col.members.flatMap((n) => wrapName(n.name, 1).map(measure)));
      const subs = [...new Set(col.members.map((n) => n.cluster))].filter((id) => id !== col.c.id);
      const inner = Math.max(longestWord + 4, Math.min(NODE.max, Math.max(NODE.min, ...col.members.map((n) => measure(n.name) + 4))), measure(col.c.name) - NODE.left - NODE.right, ...subs.map((id) => measure(clusterById.get(id).name) - NODE.left - NODE.right));
      const w = Math.ceil(inner + NODE.left + NODE.right);
      col.nw = w;
      let y = CL.head, current = col.c.id;
      col.heads = [];
      for (const n of col.members) {
        if (n.cluster !== current) {
          current = n.cluster;
          col.heads.push({ name: clusterById.get(current).name, y: y + 4 });
          y += CL.sub;
        }
        const text = wrapName(n.name, inner);
        const h = text.length * NODE.line + 2 * NODE.padY;
        pos.set(n.id, { col: i, y, w, h, text });
        y += h + NODE.gap;
      }
      col.h = y - NODE.gap + CL.pad;
    });
    const clustersH = Math.max(...cols.map((c) => c.h));

    const edges = arch.edges.filter((e) => e.from !== e.to).map((e) => {
      const a = pos.get(e.from), b = pos.get(e.to);
      const kind = a.col === b.col ? 'same' : Math.abs(a.col - b.col) === 1 ? 'next' : 'skip';
      const right = b.col > a.col;
      return { e, a, b, kind, right, sides: kind === 'same' ? ['L', 'L'] : right ? ['R', 'L'] : ['L', 'R'] };
    });
    // Ports: spread the ends along the node side, ordered by the other end.
    // Inside a cluster a longer edge uses an outer track, so its port is the
    // one farther from the target.
    const portOrder = (kind, n, other) => (kind === 'skip' ? 1e6 : kind === 'next' ? other.y + other.h / 2 : other.y > n.y ? 1e5 - other.y : -1e5 + n.y - other.y);
    const ports = new Map();
    for (const x of edges) {
      for (const [n, other, s, key] of [[x.a, x.b, x.sides[0], 'ya'], [x.b, x.a, x.sides[1], 'yb']]) {
        if (!ports.has(n)) ports.set(n, { L: [], R: [] });
        ports.get(n)[s].push({ x, key, order: portOrder(x.kind, n, other) });
      }
    }
    for (const [n, s] of ports) {
      for (const ends of [s.L, s.R]) ends.sort((p, q) => p.order - q.order).forEach((p, i) => { p.x[p.key] = n.y + (n.h * (i + 1)) / (ends.length + 1); });
    }
    // Tracks: gaps between the columns, and a rail inside each cluster.
    const gaps = cols.map(() => []), rails = cols.map(() => []);
    const skips = edges.filter((x) => x.kind === 'skip');
    skips.forEach((x, i) => { x.lane = clustersH + 16 + i * TRACK; });
    for (const x of edges) {
      if (x.kind === 'same') rails[x.a.col].push({ x, key: 'ta', from: x.ya, to: x.yb });
      else if (x.kind === 'next') gaps[Math.min(x.a.col, x.b.col)].push({ x, key: 'ta', from: x.right ? x.ya : x.yb, to: x.right ? x.yb : x.ya });
      else {
        gaps[x.right ? x.a.col : x.a.col - 1].push({ x, key: 'ta', from: x.right ? x.ya : x.lane, to: x.right ? x.lane : x.ya });
        gaps[x.right ? x.b.col - 1 : x.b.col].push({ x, key: 'tb', from: x.right ? x.lane : x.yb, to: x.right ? x.yb : x.lane });
      }
    }
    // Track order inside a gap that avoids needless crossings.
    const down = (t) => t.to >= t.from;
    for (const g of gaps) g.sort((p, q) => (down(p) !== down(q) ? (down(p) ? -1 : 1) : down(p) ? q.from - p.from : p.from - q.from));
    for (const r of rails) r.sort((p, q) => Math.abs(q.to - q.from) - Math.abs(p.to - p.from));
    let left = 0;
    cols.forEach((col, i) => {
      const rail = rails[i].length ? 12 + rails[i].length * TRACK : CL.pad;
      col.x = left;
      col.nx = left + rail;
      rails[i].forEach((r, k) => { r.x[r.key] = left + 8 + k * TRACK; });
      col.w = rail + col.nw + CL.pad;
      left += col.w;
      if (i === cols.length - 1) return;
      const gap = Math.max(44, 26 + gaps[i].length * TRACK);
      const first = left + (gap - (gaps[i].length - 1) * TRACK) / 2;
      gaps[i].forEach((g, k) => { g.x[g.key] = first + k * TRACK; });
      left += gap;
    });
    for (const p of pos.values()) p.x = cols[p.col].nx;
    for (const x of edges) {
      const xa = x.sides[0] === 'R' ? x.a.x + x.a.w : x.a.x, xb = x.sides[1] === 'R' ? x.b.x + x.b.w + 1 : x.b.x - 1;
      x.d = roundPath(x.kind === 'skip'
        ? [[xa, x.ya], [x.ta, x.ya], [x.ta, x.lane], [x.tb, x.lane], [x.tb, x.yb], [xb, x.yb]]
        : [[xa, x.ya], [x.ta, x.ya], [x.ta, x.yb], [xb, x.yb]]);
    }
    return {
      pos, edges, width: left, height: clustersH + (skips.length ? 20 + (skips.length - 1) * TRACK : 0),
      boxes: cols.map((c) => ({ x: c.x, y: 0, w: c.w, h: c.h, depth: 0, name: c.c.name, nx: c.nx, ny: 22 })),
      heads: cols.flatMap((c) => c.heads.map((h) => ({ name: h.name, x: c.nx, y: h.y + 13 }))),
    };
  }
  function roundPath(p) {
    let d = `M${p[0].join(' ')}`;
    for (let i = 1; i < p.length - 1; i++) {
      const [x, y] = p[i];
      const len = (q) => Math.hypot(q[0] - x, q[1] - y);
      const r = Math.min(6, len(p[i - 1]) / 2, len(p[i + 1]) / 2);
      const cut = (q) => { const l = len(q) || 1; return `${x + ((q[0] - x) / l) * r} ${y + ((q[1] - y) / l) * r}`; };
      d += ` L${cut(p[i - 1])} Q${x} ${y} ${cut(p[i + 1])}`;
    }
    return `${d} L${p[p.length - 1].join(' ')}`;
  }
  // Advanced: positions computed by the generator (scripts/lib/layout.mjs).
  let advanced = null;
  function advancedLayout() {
    const L = derived.layout;
    const pos = new Map(Object.entries(L.nodes));
    const edges = arch.edges.filter((e) => L.edges[e.id]).map((e) => {
      const p = L.edges[e.id].map((q) => q.slice());
      const last = p[p.length - 1], prev = p[p.length - 2];
      // End the line at the arrow tip, like the Overview.
      if (prev) { const dx = Math.sign(last[0] - prev[0]), dy = Math.sign(last[1] - prev[1]); last[0] -= dx; last[1] -= dy; }
      return { e, d: roundPath(p) };
    });
    return {
      pos, edges, width: L.width, height: L.height, heads: [],
      boxes: L.clusters.map((c) => ({ x: c.x, y: c.y, w: c.w, h: c.h, depth: c.depth, name: clusterById.get(c.id).name, nx: c.x + CL.pad, ny: c.y + 22 })),
    };
  }
  const hasAdvanced = () => !!derived.layout;
  function renderArchitecture() {
    $('architecture').hidden = !nodes.size;
    if (!nodes.size) return;
    const adv = state.view === 'advanced' && hasAdvanced();
    const geo = adv ? (advanced ??= advancedLayout()) : (layout ??= computeLayout());
    const { pos, boxes, heads, edges, width, height } = geo;
    const view = $('arch-view');
    view.hidden = !hasAdvanced();
    if (hasAdvanced()) view.innerHTML = [['overview', 'arch_overview'], ['advanced', 'arch_advanced']].map(([v, label]) => `<button type="button" class="choice" data-view="${v}" aria-pressed="${state.view === v}">${esc(tr(label))}</button>`).join('');
    const svg = $('arch');
    svg.setAttribute('viewBox', `-1 -1 ${width + 2} ${height + 2}`);
    // Overview may shrink a little to fit; Advanced keeps its size and scrolls.
    svg.style.cssText = `width:100%;max-width:${width + 2}px;min-width:${Math.round(adv ? width + 2 : width * 0.8)}px`;
    const own = new Set(focused() ? derived.capabilityEdges[state.capability] : []);
    const marker = (id) => `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10z"/></marker>`;
    const edgeSvg = edges.map(({ e, d }) => {
      const touches = e.from === state.node || e.to === state.node;
      // The connections of the selected component always stay visible, also
      // when it lies outside the selected capability (the component itself is not dimmed either).
      const on = touches;
      const dim = !on && (focused() ? !own.has(e.id) : state.onlyOpen);
      return { on, svg: `<path class="edge${on ? ' on' : ''}${dim ? ' dim' : ''}" data-edge="${esc(e.id)}" d="${d}" marker-end="url(#${on ? 'ah-on' : 'ah'})"><title>${esc(nodes.get(e.from).name)} → ${esc(nodes.get(e.to).name)}${e.label ? `: ${esc(e.label)}` : ''}</title></path>` };
    }).sort((a, b) => a.on - b.on).map((x) => x.svg).join('');
    const nodeSvg = arch.nodes.map((n) => {
      const p = pos.get(n.id), q = questionsFor(n.id).length > 0, sel = n.id === state.node, mid = p.y + p.h / 2 + 4.5;
      const dim = !sel && ((focused() && !inCapability(n.id)) || (state.onlyOpen && !q));
      const label = `${n.name}, ${T.change[n.change]}${q ? `, ${tr('unresolved')}` : ''}`;
      return `<g class="node${inCapability(n.id) ? ' in' : ''}${sel ? ' sel' : ''}${dim ? ' dim' : ''}" data-node="${esc(n.id)}" tabindex="0" role="button" aria-pressed="${sel}" aria-label="${esc(label)}">
        <title>${esc(label)}</title>
        <rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="5"/>
        <text class="op" x="${p.x + 12}" y="${mid}">${OP[n.change]}</text>
        ${p.text.map((line, i) => `<text class="nm" x="${p.x + NODE.left}" y="${p.y + NODE.padY + 13.5 + i * NODE.line}">${esc(line)}</text>`).join('')}
        ${q ? `<svg class="q" x="${p.x + p.w - 24}" y="${p.y + p.h / 2 - 7}" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">${ICON.help}</svg>` : ''}</g>`;
    }).join('');
    const boxSvg = boxes.map((c) => `<rect class="cluster${c.depth % 2 ? ' inner' : ''}" x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="8"/><text class="cluster-name" x="${c.nx}" y="${c.ny}">${esc(c.name)}</text>`).join('')
      + heads.map((h) => `<text class="cluster-name sub" x="${h.x}" y="${h.y}">${esc(h.name)}</text>`).join('');
    svg.innerHTML = `<defs>${marker('ah')}${marker('ah-on')}</defs>${boxSvg}${edgeSvg}${nodeSvg}`;
  }

  /* ---------- detail of the selected node: its implementation ---------- */
  /* Rows are prepared by scripts/lib/code.mjs: s = segments, k = add | del. */
  function codeBlock(rows, level) {
    let no = 0;
    const body = rows.map((r) => {
      const text = r.s.map((s) => {
        const inner = s.m ? `<span class="m">${esc(s.t)}</span>` : esc(s.t);
        if (s.l) return `<button type="button" class="link" data-def="${esc(s.l)}" data-level="${level}" aria-expanded="${state.stack[level] === s.l}">${inner}</button>`;
        return s.c ? `<span class="c">${inner}</span>` : inner;
      }).join('');
      if (r.k !== 'del') no++;
      const mark = r.k === 'add' ? '+' : r.k === 'del' ? '−' : no;
      return `<div class="ln ${r.k || ''}"><span class="g" aria-hidden="true">${mark}</span>${r.k ? `<span class="sr">${esc(tr(r.k === 'add' ? 'added' : 'removed'))}: </span>` : ''}<span class="x">${text}</span></div>`;
    }).join('');
    return `<div class="code" tabindex="0"><div>${body}</div></div>`;
  }
  const item = (key) => (key.startsWith('s:') ? symById : nodes).get(key.slice(2));
  const viewOf = (key) => derived.views[key]?.[state.capability] || derived.views[key]?.all;
  // A node of another capability: this capability changes nothing there, so there is
  // a result to read but no diff.
  const foreign = (key) => focused() && key.startsWith('n:') && !inCapability(key.slice(2));
  const hasDiff = (key) => !!viewOf(key)?.diff && !foreign(key);
  function implementation(key, level) {
    const contracts = derived.views[key]?.contracts, view = viewOf(key), diff = state.diff && hasDiff(key);
    return (contracts ? codeBlock(contracts, level) : '')
      + (view ? codeBlock(diff ? view.diff : view.code, level) : '')
      + (diff && !view.verified ? `<p class="muted">${esc(tr('illustrative'))}</p>` : '');
  }
  function sourceFacts(path, more = '') {
    const body = fact('path', path && `<span class="mono">${esc(path)}</span>`) + more;
    return body && `<details><summary>${esc(tr('source_context'))}</summary><dl class="facts">${body}</dl></details>`;
  }
  function renderDetail() {
    const n = nodes.get(state.node), el = $('detail');
    if (!n) { el.innerHTML = `<p class="muted">${esc(tr('select_component'))}</p>`; return; }
    const key = `n:${n.id}`, path = [key, ...state.stack], top = state.stack[state.stack.length - 1];
    const planned = derived.capabilitiesByNode[n.id];
    const toggle = path.some(hasDiff) ? `<div class="choices" role="group" aria-label="${esc(tr('mode_aria'))}">${[['mode_code', false], ['mode_diff', true]].map(([label, v]) => `<button type="button" class="choice" data-diff="${v}" aria-pressed="${state.diff === v}">${esc(tr(label))}</button>`).join('')}</div>` : '';
    const code = implementation(key, 0);
    const status = n.change === 'reused' ? tr('reused_note') : foreign(key) && planned.length ? tr('other_capability', { capabilities: names(planned) }) : code ? '' : tr('no_code');
    const related = arch.edges.filter((e) => (e.from === n.id) !== (e.to === n.id))
      .map((e) => `${e.from === n.id ? '→' : '←'} ${nodeLink(e.from === n.id ? e.to : e.from)}${e.label ? ` <span class="muted">${esc(e.label)}</span>` : ''}`);
    const trail = path.map((k, i) => (i === path.length - 1 ? `<span aria-current="true">${esc(item(k).name)}</span>` : `<button type="button" class="link" data-back="${i}">${esc(item(k).name)}</button><span class="muted" aria-hidden="true">/</span>`)).join('');
    const nested = top ? `<div class="nested" id="nested">
        <nav class="trail" aria-label="${esc(tr('trail_aria'))}"><button type="button" class="link" data-back="${state.stack.length - 1}">${esc(tr('back'))}</button>${trail}</nav>
        ${implementation(top, state.stack.length)}${qBlock(top.slice(2))}${sourceFacts(item(top).path)}</div>` : '';
    el.innerHTML = `<div class="detail-head"><h3>${esc(n.name)}</h3>${toggle}</div>
      ${n.summary ? `<p class="muted">${esc(n.summary)}</p>` : ''}${status ? `<p class="muted">${esc(status)}</p>` : ''}
      ${code}${qBlock(n.id)}
      ${sourceFacts(n.path, fact('capabilities', esc(names(planned))) + fact('related', linkList(related)))}${nested}`;
  }
  // Keep the opened source context and the scroll position of the code.
  function updateDetail() {
    const el = $('detail');
    const open = el.querySelector(':scope > details')?.open, left = el.querySelector(':scope > .code')?.scrollLeft;
    renderDetail();
    if (open && el.querySelector(':scope > details')) el.querySelector(':scope > details').open = true;
    if (left && el.querySelector(':scope > .code')) el.querySelector(':scope > .code').scrollLeft = left;
  }

  /* ---------- acceptance criteria ---------- */
  function renderCriteria() {
    $('criteria').hidden = !criteria.length;
    $('ac-list').innerHTML = criteria.filter((c) => !state.onlyOpen || derived.marker[c.id] === '?').map((c) => {
      const mk = derived.marker[c.id], open = state.openAc.includes(c.id), covered = derived.coverage[c.id];
      const cls = !focused() ? '' : covered.includes(state.capability) ? ' in' : mk ? '' : ' dim';
      const mark = mk === '?' ? flag('?', tr('unresolved')) : mk === '!' ? flag('!', tr('gap')) : noFlag;
      // Behavior, then what is to decide, then the context (collapsed).
      // An open criterion keeps its agreed rules as plain behavior; the open part is a question.
      const behavior = c.status === 'proposed' ? 'behavior_proposed' : 'behavior';
      const decide = qBlock(c.id);
      const body = open ? `<div class="ac-body">
          <section class="ac-part"><h4>${esc(tr(behavior))}</h4>${points(c.definition)}${mk === '!' ? `<p class="q-text"><span class="icon alert">${iconSvg('alert')}</span><span>${esc(tr('gap'))}</span></p>` : ''}</section>
          ${decide ? `<section class="ac-part"><h4>${esc(tr('to_decide'))}</h4>${decide}</section>` : ''}
          <details class="ac-part"><summary>${esc(tr('context'))}</summary><dl class="facts">
            ${capabilities.length ? fact('capabilities', esc(covered.length ? names(covered) : tr('no_capability'))) : ''}
            ${fact('sc_h', linkList(derived.scenariosByCriterion[c.id].map((s) => `<button type="button" class="link" data-goto-sc="${esc(s)}">${esc(scById.get(s).title)}</button>`)))}
            ${fact('components', linkList(arr(c.nodes).map(nodeLink)))}
            ${fact('origin', esc(c.source))}
          </dl></details></div>` : '';
      return `<div class="ac${cls}" id="${esc(c.id.toLowerCase())}"><button type="button" aria-expanded="${open}" data-ac="${esc(c.id)}">${mark}<span>${esc(c.name)}${c.value ? ` <span class="val">${esc(c.value)}</span>` : ''}</span><span class="chev" aria-hidden="true"></span></button>${body}</div>`;
    }).join('') || `<p class="muted">${esc(tr('no_open_criteria'))}</p>`;
  }

  /* ---------- scenarios ---------- */
  const scenarioInCapability = (s) => !focused() || arr(s.criteria).some((c) => derived.coverage[c]?.includes(state.capability));
  function renderScenarios() {
    $('scenarios').hidden = !scenarios.length;
    const visible = scenarios.filter((s) => !state.onlyOpen || isOpen(s));
    const current = visible.find((s) => s.id === state.scenario) || visible[0];
    $('sc-list').innerHTML = visible
      .map((s) => `<button type="button" data-sc="${esc(s.id)}" aria-current="${s === current}"${scenarioInCapability(s) || isOpen(s) ? '' : ' class="dim"'}><span>${esc(s.title)}</span>${isOpen(s) ? flag('?', tr('unresolved')) : ''}</button>`)
      .join('');
    const el = $('sc-detail');
    if (!current) { el.innerHTML = `<p class="muted">${esc(tr('no_open_scenarios'))}</p>`; return; }
    state.scenario = current.id;
    // Decisions come from the questions: one source for criteria and scenarios.
    // Old specs: scenario alternatives become the cards of the first question.
    const qs = questionsFor(current.id), legacyAlts = arr(current.alternatives);
    const legacyQ = legacyAlts.length ? (qs.find((q) => arr(q.options).length) || qs[0] || { id: '', text: '' }) : null;
    const decisions = qs.map((q) => ({ q, cards: arr(q.options).map((o, i) => ({ o: optionOf(o), key: `${q.id}#${i}` })) }));
    if (legacyQ) {
      const byLabel = new Map(arr(legacyQ.options).map(optionOf).map((o) => [o.label.trim().toLowerCase(), o]));
      const cards = legacyAlts.map((x) => ({ o: { ...(byLabel.get(x.label.trim().toLowerCase()) || {}), label: x.label, expected: x.expected, visual: x.visual }, key: `alt#${x.id}` }));
      const d = decisions.find((x) => x.q === legacyQ);
      if (d) d.cards = cards; else decisions.unshift({ q: legacyQ, cards });
    }
    const explorable = decisions.flatMap((d) => d.cards).filter(({ o }) => o.expected || o.visual);
    const active = explorable.find((c) => c.key === state.alt[current.id]);
    const keyed = (cards) => cards.map((c) => ({ ...c, key: explorable.includes(c) ? c.key : undefined }));
    const part = (label, content, cls = 'part') => (content ? `<section class="${cls}"><h4>${esc(tr(label))}</h4>${content}</section>` : '');
    const expectedLabel = current.status === 'proposed' ? 'behavior_proposed' : 'expected';
    const expected = arr(current.expected);
    // The base visual shows the agreed behavior or, before a decision, the neutral situation.
    const visual = active ? active.o.visual || current.visual : current.visual;
    const visualPart = explorable.length
      ? `<section class="part sep"><div class="vis-head"><h4>${esc(active ? active.o.label : tr('base_state'))}</h4>${active ? `<button type="button" class="link" data-alt="">${esc(tr('show_base'))}</button>` : ''}</div>${active && active.o.expected ? points(active.o.expected) : ''}<div class="vis" id="sc-vis"></div></section>`
      : !expected.length && visual ? `<section class="part sep"><h4>${esc(tr('base_state'))}</h4><div class="vis" id="sc-vis"></div></section>` : '';
    const decide = decisions.length ? `<section class="part sep"><h4>${esc(tr('to_decide'))}</h4>${decisions.map((d) => question(d.q, keyed(d.cards), active?.key)).join('')}</section>` : '';
    const undecided = current.expected === null && !decisions.length ? `<p class="q-text">${icon('help', tr('unresolved'))}<span>${esc(tr('not_decided'))}</span></p>` : '';
    const crit = arr(current.criteria);
    el.innerHTML = `<h3>${esc(current.title)}</h3>
      ${part('preconditions', points(current.preconditions))}
      ${part('steps', points(current.steps))}
      ${part('actual', current.actual && points(current.actual))}
      ${part(expectedLabel, expected.length ? `${points(expected)}${!explorable.length && visual ? '<div class="vis" id="sc-vis"></div>' : ''}` : undecided)}
      ${decide}${visualPart}
      ${crit.length ? `<details class="part sep"><summary>${esc(tr('context'))}</summary><dl class="facts">${fact('ac_h', linkList(crit.map((c) => `<button type="button" class="link" data-goto-ac="${esc(c)}">${esc(critById.get(c).name)}</button>`)))}</dl></details>` : ''}`;
    if (visual && $('sc-vis')) renderVisual(visual, $('sc-vis'));
  }

  /* ---------- adaptive visualizations ---------- */
  const toMin = (v) => (typeof v === 'number' ? v : (([h, m]) => h * 60 + m)(v.split(':').map(Number)));
  const fmt = (v, isClock) => (isClock ? `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}` : String(v));
  function renderVisual(v, host) {
    const cap = v.caption ? `<p class="vis-cap">${esc(v.caption)}</p>` : '';
    switch (v.kind) {
      case 'text':
        host.innerHTML = `<p class="vtext">${esc(v.text)}</p>${cap}`;
        break;
      case 'change': {
        // With "max" the amounts are also drawn, so the change is visible at a glance.
        const amount = (x, n) => (x.max ? `<span class="pips" aria-hidden="true">${Array.from({ length: x.max }, (_, i) => `<i${i < n ? '' : ' class="off"'}></i>`).join('')}</span>` : '') + `<b>${esc(n)}</b>`;
        host.innerHTML = `<div class="change">${v.items.map((x) => `<span class="muted">${esc(x.label)}</span><span>${amount(x, x.from)}</span><span class="muted" aria-hidden="true">→</span><span class="to c-${esc(x.tone || 'base')}">${amount(x, x.to)}</span>`).join('')}</div>${cap}`;
        break;
      }
      case 'timeline': {
        const all = v.lanes.flatMap((l) => l.items.flatMap((i) => [i.from, i.to]));
        const isClock = all.some((x) => typeof x === 'string');
        const lo = v.start !== undefined ? toMin(v.start) : Math.min(...all.map(toMin));
        const hi = v.end !== undefined ? toMin(v.end) : Math.max(...all.map(toMin));
        const span = Math.max(1, hi - lo);
        const rows = v.lanes.map((l) => `<div class="lane">${esc(l.label)}</div><div class="track">${l.items.map((i) => {
          const a = toMin(i.from), b = toMin(i.to);
          return `<div class="bar t-${esc(i.tone || 'base')}" style="left:${((a - lo) / span) * 100}%;width:${(Math.max(b - a, 0) / span) * 100}%" title="${esc(`${i.label} ${fmt(a, isClock)}–${fmt(b, isClock)}`)}">${esc(i.label)}</div>`;
        }).join('')}</div>`).join('');
        const ticks = 4;
        const axis = Array.from({ length: ticks + 1 }, (_, k) => `<span>${fmt(Math.round(lo + (span * k) / ticks), isClock)}</span>`).join('');
        host.innerHTML = `<div class="tl">${rows}<div class="axis">${axis}</div></div>${cap}`;
        break;
      }
      case 'compare': {
        const table = (t, other) => `<div><p class="cap">${esc(t.label || '')}</p><div class="tbl-wrap"><table class="tbl"><thead><tr>${t.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${t.rows.map((r, i) => `<tr>${r.map((cell, j) => `<td class="${other && other.rows[i] && other.rows[i][j] !== cell ? 'diff' : ''}">${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
        host.innerHTML = `<div class="cmp">${table({ label: tr('before'), ...v.before })}${table({ label: tr('after'), ...v.after }, v.before)}</div>${cap}`;
        break;
      }
      case 'matrix': {
        const cls = (c) => (c === '✓' || c === 'yes' ? 'yes' : c === '—' || c === '-' || c === 'no' ? 'no' : c === '?' ? 'q' : '');
        host.innerHTML = `${v.title ? `<p class="cap">${esc(v.title)}</p>` : ''}<div class="tbl-wrap"><table class="tbl"><thead><tr><th></th>${v.cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${v.rows.map((r, i) => `<tr><th>${esc(r)}</th>${v.cells[i].map((c) => `<td class="${cls(c)}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${cap}`;
        break;
      }
      case 'tree': {
        const li = (n) => `<li><span class="tn t-${esc(n.tone || 'base')}">${esc(n.label)}</span>${n.children?.length ? `<ul>${n.children.map(li).join('')}</ul>` : ''}</li>`;
        host.innerHTML = `<ul class="tree">${li(v.root)}</ul>${cap}`;
        break;
      }
      case 'states': {
        const label = (st) => (st.tone === 'open' ? '? ' : '') + st.label;
        const inner = Math.max(118, ...v.states.flatMap((st) => wrapName(label(st), 1).map(measure)));
        const texts = new Map(v.states.map((st) => [st.id, wrapName(label(st), inner)]));
        const W = Math.ceil(inner) + 32, H = 26 + 18 * Math.max(...[...texts.values()].map((x) => x.length)), GX = 60, perRow = Math.min(5, v.states.length), GY = 90;
        const rowsN = Math.ceil(v.states.length / perRow), maxSpan = Math.max(1, perRow - 1);
        const top0 = 40 + 26 * (maxSpan - 1);
        const height = top0 + 20 + rowsN * (H + GY) - GY + 40 + 26 * maxSpan;
        const P = new Map(v.states.map((s, i) => [s.id, { x: 20 + (i % perRow) * (W + GX), y: top0 + Math.floor(i / perRow) * (H + GY), i }]));
        const width = 40 + perRow * W + (perRow - 1) * GX;
        let s = `<defs><marker id="sa" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--muted)"/></marker></defs>`;
        v.transitions.forEach((t, k) => {
          const a = P.get(t.from), b = P.get(t.to);
          let d, lx, ly;
          if (t.from === t.to) { d = `M${a.x + W - 30} ${a.y} C${a.x + W - 30} ${a.y - 40}, ${a.x + W + 10} ${a.y - 40}, ${a.x + W - 6} ${a.y + 2}`; lx = a.x + W - 10; ly = a.y - 34; }
          else {
            const up = b.i > a.i;
            const ax = a.x + W / 2, bx = b.x + W / 2;
            const ay = up ? a.y : a.y + H, by = up ? b.y : b.y + H;
            const bend = (up ? -1 : 1) * (34 + 26 * (Math.abs(b.i - a.i) - 1) + (k % 2) * 6);
            d = `M${ax} ${ay} C${ax} ${ay + bend}, ${bx} ${by + bend}, ${bx} ${by}`;
            lx = (ax + bx) / 2; ly = (ay + by) / 2 + bend * 0.75 + (up ? -2 : 12);
          }
          s += `<g class="msg t-${esc(t.tone || 'base')}"><path class="ln" d="${d}" marker-end="url(#sa)"/>${t.label ? `<text class="lbl" x="${lx}" y="${ly}" text-anchor="middle">${esc(t.label)}</text>` : ''}</g>`;
        });
        for (const st of v.states) {
          const p = P.get(st.id);
          s += `<g class="st t-${esc(st.tone || 'base')}${st.id === v.current ? ' cur' : ''}"><rect x="${p.x}" y="${p.y}" width="${W}" height="${H}" rx="22"/>${texts.get(st.id).map((line, i, all) => `<text x="${p.x + W / 2}" y="${p.y + H / 2 + 4.5 + (i - (all.length - 1) / 2) * 18}" text-anchor="middle">${esc(line)}</text>`).join('')}</g>`;
        }
        host.innerHTML = `<div class="tbl-wrap"><svg class="vsvg" viewBox="0 0 ${width} ${height}" style="min-width:${Math.min(width, 560)}px;max-width:${width}px">${s}</svg></div>${cap}`;
        break;
      }
      case 'sequence': {
        const CW = Math.ceil(Math.max(170, ...v.actors.map((a) => measure(a) + 40))), RH = 46, top = 20;
        const X = new Map(v.actors.map((a, i) => [a, 20 + i * CW + CW / 2]));
        const width = 40 + v.actors.length * CW;
        const height = top + 50 + v.messages.length * RH + 20;
        let s = `<defs><marker id="qa" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--muted)"/></marker></defs>`;
        for (const a of v.actors) {
          const x = X.get(a);
          s += `<g class="actor"><rect x="${x - CW / 2 + 10}" y="${top}" width="${CW - 20}" height="34" rx="6"/><text x="${x}" y="${top + 22}" text-anchor="middle">${esc(a)}</text></g><line class="life" x1="${x}" y1="${top + 34}" x2="${x}" y2="${height - 10}"/>`;
        }
        v.messages.forEach((m, i) => {
          const y = top + 70 + i * RH, x1 = X.get(m.from), x2 = X.get(m.to);
          const cls = `msg t-${esc(m.tone || 'base')}${m.async ? ' async' : ''}`;
          const lbl = `${m.tone === 'open' ? '? ' : ''}${esc(m.label || '')}`;
          if (x1 === x2) s += `<g class="${cls}"><path class="ln" d="M${x1} ${y} h40 v18 h-38" marker-end="url(#qa)"/><text class="lbl" x="${x1 + 46}" y="${y + 4}">${lbl}</text></g>`;
          else s += `<g class="${cls}"><line class="ln" x1="${x1}" y1="${y}" x2="${x2 + (x2 > x1 ? -3 : 3)}" y2="${y}" marker-end="url(#qa)"/><text class="lbl" x="${(x1 + x2) / 2}" y="${y - 7}" text-anchor="middle">${lbl}</text></g>`;
        });
        host.innerHTML = `<div class="tbl-wrap"><svg class="vsvg" viewBox="0 0 ${width} ${height}" style="min-width:${Math.min(width, 560)}px;max-width:${width}px">${s}</svg></div>${cap}`;
        break;
      }
      case 'custom': {
        host.innerHTML = '<div class="frame"><div></div></div>' + cap;
        mountFragment(host.querySelector('.frame > div'), v.file);
        break;
      }
      default:
        host.innerHTML = '';
    }
  }

  /* ---------- external discovery ---------- */
  function renderDiscovery() {
    const items = arr(spec.discovery);
    $('discovery').hidden = !items.length || state.onlyOpen;
    $('sources').innerHTML = items.map((d) => {
      const dim = focused() && arr(d.capabilities).length && !d.capabilities.includes(state.capability);
      return `<article class="source${dim ? ' dim' : ''}"><h3>${esc(d.name)}</h3><p>${esc(d.mechanism)}</p>${images[d.screenshot] ? `<img src="${images[d.screenshot]}" alt="${esc(`${d.name}: ${d.mechanism}`)}" loading="lazy">` : ''}<a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0])}</a></article>`;
    }).join('');
  }

  /* ---------- state + events ---------- */
  function renderAll() {
    if (state.onlyOpen && !questionsFor(state.node).length) {
      const open = arch.nodes.find((n) => questionsFor(n.id).length);
      if (open) { state.node = open.id; state.stack = []; }
    }
    renderContext();
    renderArchitecture();
    updateDetail();
    renderCriteria();
    renderScenarios();
    renderDiscovery();
  }
  // A capability shows its own changes first. The selection moves only when the
  // current node is not part of the capability.
  function setCapability(id) {
    state.capability = id;
    if (!focused() || inCapability(state.node)) return;
    const own = arch.nodes.filter((n) => inCapability(n.id));
    const next = own.find((n) => n.change !== 'reused') || own[0];
    if (next) { state.node = next.id; state.stack = []; }
  }
  function selectNode(id) {
    state.node = id;
    state.stack = [];
    renderArchitecture();
    renderDetail();
  }
  function goNode(id) {
    if (state.onlyOpen && !questionsFor(id).length) { state.onlyOpen = false; renderAll(); }
    selectNode(id);
    scrollTo($('architecture'));
  }
  // Open a definition. One that is already in the path closes everything above
  // it, so the path never loops.
  function openDefinition(key, level) {
    const at = state.stack.indexOf(key);
    if (key === `n:${state.node}`) state.stack = [];
    else if (at >= 0 && at < level) state.stack = state.stack.slice(0, at + 1);
    else state.stack = [...state.stack.slice(0, level), key];
    updateDetail();
    scrollTo($('nested'), 'nearest');
    $('nested')?.querySelector('[data-back]').focus({ preventScroll: true });
  }
  function goBack(level) {
    const from = state.stack[level];
    state.stack = state.stack.slice(0, level);
    updateDetail();
    keepFocus(`[data-def="${CSS.escape(from)}"][data-level="${level}"]`);
  }
  function goScenario(id) {
    if (state.onlyOpen && !isOpen(scById.get(id))) { state.onlyOpen = false; renderAll(); }
    state.scenario = id;
    renderScenarios();
    scrollTo($('scenarios'));
  }
  function goCriterion(id) {
    if (state.onlyOpen && derived.marker[id] !== '?') state.onlyOpen = false;
    if (!state.openAc.includes(id)) state.openAc.push(id);
    renderAll();
    const el = $(id.toLowerCase());
    scrollTo(el, 'center');
    flash(el);
  }
  // Rendering replaces the clicked button: give the focus back.
  const keepFocus = (selector) => document.querySelector(selector)?.focus({ preventScroll: true });

  document.addEventListener('click', (ev) => {
    const t = ev.target.closest('button,[data-node]');
    if (!t) return;
    const d = t.dataset;
    if (d.cap !== undefined) { setCapability(d.cap); renderAll(); keepFocus(`[data-cap="${CSS.escape(d.cap)}"]`); }
    else if (d.node !== undefined) { selectNode(d.node); keepFocus(`[data-node="${CSS.escape(d.node)}"]`); }
    else if (d.def !== undefined) openDefinition(d.def, Number(d.level));
    else if (d.back !== undefined) goBack(Number(d.back));
    else if (d.view !== undefined) { state.view = d.view; renderArchitecture(); keepFocus(`[data-view="${d.view}"]`); }
    else if (d.diff !== undefined) { state.diff = d.diff === 'true'; updateDetail(); keepFocus(`[data-diff="${d.diff}"]`); }
    else if (d.ac !== undefined) {
      state.openAc = state.openAc.includes(d.ac) ? state.openAc.filter((x) => x !== d.ac) : [...state.openAc, d.ac];
      renderCriteria();
      keepFocus(`[data-ac="${d.ac}"]`);
    } else if (d.sc !== undefined) { state.scenario = d.sc; renderScenarios(); keepFocus(`[data-sc="${d.sc}"]`); }
    else if (d.alt !== undefined) {
      // Explore only: showing an option never changes the spec. A second click returns to the base state.
      const next = state.alt[state.scenario] === d.alt ? '' : d.alt;
      state.alt[state.scenario] = next;
      renderScenarios();
      keepFocus(next ? `[data-alt="${CSS.escape(next)}"]` : `[data-alt="${CSS.escape(d.alt)}"]`);
    }
    else if (d.gotoSc !== undefined) goScenario(d.gotoSc);
    else if (d.gotoAc !== undefined) goCriterion(d.gotoAc);
    else if (d.gotoNode !== undefined) goNode(d.gotoNode);
  });
  $('arch').addEventListener('keydown', (ev) => {
    const g = ev.target.closest('[data-node]');
    if (g && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); selectNode(g.dataset.node); keepFocus(`[data-node="${CSS.escape(g.dataset.node)}"]`); }
  });
  $('only-open').addEventListener('change', (ev) => { state.onlyOpen = ev.target.checked; renderAll(); });

  /* Deep links: #ac-3, #s-2 or #<node-id>. Plain names only. */
  function fromHash() {
    let h = '';
    try { h = decodeURIComponent(location.hash.slice(1)).toLowerCase(); } catch { /* not our link */ }
    if (!h) return;
    const find = (map) => [...map.keys()].find((id) => id.toLowerCase() === h);
    const ac = find(critById), sc = find(scById), nd = find(nodes);
    if (ac) goCriterion(ac); else if (sc) goScenario(sc); else if (nd) goNode(nd);
  }
  addEventListener('hashchange', fromHash);

  /* Keep the reader's place when a new version reloads the page. */
  const hot = window.claude?.hot;
  function start(saved) {
    if (saved && typeof saved === 'object') {
      const kept = saved.capability ?? saved.module; // "module": a page saved by an older version
      if (kept === 'all' || capById.has(kept)) state.capability = kept;
      state.onlyOpen = !!saved.onlyOpen;
      state.diff = !!saved.diff;
      if (saved.view === 'advanced' && hasAdvanced()) state.view = 'advanced';
      if (nodes.has(saved.node)) state.node = saved.node;
      state.stack = arr(saved.stack).filter((k) => typeof k === 'string' && derived.views[k]);
      if (scById.has(saved.scenario)) state.scenario = saved.scenario;
      state.openAc = arr(saved.openAc).filter((c) => critById.has(c));
    }
    renderHeader();
    renderAll();
    fromHash();
  }
  try { hot?.snapshot?.(() => JSON.parse(JSON.stringify({ ...state, alt: {} }))); } catch { /* optional runtime */ }
  if (hot?.ready) hot.ready(start); else start(hot?.data ?? null);
}
