---
name: feature-spec
description: Use when the user wants to design, add or specify a new feature in any software project — web or mobile app, API, CLI, library, game, data pipeline, infrastructure — what it must do, how it looks and behaves, acceptance criteria, scenarios, architecture or a split into capabilities — or asks to create, update, review or hand off a feature specification. Adapts to the current repository: its stack, conventions, names and existing specs. Keeps one structured spec (JSON) as the source of truth and renders a fixed, interactive HTML artifact with product preview, architecture with explorable implementation, criteria and scenarios. Works alongside superpowers:brainstorming (it leads the conversation; this skill holds the result). Not for bug fixes, small refactoring, running tests, code review or questions about existing code.
license: MIT
metadata:
  version: "1.5.0"
---

# Feature spec

One feature = one directory `docs/specs/<feature-id>/`:

| File | Who writes it | Purpose |
|---|---|---|
| `spec.json` | you | Source of truth. Schema: `${CLAUDE_SKILL_DIR}/assets/schema/spec.schema.json` |
| `preview.html` | you | Product preview fragment. Only for user-facing features |
| `visuals/*.html` | you, rarely | Custom scenario visuals (mockup, calculator) |
| `artifact.html` | renderer | Generated. Never edit it by hand |

You write data and feature-specific fragments. You never write layout, navigation, styles or
section logic: the renderer owns them.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/hfa.mjs" context
node "${CLAUDE_SKILL_DIR}/scripts/hfa.mjs" init docs/specs/<id> --id <id> --lang <user language> --title "<title>" --definition "<one sentence>"
node "${CLAUDE_SKILL_DIR}/scripts/hfa.mjs" validate docs/specs/<id>
node "${CLAUDE_SKILL_DIR}/scripts/hfa.mjs" render docs/specs/<id>
node "${CLAUDE_SKILL_DIR}/scripts/hfa.mjs" handoff docs/specs/<id> [--capability C1] [--out docs/specs/<id>/handoff.md]
```

The plugin hook validates and re-renders after each edit of a spec directory and returns
errors to you. Without the hook, run `render` yourself.

## Workflow

1. **Intent.** Restate what the user wants in one or two sentences. Note what is confirmed.
2. **Look before you ask.** Run `context`: it lists the project kinds, parts, guide files,
   design system and existing specs. Then read the guide files and the relevant code. Find
   existing mechanisms to reuse. Use the project's own terms in the whole spec. Details: [references/workflow.md](references/workflow.md).
3. **External discovery.** Find 1–3 products or sources that solve the same problem well.
   Record the specific mechanism and URL. Never invent a source.
4. **Ask only direction-changing questions.** One at a time. Everything else becomes a
   proposal (`status: proposed`) or an open question (`questions[]`). Options only when they are
   real; mark your pick `recommended` with a short `reason`. A recommendation is never approval.
   One question serves every criterion and scenario it affects; an option may carry `expected`
   and `visual` to show its consequence.
5. **First artifact early.** Write a partial `spec.json` and render it. Unknowns are `?`,
   not invented content.
6. **Capabilities.** Look for parts of the feature that are usable on their own. Test each one:
   "If we stopped the whole feature after it, would something meaningful and usable remain?"
   No → it is an implementation step. Never split by layer, component, order, complexity or
   effort. A split is optional: with no real value the feature stays whole. Discuss the split
   with the user first; write `capabilities` only after approval. Details: [references/capabilities.md](references/capabilities.md).
7. **Iterate.** Update the same spec. Keep ids stable. Re-render. Tell the user only what
   changed and what is still open.
8. **Review** before you call the spec ready: dispatch the `spec-reviewer` agent with the
   spec directory path. Fix confirmed findings.
9. **Publish and hand off** when the user asks: [references/publishing.md](references/publishing.md).

## Integrity rules

- Three states everywhere: `confirmed` (the user or an authoritative source said so),
  `proposed` (your suggestion, not approved), `open` (not decided). Never upgrade a
  status without the user.
- Expected behaviour not decided → `expected: null`, `status: "open"`. Never invent it.
- Do not expand scope silently. New ideas enter as `proposed` and you say so in chat.
- Four terms, never swapped: feature (the whole intent), capability (a part usable on its own),
  component (an architecture node), implementation step (not in the spec).
- Derive criteria from intent, user needs, scenarios and constraints, never from the
  capability list. In a split feature, a criterion then belongs to the one capability that delivers
  it. Coverage = planned responsibility.
- Architecture comes from the real codebase: real paths, real names, `=` for reused parts. Nest
  clusters (`parent`) only where the code is nested. Never write diagram positions.
- Short names, complete definitions. Rewording never changes an approved requirement: keep every
  condition, number and exception.
- Today's code (`before`) is copied from the source file, never written from memory. No source
  available → `illustrative: true`.
- An alternative explored in a scenario never changes the confirmed spec.
- Omit a section that has no meaningful content. Never fill a template. Every visible element
  must carry information the reader cannot get elsewhere on the page.
- Language: the language the user writes in, any language. Set `lang` (BCP 47: `de`, `pt-BR`) and write
  all spec text in it. Interface text is built in for `en` and `cs`; for another language run
  `hfa.mjs strings <dir>` and translate the values of `ui-strings.json`. A reader needs another
  language → translate the spec text and set `lang`; ids, statuses and code stay.
  The interface text comes from the renderer, not from you.

## Load when needed

| When | Read |
|---|---|
| starting, iterating, handling a changed decision | [references/workflow.md](references/workflow.md) |
| writing or changing `spec.json` | [references/data-model.md](references/data-model.md) |
| building the product preview or a custom visual | [references/preview.md](references/preview.md) |
| splitting a feature into capabilities, or deciding not to | [references/capabilities.md](references/capabilities.md) |
| architecture, components, implementation skeletons | [references/architecture.md](references/architecture.md) |
| acceptance criteria and scenarios | [references/criteria-and-scenarios.md](references/criteria-and-scenarios.md) |
| choosing a scenario visualization | [references/visualization.md](references/visualization.md) |
| wording of any visible text | [references/writing.md](references/writing.md) |
| publishing, Linear link, handoff, Superpowers | [references/publishing.md](references/publishing.md) |

Complete examples from unrelated domains: `${CLAUDE_SKILL_DIR}/assets/examples/`
(room booking with preview and three capabilities, webhook retries without UI, price import with
a custom visual and no split, shift handover across a frontend and backend monorepo, in Czech).
Read one before your first spec in a session.

## Chat replies

The artifact is the state of knowledge; chat is the discussion. After an update, reply with:
what changed (a few bullets), the open questions that block progress, the file or URL.
Do not repeat the spec in chat.
