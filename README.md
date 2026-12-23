# Feature Design

A Claude Code plugin for specifying software features in a form people can take in quickly.
Claude keeps **one structured spec** (`spec.json`) as the source of truth. A fixed renderer turns
it into **one interactive, self-contained HTML artifact**. The layout is the same for every feature,
so readers always know where to look.

```
conversation ─▶ spec.json ─▶ validate ─▶ render ─▶ artifact.html ─▶ (publish) ─▶ handoff.md
                  ▲                │
                  └── errors ──────┘   (hook, after each edit)
```

## Any project

The plugin has no settings and no project types to choose from. It reads the repository you are in:
the stack, `CLAUDE.md` and `AGENTS.md`, the design system and existing specs. The spec then uses the
terms of that project, and the preview takes its form: a screen in a web app, a terminal session in
a CLI, a playable sketch in a game, a usage example in a library. A project it does not recognise
works too; Claude then decides from the code.

```bash
node skills/feature-spec/scripts/hfa.mjs context <path-to-a-repository>   # see what it finds
```

The scan reads file names and manifests only. It runs no project code and stores nothing.

## What the artifact shows

1. Title and one-sentence definition
2. **Product preview**: the feature as its user meets it, with sample data (omitted for internal behaviour)
3. **Context**: the entire feature or one capability, plus "Unspecified only". A feature that is not split has no switch
4. **Architecture**: one diagram with clusters from the real codebase, nested where the code is nested. Switch between **Overview** (columns, the default) and **Advanced** (layout computed by [ELK](https://github.com/kieler/elkjs) from the edges and the cluster tree, right-angled edges); the selected capability, component and code stay when you switch; `+` new, `~` modified, `=` reused. Select a component to read its implementation below: a complete skeleton in which functions, types and services open like "Go to definition". **Changes** shows the diff against today's code, for the entire feature or for the selected capability
5. **Acceptance criteria**: a short name and its key value; open a row for the complete definition, scenarios and components. `?` not specified, `!` confirmed but no capability delivers it
6. **Scenarios**: preconditions, steps, actual behavior (only when the feature changes it) and expected behavior in short bullets, with a visualization chosen for the content (value change, timeline, before/after, matrix, tree, states, sequence or a custom mockup); alternatives can be explored without changing the spec
7. **External discovery**: products and sources that inspired the proposal, with URLs

## Four terms

| Term | Meaning |
|---|---|
| Feature | the whole product intent; one spec |
| Capability | a part of the feature that is delivered and usable on its own |
| Component | a technical building block of the architecture |
| Implementation step | a partial step of the implementation; not in the spec |

Claude looks for a split into capabilities and asks you before it writes one. The test for each
capability: if the feature stopped after it, would something usable remain? A split by layer,
component, order or effort is not a split into capabilities. A split is optional; a feature can stay whole.
Older specs that say `modules` still render.

Open a rendered example: `npm run examples`, then open `skills/feature-spec/assets/examples/*/artifact.html`.

## Install

Requires Claude Code and Node.js 18 or later. Nothing else: no account, no API key, no service.

```bash
claude plugin marketplace add https://github.com/topolanekmartin/feature-design.git
claude plugin install feature-design@feature-design --scope user
```

Update: `claude plugin update feature-design`. Remove: `claude plugin uninstall feature-design`.
For a quick trial without installing: `claude --plugin-dir <path-to-this-repo>`.

## Use

Talk about a feature: "Let's specify booking conflict warnings for the room planner." The skill
activates by itself. A small hook adds a short hint with the repository profile when a prompt asks
for a new feature and stays silent otherwise. You can also call it directly: `/feature-design:feature-spec`.

Each feature lives in `docs/specs/<feature-id>/`:

| File | Purpose |
|---|---|
| `spec.json` | source of truth (schema: `skills/feature-spec/assets/schema/spec.schema.json`) |
| `preview.html` | product preview fragment |
| `visuals/*.html` | optional custom visuals |
| `artifact.html` | generated, do not edit |

Command line (also used by the agent):

```bash
node skills/feature-spec/scripts/hfa.mjs validate docs/specs/<id>
node skills/feature-spec/scripts/hfa.mjs render   docs/specs/<id>
node skills/feature-spec/scripts/hfa.mjs handoff  docs/specs/<id> --capability C1
node skills/feature-spec/scripts/hfa.mjs strings  docs/specs/<id>   # interface text to translate
```

**Publishing.** When you ask, Claude publishes `artifact.html` with Claude Code's built-in
Artifact tool or the claude-artifacts MCP tools, whichever the session has, and stores the URL in
`spec.json`. Later updates go to the same URL. Attach that URL to a Linear issue if you like. The
spec itself stays in your repository.

**Review.** The `spec-reviewer` agent checks a spec against the code and your intent: invented
requirements, silent scope growth, false coverage, wrong paths, a preview that does not match the app.

**Superpowers.** If you use [Superpowers](https://github.com/obra/superpowers), brainstorming
keeps leading the conversation; this plugin holds the result as the spec and artifact. The handoff
file is the input for `superpowers:writing-plans`.

## Contents

| Path | Role |
|---|---|
| `skills/feature-spec/SKILL.md` | the skill (short; details load on demand from `references/`) |
| `skills/feature-spec/assets/renderer/` | immutable template, CSS design tokens, vanilla JS runtime |
| `skills/feature-spec/assets/schema/` | JSON Schema of the spec |
| `skills/feature-spec/assets/examples/` | five complete specs, two of them in Czech: a feature with no split, and features with capabilities. `predani-smeny` (a shift handover in a fictional monorepo: Next.js, GraphQL, Spring, PostgreSQL) is the showcase |

**Language.** The artifact is in the language you write in. Interface text is built in for English and
Czech. For any other language the agent translates it once into `ui-strings.json` next to the spec.
| `skills/feature-spec/scripts/` | zero-dependency Node.js CLI and library |
| `agents/spec-reviewer.md` | independent reviewer |
| `hooks/` | activation hint, validate and re-render after edits |
| `evals/` | activation and behaviour scenarios |
| `tests/` | `node --test` suite |

## Develop

```bash
npm test                 # unit and integration tests, no npm dependencies
npm run examples         # render the examples
claude plugin validate . # manifest check
```

Design decisions: [docs/design.md](docs/design.md). License: MIT. The two status icons follow
[Lucide](https://lucide.dev) (ISC); see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Third-party code

The plugin needs no `npm install` and no network. One third-party file is included unchanged:
elkjs 0.12.2 (Eclipse Public License 2.0, with compiled Guava and GWT code under the Apache License 2.0)
in `skills/feature-spec/vendor/elkjs/`. It runs only when an
artifact is generated; artifacts contain the computed positions, not elkjs. Version, origin,
checksum and source code: [vendor/elkjs/README.md](skills/feature-spec/vendor/elkjs/README.md) and
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). The status icons follow Lucide (ISC). The rest of the plugin is MIT.

## Known limits of the Advanced layout

- Large diagrams are wide. The view scrolls sideways instead of making the text small.
- Node sizes come from a width table of Segoe UI plus 10 %. Another system font that is much
  wider could still make a long name tight.
- Generating an artifact takes about 0.3 s longer. A layout that takes longer than 15 s is skipped.
- No collapsing of clusters and no moving of nodes by hand.
