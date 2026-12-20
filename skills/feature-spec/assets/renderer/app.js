/* Feature Design — immutable renderer runtime.
   Reads #hfa-data and renders every section. Feature content is data;
   this file never changes per feature. Vanilla JS, no dependencies. */
{
  const DATA = JSON.parse(document.getElementById('hfa-data').textContent);
  const { spec, derived, fragments, images, t: T = {}, lang = 'en' } = DATA;
  /* UI text comes from assets/renderer/strings.json via the data block. */
  const tr = (key, vars = {}) => String(T[key] ?? key).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  const plural = (key, n) => {
    const forms = T[key] || [key];
    const i = lang === 'cs' ? (n === 1 ? 0 : n >= 2 && n <= 4 ? 1 : 2) : n === 1 ? 0 : 1;
    return String(forms[Math.min(i, forms.length - 1)]).replace('{n}', n);
  };
  const word = (group, v) => T[group]?.[v] ?? v;
  const arr = (v) => (Array.isArray(v) ? v : []);
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const CHANGE = { new: '+', modified: '~', reused: '=' };
  const SYM_STATUS = { existing: '=', modified: '~', proposed: '+' };
  const SYM_CLASS = { existing: 'reused', modified: 'modified', proposed: 'new' };

  const arch = spec.architecture || { clusters: [], nodes: [], edges: [] };
  const modules = arr(spec.modules);
  const nodes = new Map(arr(arch.nodes).map((n) => [n.id, n]));
  const symbols = arr(spec.symbols);
  const symById = new Map(symbols.map((s) => [s.id, s]));
  const symByName = new Map(symbols.map((s) => [s.name, s]));
  const criteria = arr(spec.criteria);
  const critById = new Map(criteria.map((c) => [c.id, c]));
  const scenarios = arr(spec.scenarios);
  const scById = new Map(scenarios.map((s) => [s.id, s]));
  const questions = new Map(arr(spec.questions).map((q) => [q.id, q]));
  const unresolved = new Set(derived.unresolved);

  const state = {
    module: 'all',
    onlyOpen: false,
    node: arr(arch.nodes).find((n) => n.change !== 'reused')?.id || arr(arch.nodes)[0]?.id || null,
    stack: [],
    scenario: scenarios[0]?.id || null,
    alt: {},
    openAc: [],
  };

  /* ---------- helpers ---------- */
  const moduleName = (id) => modules.find((m) => m.id === id)?.name || id;
  const inModule = (nodeId) => state.module !== 'all' && arr(modules.find((m) => m.id === state.module)?.nodes).includes(nodeId);
  const questionsFor = (id) => (derived.questionsByTarget[id] || []).map((q) => questions.get(q)).filter(Boolean);
  const modTags = (ids) => ids.map((id) => `<span class="tag${id === state.module ? ' on' : ''}" title="${esc(moduleName(id))}">${esc(id)}</span>`).join('');
  const qBlock = (id) =>
    questionsFor(id)
      .map((q) => `<p class="qline"><span class="mk mk-open" aria-label="${esc(tr('leg_question'))}">?</span><span><b>${esc(q.id)}</b> ${esc(q.text)}${q.options?.length ? `<br><span class="opts">${esc(tr('options'))}: ${q.options.map(esc).join(' · ')}</span>` : ''}${q.recommendation ? `<br><span class="opts">${esc(tr('recommendation'))}: ${esc(q.recommendation)}</span>` : ''}</span></p>`)
      .join('');
  const proposedTag = () => `<span class="tag proposed">${esc(tr('proposed'))}</span>`;
  const openMark = () => `<span class="mk mk-open" title="${esc(tr('unresolved'))}">?</span>`;
  const statusTag = (s) => (s === 'proposed' ? proposedTag() : s === 'open' ? openMark() : '');
  const flash = (el) => { if (!el) return; el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); };
  const scrollTo = (el) => el?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });

  /* ---------- fragments (preview, custom visuals) in shadow DOM ---------- */
  function mountFragment(host, file) {
    const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
    root.innerHTML = fragments[file] || '';
    const fn = window.HFA_FRAGMENT_JS[file];
    if (fn) {
      try { fn(root, host); } catch (e) { root.innerHTML += `<p style="color:#c0261c;font:14px system-ui">${esc(tr('fragment_error', { file }))}: ${esc(e.message)}</p>`; }
    }
  }

  /* ---------- header + preview (independent of context) ---------- */
  function renderHeader() {
    $('title').textContent = spec.title;
    $('definition').textContent = spec.definition;
    const openQ = arr(spec.questions).length;
    const bits = [
      spec.updated && tr('updated', { date: spec.updated }),
      modules.length && plural('n_modules', modules.length),
      criteria.length && plural('n_criteria', criteria.length),
      openQ && plural('n_questions', openQ),
    ].filter(Boolean);
    $('meta').textContent = bits.join(' · ');
    if (spec.preview) {
      $('preview').hidden = false;
      const p = spec.preview;
      $('preview-note').textContent = p.fidelity === 'approximation' ? (p.basis ? tr('approx_of', { basis: p.basis }) : tr('approx')) : p.basis ? tr('built_on', { basis: p.basis }) : tr('built_on_default');
      mountFragment($('preview-host'), p.file);
    }
  }

  /* ---------- context bar ---------- */
  function renderContext() {
    const ctx = $('context');
    const hasSpecSections = nodes.size || criteria.length || scenarios.length;
    ctx.hidden = !hasSpecSections;
    const opts = [{ id: 'all', name: tr('entire') }, ...modules];
    $('module').innerHTML = opts
      .map((m) => `<button type="button" role="radio" aria-checked="${m.id === state.module}" data-mod="${esc(m.id)}">${m.id === 'all' ? '' : `<span class="mid">${esc(m.id)}</span>`}${esc(m.name)}</button>`)
      .join('');
    $('module').hidden = !modules.length;
    document.querySelector('.ctx-label').hidden = !modules.length;
    $('only-open').checked = state.onlyOpen;
    $('open-count').textContent = unresolved.size ? `(${unresolved.size})` : '';
  }

  /* ---------- architecture ---------- */
  const COL_W = 236, NODE_W = 196, NODE_H = 48, GAP_Y = 14, GAP_X = 90, HEAD = 34, PAD = 12;
  let layout = null;
  function computeLayout() {
    const pos = new Map();
    const cols = arr(arch.clusters).map((c, i) => {
      const members = arr(arch.nodes).filter((n) => n.cluster === c.id);
      members.forEach((n, j) => pos.set(n.id, { x: PAD + i * (COL_W + GAP_X) + (COL_W - NODE_W) - 12, y: PAD + HEAD + j * (NODE_H + GAP_Y), col: i }));
      return { c, x: PAD + i * (COL_W + GAP_X), h: HEAD + Math.max(1, members.length) * (NODE_H + GAP_Y) + 4 };
    });
    const height = PAD * 2 + Math.max(0, ...cols.map((c) => c.h));
    const width = PAD * 2 + cols.length * COL_W + Math.max(0, cols.length - 1) * GAP_X;
    return { pos, cols, width, height };
  }
  function edgePath(a, b) {
    if (a.col === b.col) {
      // Same cluster: curve on the left side, away from cross-cluster edges.
      const x = a.x, y1 = a.y + NODE_H / 2, y2 = b.y + NODE_H / 2, bend = 14 + Math.min(10, Math.abs(y2 - y1) / 12);
      return { d: `M${x} ${y1} C${x - bend} ${y1}, ${x - bend} ${y2}, ${x - 2} ${y2}`, lx: x - bend, ly: (y1 + y2) / 2, side: true };
    }
    const fwd = b.col > a.col;
    const x1 = fwd ? a.x + NODE_W : a.x, x2 = fwd ? b.x - 2 : b.x + NODE_W + 2;
    const y1 = a.y + NODE_H / 2, y2 = b.y + NODE_H / 2, mx = (x1 + x2) / 2;
    return { d: `M${x1} ${y1} C${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`, lx: mx, ly: (y1 + y2) / 2 - 6 };
  }
  function renderArchitecture() {
    const sec = $('architecture');
    if (!nodes.size) { sec.hidden = true; return; }
    sec.hidden = false;
    layout ??= computeLayout();
    const { pos, cols, width, height } = layout;
    const svg = $('arch');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);
    const nodeHl = (n) => (state.module === 'all' ? n.change !== 'reused' : inModule(n.id));
    const modEdges = new Set(state.module === 'all' ? [] : derived.moduleEdges[state.module] || []);
    const edgeHl = (e) => (state.module === 'all' ? (e.change ? e.change !== 'reused' : nodeHl(nodes.get(e.from)) && nodeHl(nodes.get(e.to))) : modEdges.has(e.id));
    const nodeDim = (n) => n.id !== state.node && ((state.module !== 'all' && !inModule(n.id)) || (state.onlyOpen && !unresolved.has(n.id)));
    let out = `<defs>
      <marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--muted)"/></marker>
      <marker id="ahl" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--accent)"/></marker></defs>`;
    for (const col of cols) {
      out += `<g><rect class="cl-bg" x="${col.x}" y="${PAD}" width="${COL_W}" height="${col.h}" rx="10"/><text class="cl-name" x="${col.x + 12}" y="${PAD + 21}">${esc(col.c.name)}${col.c.kind ? ` · ${esc(word('cluster_kind', col.c.kind))}` : ''}</text></g>`;
    }
    for (const e of arr(arch.edges)) {
      const a = pos.get(e.from), b = pos.get(e.to);
      if (!a || !b) continue;
      const hl = edgeHl(e);
      const touchesSel = e.from === state.node || e.to === state.node;
      const dim = (state.module !== 'all' && !hl) || (state.onlyOpen && !unresolved.has(e.from) && !unresolved.has(e.to));
      const p = edgePath(a, b);
      const showLabel = e.label && !p.side && (hl || touchesSel);
      out += `<g class="edge${hl ? ' hl' : ''}${dim ? ' dim' : ''} ${esc(e.change || '')}"><path d="${p.d}" marker-end="url(#${hl ? 'ahl' : 'ah'})"/>${showLabel ? `<text x="${p.lx}" y="${p.ly}" text-anchor="middle">${esc(e.label)}</text>` : ''}<title>${esc(nodes.get(e.from).name)} → ${esc(nodes.get(e.to).name)}${e.label ? `: ${esc(e.label)}` : ''}</title></g>`;
    }
    for (const n of arr(arch.nodes)) {
      const p = pos.get(n.id);
      if (!p) continue;
      const cls = ['node', n.change, nodeHl(n) ? 'hl' : '', n.id === state.node ? 'sel' : '', nodeDim(n) ? 'dim' : ''].join(' ');
      const name = n.name.length > 22 ? n.name.slice(0, 21) + '…' : n.name;
      const mods = state.module === 'all' ? (derived.modulesByNode[n.id] || []).join(' ') : '';
      const hasQ = questionsFor(n.id).length > 0;
      out += `<g class="${cls}" data-node="${esc(n.id)}" tabindex="0" role="button" aria-pressed="${n.id === state.node}" aria-label="${esc(tr('component_aria', { change: word('change', n.change), name: n.name }))}">
        <rect x="${p.x}" y="${p.y}" width="${NODE_W}" height="${NODE_H}" rx="8"/>
        <text class="sym ${n.change}" x="${p.x + 12}" y="${p.y + 21}">${CHANGE[n.change]}</text>
        <text x="${p.x + 28}" y="${p.y + 21}">${esc(name)}</text>
        ${mods ? `<text class="mods" x="${p.x + NODE_W - 10}" y="${p.y + 39}" text-anchor="end">${esc(mods)}</text>` : ''}
        ${hasQ ? `<text class="q" x="${p.x + NODE_W - 12}" y="${p.y + 21}" text-anchor="end">?</text>` : ''}
        <title>${esc(n.name)}${n.path ? `\n${esc(n.path)}` : ''}</title></g>`;
    }
    svg.innerHTML = out;
  }

  /* ---------- implementation explorer ---------- */
  const COMMENT = /^(py|python|sh|bash|yaml|yml|rb|ruby|toml|hcl|tf)$/i;
  function highlight(code, lang, selfName) {
    const hash = COMMENT.test(lang || '');
    const names = new Set(symbols.map((s) => s.name).filter((n) => n !== selfName));
    const tok = new RegExp(`(${hash ? '#.*$' : '//.*$|--\\s.*$'})|("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|\`[^\`]*\`)|([A-Za-z_$][\\w$]*(?:\\.[A-Za-z_$][\\w$]*)*)`, 'g');
    const linkIdent = (id) => {
      if (names.has(id)) return `<button type="button" class="sym" data-sym="${esc(symByName.get(id).id)}">${esc(id)}</button>`;
      if (id.includes('.')) return id.split('.').map((part) => (names.has(part) ? linkIdent(part) : esc(part))).join('.');
      return esc(id);
    };
    return code.split('\n').map((raw) => {
      let cls = '', g = '';
      let line = raw;
      if (/^\+( |$)/.test(raw)) { cls = 'add'; g = '+'; line = raw.slice(2); }
      else if (/^~( |$)/.test(raw)) { cls = 'mod'; g = '~'; line = raw.slice(2); }
      let html = '', last = 0;
      line.replace(tok, (m, com, str, id, at) => {
        html += esc(line.slice(last, at));
        html += com ? `<span class="c">${esc(com)}</span>` : str ? `<span class="s">${esc(str)}</span>` : linkIdent(id);
        last = at + m.length;
        return m;
      });
      html += esc(line.slice(last));
      return `<span class="ln ${cls}"><span class="g" aria-hidden="true">${g}</span>${html || ' '}</span>`;
    }).join('');
  }
  const CODE_KEY = `<p class="code-key">${tr('code_key')}</p>`;
  function renderExplorer() {
    const sec = $('explorer');
    if (!nodes.size) { sec.hidden = true; return; }
    sec.hidden = false;
    const n = nodes.get(state.node);
    const body = $('explorer-body');
    if (!n) { body.innerHTML = `<div class="exp exp-empty">${esc(tr('select_component'))}</div>`; return; }
    const crumbs = [`${state.stack.length ? `<button type="button" data-crumb="-1">${esc(n.name)}</button>` : `<span class="here">${esc(n.name)}</span>`}`];
    state.stack.forEach((sid, i) => {
      const s = symById.get(sid);
      crumbs.push('<span class="sep">›</span>');
      crumbs.push(i === state.stack.length - 1 ? `<span class="here">${esc(s.name)}</span>` : `<button type="button" data-crumb="${i}">${esc(s.name)}</button>`);
    });
    let inner = `<div class="crumbs" aria-label="${esc(tr('crumbs_aria'))}">${crumbs.join('')}</div>`;
    const top = state.stack.length ? symById.get(state.stack[state.stack.length - 1]) : null;
    if (top) {
      inner += `<div class="exp-head"><span class="mk mk-${SYM_CLASS[top.status]}" title="${esc(word('symbol_status', top.status))}">${SYM_STATUS[top.status]}</span><h3>${esc(top.name)}</h3><span class="tag">${esc(word('symbol_kind', top.kind))}</span><span class="tag${top.status === 'proposed' ? ' proposed' : ''}">${esc(word('symbol_status', top.status))}</span>${top.path ? `<span class="path">${esc(top.path)}</span>` : ''}</div>`;
      if (top.summary) inner += `<p class="exp-sum">${esc(top.summary)}</p>`;
      if (top.signature) inner += `<ul class="contracts"><li>${esc(top.signature)}</li></ul>`;
      if (top.code) inner += CODE_KEY + `<pre class="code"><code>${highlight(top.code, top.lang, top.name)}</code></pre>`;
      inner += `<div class="exp-qs">${qBlock(top.id)}</div>`;
    } else {
      const mods = derived.modulesByNode[n.id] || [];
      inner += `<div class="exp-head"><span class="mk mk-${n.change}" title="${esc(word('change', n.change))}">${CHANGE[n.change]}</span><h3>${esc(n.name)}</h3>${n.path ? `<span class="path">${esc(n.path)}</span>` : ''}</div>`;
      if (mods.length) inner += `<div class="exp-mods">${modTags(mods)}</div>`;
      if (n.summary) inner += `<p class="exp-sum">${esc(n.summary)}</p>`;
      if (arr(n.contracts).length) inner += `<ul class="contracts">${n.contracts.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>`;
      if (n.impl) inner += CODE_KEY + `<pre class="code"><code>${highlight(n.impl.code, n.impl.lang)}</code></pre>`;
      else if (n.change === 'reused') inner += `<p class="exp-sum" style="color:var(--ink-2)">${esc(tr('reused_note'))}</p>`;
      inner += `<div class="exp-qs">${qBlock(n.id)}</div>`;
    }
    body.innerHTML = `<div class="exp">${inner}</div>`;
  }

  /* ---------- acceptance criteria ---------- */
  function renderCriteria() {
    const sec = $('criteria');
    if (!criteria.length) { sec.hidden = true; return; }
    sec.hidden = false;
    const covers = (c) => state.module !== 'all' && derived.coverage[c.id].includes(state.module);
    $('ac-list').innerHTML = criteria
      .filter((c) => !state.onlyOpen || unresolved.has(c.id))
      .map((c) => {
        const mk = derived.marker[c.id];
        const open = state.openAc.includes(c.id);
        const cls = ['ac', covers(c) ? 'cov' : '', state.module !== 'all' && !covers(c) ? 'out' : ''].join(' ');
        const marker = mk === '?' ? openMark() : mk === '!' ? `<span class="mk mk-gap" title="${esc(tr('gap_title'))}">!</span>` : '<span></span>';
        let more = '';
        if (open) {
          const scs = derived.scenariosByCriterion[c.id] || [];
          const nodesOf = arr(c.nodes).map((id) => nodes.get(id)).filter(Boolean);
          more = `<div class="ac-more">
            ${c.status === 'proposed' ? `<p>${proposedTag()} ${esc(tr('not_confirmed'))}</p>` : ''}
            ${c.source ? `<p><b>${esc(tr('source'))}</b> ${esc(c.source)}</p>` : ''}
            <p class="links"><b>${esc(tr('scenarios'))}</b> ${scs.length ? scs.map((s) => `<button type="button" class="linkbtn" data-goto-sc="${esc(s)}">${esc(s)} ${esc(scById.get(s).title)}</button>`).join('') : `<span>${esc(tr('none_yet'))}</span>`}</p>
            ${nodesOf.length ? `<p class="links"><b>${esc(tr('lives_in'))}</b> ${nodesOf.map((n) => `<button type="button" class="linkbtn" data-goto-node="${esc(n.id)}">${CHANGE[n.change]} ${esc(n.name)}</button>`).join('')}</p>` : ''}
            ${derived.claimed[c.id].length !== derived.coverage[c.id].length ? `<p><span class="mk mk-gap">!</span> ${esc(tr('claimed_gap', { modules: derived.claimed[c.id].filter((m) => !derived.coverage[c.id].includes(m)).join(', ') }))}</p>` : ''}
            ${qBlock(c.id)}
          </div>`;
        }
        return `<li class="${cls}" id="${esc(c.id.toLowerCase())}"><button type="button" aria-expanded="${open}" data-ac="${esc(c.id)}">${marker}<span class="id">${esc(c.id)}</span><span class="txt">${esc(c.text)} ${c.status === 'proposed' ? proposedTag() : ''}</span><span class="mods">${modTags(derived.coverage[c.id])}</span></button>${more}</li>`;
      })
      .join('') || `<li class="ac"><p style="padding:12px 4px;color:var(--ink-2)">${esc(tr('no_open_criteria'))}</p></li>`;
  }

  /* ---------- scenarios ---------- */
  function scenarioInModule(s) {
    if (state.module === 'all') return true;
    return arr(s.criteria).some((c) => derived.coverage[c]?.includes(state.module));
  }
  function renderScenarios() {
    const sec = $('scenarios');
    if (!scenarios.length) { sec.hidden = true; return; }
    sec.hidden = false;
    const visible = scenarios.filter((s) => !state.onlyOpen || unresolved.has(s.id));
    const current = visible.find((s) => s.id === state.scenario) || visible[0];
    $('sc-tabs').innerHTML = visible
      .map((s) => `<button type="button" role="tab" aria-selected="${s.id === current?.id}" class="${scenarioInModule(s) ? '' : 'dim'}" data-sc="${esc(s.id)}"><span class="sid">${esc(s.id)} · ${esc(word('scenario_kind', s.kind))}${unresolved.has(s.id) ? ' · ?' : ''}</span><span class="stitle">${esc(s.title)}</span></button>`)
      .join('');
    const card = $('sc-card');
    if (!current) { card.innerHTML = `<p style="color:var(--ink-2)">${esc(tr('no_open_scenarios'))}</p>`; return; }
    const altId = state.alt[current.id];
    const alt = arr(current.alternatives).find((a) => a.id === altId);
    const then = alt ? alt.then : current.then;
    const visual = alt ? alt.visual || current.visual : current.visual;
    card.innerHTML = `
      <div class="sc-top"><span class="tag">${esc(current.id)}</span><span class="tag">${esc(word('scenario_kind', current.kind))}</span>${statusTag(current.status)}<h3>${esc(current.title)}</h3></div>
      <dl class="gwt"><dt>${esc(tr('given'))}</dt><dd>${esc(current.given)}</dd><dt>${esc(tr('when'))}</dt><dd>${esc(current.when)}</dd><dt>${esc(tr('then'))}</dt>${then == null ? `<dd class="unres">${esc(tr('not_decided'))}</dd>` : `<dd>${esc(then)}</dd>`}</dl>
      ${arr(current.alternatives).length ? `<div class="alts"><span>${esc(tr('explore'))}</span><button type="button" aria-pressed="${!alt}" data-alt="">${esc(tr(current.then == null ? 'undecided' : 'as_specified'))}</button>${current.alternatives.map((a) => `<button type="button" aria-pressed="${a.id === altId}" data-alt="${esc(a.id)}">${esc(a.label)}</button>`).join('')}${alt ? `<p class="alt-note">${esc(tr('alt_note'))}</p>` : ''}</div>` : ''}
      <div class="vis" id="sc-vis"></div>
      <div class="sc-links"><span>${esc(tr('criteria'))}</span>${arr(current.criteria).map((c) => `<button type="button" class="linkbtn" data-goto-ac="${esc(c)}">${derived.marker[c] ? esc(derived.marker[c]) + ' ' : ''}${esc(c)}</button>`).join('') || `<span>${esc(tr('none'))}</span>`}</div>
      ${qBlock(current.id)}`;
    if (visual) renderVisual(visual, $('sc-vis'));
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
        const table = (t, other) => `<div><h4>${esc(t.label || '')}</h4><div class="tbl-wrap"><table class="tbl"><thead><tr>${t.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${t.rows.map((r, i) => `<tr>${r.map((cell, j) => `<td class="${other && other.rows[i] && other.rows[i][j] !== cell ? 'diff' : ''}">${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
        host.innerHTML = `<div class="cmp">${table({ label: tr('before'), ...v.before })}${table({ label: tr('after'), ...v.after }, v.before)}</div>${cap}`;
        break;
      }
      case 'matrix': {
        const cls = (c) => (c === '✓' || c === 'yes' ? 'yes' : c === '—' || c === '-' || c === 'no' ? 'no' : c === '?' ? 'q' : '');
        host.innerHTML = `${v.title ? `<p class="mx-cap">${esc(v.title)}</p>` : ''}<div class="tbl-wrap"><table class="tbl"><thead><tr><th></th>${v.cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${v.rows.map((r, i) => `<tr><th>${esc(r)}</th>${v.cells[i].map((c) => `<td class="${cls(c)}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${cap}`;
        break;
      }
      case 'tree': {
        const li = (n) => `<li><span class="tn t-${esc(n.tone || 'base')}">${esc(n.label)}</span>${n.children?.length ? `<ul>${n.children.map(li).join('')}</ul>` : ''}</li>`;
        host.innerHTML = `<ul class="tree">${li(v.root)}</ul>${cap}`;
        break;
      }
      case 'states': {
        const W = 150, H = 44, GX = 60, perRow = Math.min(5, v.states.length), GY = 90;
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
          s += `<g class="st t-${esc(st.tone || 'base')}${st.id === v.current ? ' cur' : ''}"><rect x="${p.x}" y="${p.y}" width="${W}" height="${H}" rx="22"/><text x="${p.x + W / 2}" y="${p.y + 27}" text-anchor="middle">${st.tone === 'open' ? '? ' : st.tone === 'conflict' ? '! ' : ''}${esc(st.label)}</text></g>`;
        }
        host.innerHTML = `<div class="tbl-wrap"><svg class="vsvg" viewBox="0 0 ${width} ${height}" style="min-width:${Math.min(width, 560)}px;max-width:${width}px">${s}</svg></div>${cap}`;
        break;
      }
      case 'sequence': {
        const CW = 170, RH = 46, top = 20;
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
          const lbl = `${m.tone === 'open' ? '? ' : m.tone === 'conflict' ? '! ' : ''}${esc(m.label || '')}`;
          if (x1 === x2) s += `<g class="${cls}"><path class="ln" d="M${x1} ${y} h40 v18 h-38" marker-end="url(#qa)"/><text class="lbl" x="${x1 + 46}" y="${y + 4}">${lbl}</text></g>`;
          else s += `<g class="${cls}"><line class="ln" x1="${x1}" y1="${y}" x2="${x2 + (x2 > x1 ? -3 : 3)}" y2="${y}" marker-end="url(#qa)"/><text class="lbl" x="${(x1 + x2) / 2}" y="${y - 7}" text-anchor="middle">${lbl}</text></g>`;
        });
        host.innerHTML = `<div class="tbl-wrap"><svg class="vsvg" viewBox="0 0 ${width} ${height}" style="min-width:${Math.min(width, 560)}px;max-width:${width}px">${s}</svg></div>${cap}`;
        break;
      }
      case 'custom': {
        host.innerHTML = '<div class="preview-frame"><div></div></div>' + cap;
        mountFragment(host.querySelector('.preview-frame > div'), v.file);
        break;
      }
      default:
        host.innerHTML = '';
    }
  }

  /* ---------- external discovery ---------- */
  function renderDiscovery() {
    const items = arr(spec.discovery);
    $('discovery').hidden = !items.length;
    $('dis-list').innerHTML = items
      .map((d) => {
        const mods = arr(d.modules);
        const dim = state.module !== 'all' && mods.length && !mods.includes(state.module);
        return `<li class="dis${dim ? ' dim' : ''}"><h3>${esc(d.name)}</h3><p>${esc(d.mechanism)}</p><div class="row">${modTags(mods)}<a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.url.replace(/^https?:\/\//, ''))}</a></div>${d.screenshot && images[d.screenshot] ? `<img src="${images[d.screenshot]}" alt="${esc(`${d.name}: ${d.mechanism}`)}" loading="lazy">` : ''}</li>`;
      })
      .join('');
  }

  /* ---------- state + events ---------- */
  function renderAll() {
    renderContext();
    renderArchitecture();
    renderExplorer();
    renderCriteria();
    renderScenarios();
    renderDiscovery();
  }
  function selectNode(id, scroll) {
    if (!nodes.has(id)) return;
    state.node = id;
    state.stack = [];
    renderArchitecture();
    renderExplorer();
    if (scroll) { scrollTo($('architecture')); flash($('explorer-body').firstElementChild); }
  }
  function goScenario(id) {
    if (!scById.has(id)) return;
    if (state.onlyOpen && !unresolved.has(id)) { state.onlyOpen = false; renderAll(); }
    state.scenario = id;
    renderScenarios();
    scrollTo($('scenarios'));
    flash($('sc-card'));
  }
  function goCriterion(id) {
    if (!critById.has(id)) return;
    if (state.onlyOpen && !unresolved.has(id)) state.onlyOpen = false;
    if (!state.openAc.includes(id)) state.openAc.push(id);
    renderAll();
    const el = $(id.toLowerCase());
    scrollTo(el);
    flash(el);
  }

  document.addEventListener('click', (ev) => {
    const t = ev.target.closest('button,[data-node]');
    if (!t) return;
    const d = t.dataset;
    if (d.mod !== undefined) { state.module = d.mod; renderAll(); }
    else if (d.node !== undefined) selectNode(d.node, false);
    else if (d.sym !== undefined) { state.stack.push(d.sym); renderExplorer(); }
    else if (d.crumb !== undefined) { state.stack = state.stack.slice(0, Number(d.crumb) + 1); renderExplorer(); }
    else if (d.ac !== undefined) {
      state.openAc = state.openAc.includes(d.ac) ? state.openAc.filter((x) => x !== d.ac) : [...state.openAc, d.ac];
      renderCriteria();
    } else if (d.sc !== undefined) { state.scenario = d.sc; renderScenarios(); }
    else if (d.alt !== undefined) { state.alt[state.scenario] = d.alt || undefined; renderScenarios(); }
    else if (d.gotoSc !== undefined) goScenario(d.gotoSc);
    else if (d.gotoAc !== undefined) goCriterion(d.gotoAc);
    else if (d.gotoNode !== undefined) selectNode(d.gotoNode, true);
  });
  $('arch').addEventListener('keydown', (ev) => {
    const g = ev.target.closest('[data-node]');
    if (g && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); selectNode(g.dataset.node, false); $('arch').querySelector(`[data-node="${CSS.escape(g.dataset.node)}"]`)?.focus(); }
  });
  $('only-open').addEventListener('change', (ev) => { state.onlyOpen = ev.target.checked; renderAll(); });
  $('sc-tabs').addEventListener('keydown', (ev) => {
    if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
    const tabs = [...$('sc-tabs').querySelectorAll('button')];
    const i = tabs.findIndex((b) => b.getAttribute('aria-selected') === 'true');
    const next = tabs[(i + (ev.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
    if (next) { state.scenario = next.dataset.sc; renderScenarios(); $('sc-tabs').querySelector(`[data-sc="${CSS.escape(next.dataset.sc)}"]`)?.focus(); }
  });

  /* Deep links: #ac-3, #s-2 or #<node-id>. Plain names only. */
  function fromHash() {
    const h = decodeURIComponent(location.hash.slice(1)).toLowerCase();
    if (!h) return;
    const ac = criteria.find((c) => c.id.toLowerCase() === h);
    const sc = scenarios.find((s) => s.id.toLowerCase() === h);
    const nd = arr(arch.nodes).find((n) => n.id.toLowerCase() === h);
    if (ac) goCriterion(ac.id); else if (sc) goScenario(sc.id); else if (nd) selectNode(nd.id, true);
  }
  addEventListener('hashchange', fromHash);

  /* Keep the reader's place when a new version reloads the page. */
  const hot = window.claude?.hot;
  function start(saved) {
    if (saved && typeof saved === 'object') {
      if (saved.module === 'all' || modules.some((m) => m.id === saved.module)) state.module = saved.module;
      state.onlyOpen = !!saved.onlyOpen;
      if (nodes.has(saved.node)) state.node = saved.node;
      state.stack = arr(saved.stack).filter((s) => symById.has(s));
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
