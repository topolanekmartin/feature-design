// Implementation handoff: spec -> Markdown brief for an implementing agent
// (for example superpowers:writing-plans). Deterministic. Contains only
// confirmed or explicitly marked content; open items are listed as blockers.

import { validateSpec } from './validate.mjs';
import { rowsToText } from './code.mjs';

const list = (v) => (Array.isArray(v) ? v : []);
const CHANGE = { new: '+', modified: '~', reused: '=' };

export function buildHandoff(input, { capabilityId, specPath, dir } = {}) {
  const { errors, derived, spec } = validateSpec(input, { dir });
  if (errors.length) throw new Error(`spec has errors; run validate first:\n- ${errors.join('\n- ')}`);
  const capabilities = list(spec.capabilities);
  const chosen = capabilityId ? capabilities.filter((m) => m.id === capabilityId) : capabilities;
  if (capabilityId && !chosen.length) throw new Error(`unknown capability "${capabilityId}"`);
  const nameOf = new Map(capabilities.map((m) => [m.id, m.name]));

  const nodes = new Map(list(spec.architecture?.nodes).map((n) => [n.id, n]));
  const criteria = new Map(list(spec.criteria).map((c) => [c.id, c]));
  const scenarios = new Map(list(spec.scenarios).map((s) => [s.id, s]));
  const questions = new Map(list(spec.questions).map((q) => [q.id, q]));
  const symbols = list(spec.symbols);

  const viewOf = (n, m) => derived.views[`n:${n.id}`][m.id] || derived.views[`n:${n.id}`].all;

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
  if (!capabilities.length) {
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
      for (const o of list(q.options)) {
        const x = typeof o === 'string' ? { label: o } : o;
        out.push(`  - Option: ${x.label}${x.impact ? ` — ${x.impact}` : ''}${x.recommended ? ` (recommended${x.reason ? `: ${x.reason}` : ''}; not approved)` : ''}`);
        for (const e of list(x.expected)) out.push(`    - ${e}`);
      }
      if (q.recommendation) out.push(`  - Proposed: ${q.recommendation}`);
    }
    out.push('');
  }

  const sections = capabilities.length ? chosen : [{ id: 'all', name: 'Entire feature', nodes: [...nodes.keys()], criteria: [...criteria.keys()] }];
  for (const m of sections) {
    out.push(`## ${m.id === 'all' ? m.name : `Capability ${m.id}: ${m.name}`}`, '');
    if (m.summary) out.push(m.summary, '');
    if (m.value) out.push(`Value on its own: ${m.value}`, '');
    if (list(m.uses).length) out.push(`Builds on: ${m.uses.map((id) => `${id} ${nameOf.get(id)}`).join(', ')}. Deliver ${m.uses.length > 1 ? 'them' : 'it'} first.`, '');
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
      out.push('### Implementation skeletons', '', 'A `diff` block compares today\'s code with the proposal. Other blocks show the result.', '');
      for (const n of withCode) {
        const v = viewOf(n, m);
        out.push(`#### ${n.name}`, '');
        if (v.diff && !v.verified) out.push('The compared code is illustrative. Check it against the source first.', '');
        out.push('```' + (v.diff ? 'diff' : n.impl.lang || ''), rowsToText(v.diff || v.code, !!v.diff), '```', '');
      }
    }
    const rel = symbols.filter((s) => s.status !== 'existing' && withCode.some((n) => new RegExp(`\\b${escapeRe(s.name)}\\b`).test(rowsToText(viewOf(n, m).code))));
    if (rel.length) {
      out.push('### Symbols to add or change', '');
      for (const s of rel) out.push(`- ${s.status === 'proposed' ? '+' : '~'} \`${s.signature || s.name}\`${s.path ? ` in \`${s.path}\`` : ''}${s.summary ? ` — ${s.summary}` : ''}`);
      out.push('');
    }
    out.push('### Acceptance criteria and scenarios', '');
    for (const id of list(m.criteria)) {
      const c = criteria.get(id);
      const covered = m.id === 'all' || derived.coverage[id].includes(m.id);
      out.push(`- ${derived.marker[id] === '?' ? '? ' : ''}**${c.id}** ${criterion(c)}${covered ? '' : ' _(claimed, but this capability plans none of its nodes; confirm with the owner)_'}`);
      for (const d of c.definition) out.push(`  - ${d}`);
      for (const sid of derived.scenariosByCriterion[id]) {
        const s = scenarios.get(sid);
        out.push(`  - Scenario ${s.id}: ${s.title} (${s.kind})`);
        for (const [label, items] of [['Preconditions', s.preconditions], ['Steps', s.steps], ['Actual behavior', s.actual], ['Expected behavior', s.expected ?? ['? not decided']]]) {
          if (items?.length) out.push(`    - ${label}`, ...items.map((t) => `      - ${t}`));
        }
      }
    }
    out.push('');
  }

  const uncovered = [...criteria.values()].filter((c) => derived.marker[c.id] === '!');
  if (capabilities.length && uncovered.length) {
    out.push('## Confirmed criteria without a capability', '');
    for (const c of uncovered) out.push(`- ! **${c.id}** ${criterion(c)}`, ...c.definition.map((d) => `  - ${d}`));
    out.push('');
  }
  out.push('---', 'Next step: write an implementation plan from this handoff (with Superpowers: `superpowers:writing-plans`).', '');
  return out.join('\n');
}

const criterion = (c) => `${c.name}${c.value ? ` — ${c.value}` : ''}`;

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
