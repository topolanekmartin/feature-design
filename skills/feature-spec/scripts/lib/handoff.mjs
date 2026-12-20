// Implementation handoff: spec -> Markdown brief for an implementing agent
// (for example superpowers:writing-plans). Deterministic. Contains only
// confirmed or explicitly marked content; open items are listed as blockers.

import { validateSpec } from './validate.mjs';

const list = (v) => (Array.isArray(v) ? v : []);
const CHANGE = { new: '+', modified: '~', reused: '=' };

export function buildHandoff(spec, { moduleId, specPath } = {}) {
  const { errors, derived } = validateSpec(spec);
  if (errors.length) throw new Error(`spec has errors; run validate first:\n- ${errors.join('\n- ')}`);
  const modules = list(spec.modules);
  const chosen = moduleId ? modules.filter((m) => m.id === moduleId) : modules;
  if (moduleId && !chosen.length) throw new Error(`unknown module "${moduleId}"`);

  const nodes = new Map(list(spec.architecture?.nodes).map((n) => [n.id, n]));
  const criteria = new Map(list(spec.criteria).map((c) => [c.id, c]));
  const scenarios = new Map(list(spec.scenarios).map((s) => [s.id, s]));
  const questions = new Map(list(spec.questions).map((q) => [q.id, q]));
  const symbols = list(spec.symbols);

  const out = [];
  out.push(`# Implementation handoff: ${spec.title}`, '');
  out.push(spec.definition, '');
  const src = [specPath && `Source of truth: \`${specPath}\``, spec.publication?.url && `Artifact: ${spec.publication.url}`].filter(Boolean);
  if (src.length) out.push(src.join(' · '), '');
  out.push('Rules for the implementer:', '');
  out.push('- Build only what this handoff lists. Coverage means planned responsibility, not finished work.');
  out.push('- Items marked `?` are not decided. Do not invent their behaviour; ask the owner.');
  out.push('- Each acceptance criterion needs a test that shows its scenarios.', '');

  const scopeIds = new Set();
  for (const m of chosen) {
    list(m.nodes).forEach((id) => scopeIds.add(id));
    list(m.criteria).forEach((id) => scopeIds.add(id));
    list(m.criteria).forEach((id) => derived.scenariosByCriterion[id]?.forEach((s) => scopeIds.add(s)));
  }
  if (!modules.length) {
    nodes.forEach((_, id) => scopeIds.add(id));
    criteria.forEach((_, id) => scopeIds.add(id));
    scenarios.forEach((_, id) => scopeIds.add(id));
  }
  const blocking = [...questions.values()].filter(
    (q) => list(q.affects).some((id) => scopeIds.has(id)) || [...scopeIds].some((id) => list(nodes.get(id)?.questions).includes(q.id)),
  );
  if (blocking.length) {
    out.push('## Open questions that block this scope', '');
    for (const q of blocking) {
      out.push(`- **${q.id}** ${q.text}${list(q.affects).length ? ` (affects ${q.affects.join(', ')})` : ''}`);
      if (q.recommendation) out.push(`  - Proposed: ${q.recommendation}`);
    }
    out.push('');
  }

  const sections = modules.length ? chosen : [{ id: 'all', name: 'Entire feature', nodes: [...nodes.keys()], criteria: [...criteria.keys()] }];
  for (const m of sections) {
    out.push(`## ${m.id === 'all' ? m.name : `Module ${m.id}: ${m.name}`}`, '');
    if (m.summary) out.push(m.summary, '');
    out.push('### Architecture changes', '');
    for (const id of list(m.nodes)) {
      const n = nodes.get(id);
      out.push(`- \`${CHANGE[n.change]}\` **${n.name}**${n.path ? ` — \`${n.path}\`` : ''}${n.summary ? `: ${n.summary}` : ''}`);
      for (const c of list(n.contracts)) out.push(`  - Contract: \`${c}\``);
      for (const q of list(n.questions)) out.push(`  - ? ${q}: ${questions.get(q).text}`);
    }
    out.push('');
    const withCode = list(m.nodes).map((id) => nodes.get(id)).filter((n) => n.impl);
    if (withCode.length) {
      out.push('### Implementation skeletons', '', 'Lines that start with `+` are proposed, `~` modified, others exist today.', '');
      for (const n of withCode) out.push(`#### ${n.name}`, '', '```' + (n.impl.lang || ''), n.impl.code, '```', '');
    }
    const rel = symbols.filter((s) => s.status !== 'existing' && withCode.some((n) => new RegExp(`\\b${escapeRe(s.name)}\\b`).test(n.impl.code)));
    if (rel.length) {
      out.push('### Symbols to add or change', '');
      for (const s of rel) out.push(`- ${s.status === 'proposed' ? '+' : '~'} \`${s.signature || s.name}\`${s.path ? ` in \`${s.path}\`` : ''}${s.summary ? ` — ${s.summary}` : ''}`);
      out.push('');
    }
    out.push('### Acceptance criteria and scenarios', '');
    for (const id of list(m.criteria)) {
      const c = criteria.get(id);
      const covered = m.id === 'all' || derived.coverage[id].includes(m.id);
      out.push(`- ${derived.marker[id] === '?' ? '? ' : ''}**${c.id}** ${c.text}${covered ? '' : ' _(claimed, but this module plans none of its nodes; confirm with the owner)_'}`);
      for (const sid of derived.scenariosByCriterion[id]) {
        const s = scenarios.get(sid);
        out.push(`  - ${s.id} ${s.title} (${s.kind})`);
        out.push(`    - Given ${s.given}`, `    - When ${s.when}`, `    - Then ${s.then ?? '? not decided'}`);
      }
    }
    out.push('');
  }

  const uncovered = [...criteria.values()].filter((c) => derived.marker[c.id] === '!');
  if (modules.length && uncovered.length) {
    out.push('## Confirmed criteria without a delivery module', '');
    for (const c of uncovered) out.push(`- ! **${c.id}** ${c.text}`);
    out.push('');
  }
  out.push('---', 'Next step: write an implementation plan from this handoff (with Superpowers: `superpowers:writing-plans`).', '');
  return out.join('\n');
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
