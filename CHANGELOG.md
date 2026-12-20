# Changelog

## 1.4.0 — 2026-12-20

- Any language: `lang` takes a BCP 47 tag. Interface text is built in for en and cs; other languages
  use a translated `ui-strings.json` (`hfa.mjs strings <dir>` creates it). Without it the interface is
  English and `render` warns. `init --lang` sets the language.
- Criterion detail: behavior ("Proposed behavior" when not confirmed), then "To decide" with the
  questions, then a collapsed "Context" (modules, scenarios, components, source).
- Question options can be objects: `label`, `impact`, `recommended`, `reason`. Each option is a card;
  the recommended one says "Recommended". Cards have no action: viewing never approves. Plain string
  options and `recommendation` still work; the validator suggests the new form.
- Scenarios use the same structure and cards: preconditions, steps, actual (defects only), expected,
  visual, then "To decide" and a collapsed "Context". A decision has one source: the question.
  An option may carry `expected` and `visual`; clicking its card shows the consequence in the
  scenario widget, a second click returns to the starting situation. Nothing is approved by it.
  `scenarios[].alternatives` still render; the validator suggests moving them.
- Status icons in the style of Lucide (circle-help, circle-alert), inline SVG, replace "?" and "!".
- Architecture: the connections of the selected component stay highlighted in every module. Blue
  marks only the selection; module members have no blue outline.

## 1.3.0 — 2026-12-20

- Criteria have a short `name`, an optional key `value` and a complete `definition` in bullets. The list
  shows the name and the value; the definition opens on demand.
- Scenarios use `preconditions`, `steps`, optional `actual` and `expected` in place of Given / When / Then.
- New visual `change`: values before and after. Visuals stand under the expected behavior.
- Writing rules for scanning: one idea per sentence, 3–10 words, digits, bullets.
- The validator reports long or duplicate names, long or joined sentences, and a key value that is
  missing in the definition.
- The architecture opens on the component with the most criteria. Diagrams fit their content.
- The comparison of a module that builds on another module is verified through that module.
- Old specs (`text`, `given`, `when`, `then`) still render, with a warning.

## 1.2.0 — 2026-12-20

- New look: neutral palette, one accent, one spacing scale. No badges, legends or visible ids;
  details open on demand.
- Architecture and implementation are one section. Edges have their own ports and tracks and never
  pass behind a component. Names wrap instead of being cut.
- Implementation shows a complete skeleton. Functions, types and services open like
  "Go to definition", one detail at a time, with a path back.
- Proposal / Changes: the renderer computes the diff from `before` and `code`, for the entire
  feature or one module (`impl.modules`). `before` is checked against the source file; an
  unverified comparison is labelled as illustrative.
- The validator reports missing or thin skeletons, missing `before`, symbols without content and
  paths that do not exist.
- Scenario list instead of tabs.
- Old specs with `+ ` and `~ ` line markers still render, with a warning.

## 1.1.0 — 2026-12-20

- Works in any software project: `hfa.mjs context` profiles the repository (kinds, parts, guide
  files, design system, existing specs). The prompt hook adds the profile in one line.
- Activation by intent instead of specification words only.
- The preview form follows the project: screen, terminal, request and response, playable sketch,
  usage example.
- Architecture cluster `kind` is free text.
- The reviewer checks that the spec fits the project.
- Artifact interface in English or Czech (`lang`).

## 1.0.0 — 2026-12-16

- `feature-spec` skill with progressive references.
- JSON Schema spec model; zero-dependency validator with reference and coverage checks.
- Deterministic renderer: product preview, module context, unresolved filter, architecture,
  implementation explorer, acceptance criteria, scenarios with adaptive visuals, external discovery.
- Implementation handoff generator.
- `spec-reviewer` agent.
- Hooks: activation hint (UserPromptSubmit), validate and re-render (PostToolUse).
- Three examples, activation and behaviour evals, `node --test` suite.
