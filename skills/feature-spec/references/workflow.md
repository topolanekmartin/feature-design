# Workflow

## Start

1. **Find an existing spec.** Look in `docs/specs/*/spec.json`. The user continues a feature
   → load that spec. Never create a second spec for the same feature.
2. **Restate intent** in one or two sentences: what, for whom, why. Mark what the user
   confirmed and what you assume.
3. **Inspect the project.** Run `hfa.mjs context` in the repository. It reads marker files only,
   so treat the result as a map, not as proof.
   - Read the files under `read first`. Their rules override the defaults of this skill.
   - Several parts → decide which parts the feature touches. Ignore the others.
   - Kind `unknown`, or a kind that does not match the code → decide from the code.
   - Empty repository → nothing to reuse. Every node is `new`; the stack is a proposal or an
     open question.

   Then read only what the feature touches:
   - what its user sees or calls (screen, command, endpoint, scene, function) and the design
     system the preview must imitate;
   - data flow: where data comes from, how it is transformed, where it is rendered;
   - the boundaries it crosses: API, packages, processes, scenes, infrastructure;
   - existing mechanisms that already solve part of the problem. Reuse them (`=` nodes).
4. **External discovery.** Search for 1–3 products, standards or libraries that solve the same
   problem. Keep only items with a specific mechanism that changes the proposal. Record the
   exact URL you read. Take a screenshot only when it is legitimately obtainable and shows
   the mechanism better than words.
5. **Ask.** Ask only a question whose answer can change the direction: who the user is, a
   hard constraint, which of two incompatible behaviours. One question at a time, with your
   recommendation. Everything else: decide as a `proposed` item and say so.
6. **First artifact.** Create the spec with `init`, fill what you know, render. A useful first
   artifact has: title, definition, preview or architecture, 3–6 criteria, 2–4 scenarios,
   the open questions. It may be partial.
7. **Capabilities.** When the intent and the first criteria are known, look for parts that are
   usable on their own. Tell the user the split you see and the value of each part. Write
   `capabilities` only after the user approves. No useful split → leave the feature whole and write no reason
   into the spec. Rules: [capabilities.md](capabilities.md).

## Iterate

- Update the same `spec.json`. Keep every existing id. Never renumber criteria or scenarios;
  a removed id is not reused.
- A user answer to a question: update the affected items, set their status, then delete the
  question.
- A user approves a proposal: change `proposed` → `confirmed` only for the items the user
  named.
- Update `updated` (YYYY-MM-DD) on each change.
- After each render: reply with the delta (what changed, what is open), not the whole spec.

## Changed decision → impact

When a confirmed decision changes:

1. Find affected items: criteria and scenarios that mention it, nodes and symbols that
   implement it, capabilities that deliver it, the preview.
2. Update what follows directly from the new decision.
3. Items where the impact is unclear → add a question with `affects`, do not guess.
4. Tell the user which items changed and which now wait for a decision.

## Scope

- In scope: what the user asked for and confirmed.
- A useful addition you see → add it as `proposed`, mention it in one line. It is not in scope
  until the user confirms.
- A feature that grows past ~14 architecture nodes or ~12 criteria → look again for capabilities
  that are usable on their own, or propose two specs. Size alone is never a reason for a split.

## Superpowers

If `superpowers:brainstorming` is active, it leads the conversation (questions, approaches,
approval). This skill does not ask its own round of questions. It turns each confirmed
answer into the spec and keeps the artifact current. Use the artifact as the visual companion
of the design discussion. When brainstorming writes its design doc, link the spec path in
it. The implementation plan is `superpowers:writing-plans`' job, fed by the handoff.
