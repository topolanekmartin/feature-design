# Changelog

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
