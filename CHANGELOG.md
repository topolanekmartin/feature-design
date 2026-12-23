# Changelog

## 1.5.0 — 2026-12-23

- **Capability replaces module.** A capability is a part of the feature that is delivered and usable
  on its own. Czech interface: "Funkcionalita". Four terms stay apart: feature, capability, component,
  implementation step.
- Spec: `capabilities[]` replaces `modules[]`; `impl.capabilities[].capability` and
  `discovery[].capabilities` replace the module names. Recommended ids `C1`, `C2`. New optional
  fields: `value` (what stays useful if development stops after the capability) and `uses`
  (capabilities delivered earlier that it builds on).
- Old specs with `modules` still render with no change in behavior. `validate` names the places
  to rename; an empty `modules` list needs no change. A spec with both names is an error.
- The skill looks for a split, tests each part with one control question, never splits by layer,
  component, order, complexity or effort, and asks the user before it writes a split. A split is
  optional: there is no minimum count, and a feature with no capabilities gets no warning.
- Validator: `uses` with an unknown id, its own id or a circle is an error. Warnings for one
  capability only, a capability with no criteria, and a criterion in two capabilities.
- The artifact shows the `value` of the selected capability as one line under the switch (screens from 721 px), and
  as the tooltip of its button. The validator warns when a `value` has more than 10 words or two sentences.
- CLI: `handoff --capability <id>`; `--module` still works. The handoff prints `value` and `uses`.
  `init` writes no capability list.
- Interface text keys `module_aria`, `other_module`, `modules`, `no_module` and the placeholder
  `{modules}` are now `capability_aria`, `other_capability`, `capabilities`, `no_capability`
  and `{capabilities}`. A translated `ui-strings.json` with the old names still works.
- The artifact has no capability switch for a feature that is not split.
- Reviewer: new checks for the split and for mixed terms.
- **Advanced architecture view.** Architecture has two views: Overview (columns, default) and Advanced
  (computed layout with nested clusters and right-angled edges). Switching keeps the capability, the
  component and the code. A reload keeps the view.
- Clusters can be nested with `parent`. The validator rejects unknown parents and cycles.
- elkjs 0.12.2 is included in `vendor/` (EPL-2.0) and runs only when the artifact is generated.
  Artifacts contain the computed positions, not elkjs. If the layout fails or takes longer than 15 s,
  the artifact shows the Overview only and `render` warns with the reason.
- New Czech showcase example `predani-smeny`: a shift handover with two capabilities across a frontend
  and backend monorepo, nested clusters, two open decisions with option cards.
- Other examples: price import stays whole; room booking has three capabilities delivered one after
  another; webhook retries has two.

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
