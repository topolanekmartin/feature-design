# Design notes, v1.1

## Existing mechanisms reused

| Mechanism | Where | How it is used |
|---|---|---|
| Claude Code plugin skills, agents, hooks | plugin docs (code.claude.com/docs/en/plugins) | the whole delivery; no MCP server, no backend |
| `project-artifact` plugin pattern | claude-plugins-official `plugins/project-artifact/skills/project-artifact/SKILL.md` | self-contained HTML under the artifact CSP; stable artifact identity; edit data, not layout |
| Superpowers brainstorming → writing-plans | superpowers `skills/brainstorming/SKILL.md` | conversation stays with brainstorming; this plugin holds the result and feeds writing-plans with the handoff |
| Author's `human-first-artifacts` user skill | `~/.claude/skills/human-first-artifacts/` | statuses, specification integrity, information layers, representation table (adapted into `references/`) |
| Agent Skills layout | agentskills.io/specification | `SKILL.md` + `references/` + `scripts/` + `assets/` |

## Analogy

General problem: *a human-readable view of one canonical, machine-checked description, where the
view is the same for every instance and only the data changes.*

- **Source:** OpenAPI + Swagger UI — https://swagger.io/tools/swagger-ui/
- **Principle:** the API description is data validated against a schema; one immutable viewer
  renders any description with the same navigation and interactions ("try it out").
- **Mapping:** `spec.json` ↔ OpenAPI document; `assets/renderer` ↔ Swagger UI; `hfa validate` ↔
  schema and lint; scenario alternatives ↔ "try it out" that never changes the description.
- **Not taken over:** code generation from the spec, and a general plugin system for the viewer.

Coverage check analogy: a **requirements traceability matrix** (requirements ↔ deliverables). Taken
over: a claim counts only with evidence of responsibility (a shared architecture node). Not taken
over: implementation status tracking.

Repository context analogy: **Cloud Native Buildpacks**, detect phase —
https://buildpacks.io/docs/for-platform-operators/concepts/lifecycle/detect. Principle: first find
out what the application is, then decide how to build it. Mapping: marker files ↔ detection;
repository profile ↔ build plan; form of the spec and preview ↔ build. Not taken over: one package
per technology, and failure when nothing matches. An unknown project is a normal result.

## Decisions

| Decision | Reason |
|---|---|
| JSON spec, not Markdown | deterministic validation and rendering; references between items are checkable |
| Zero npm dependencies | plugin installation does not run `npm install`; Node 18 built-ins only; own validator for the schema subset |
| One self-contained HTML file | works from disk, under the claude.ai artifact CSP and in any viewer |
| Preview and custom visuals as fragments in shadow DOM | feature-specific look without touching the standard layout; no style leaks |
| Fragment scripts emitted as real inline `<script>` | the artifact CSP may block `eval`/`new Function` |
| Coverage = claim + shared node | criteria stay independent of modules; a claim without responsibility is visible |
| Hooks in `hooks/hooks.json`, not in skill frontmatter | plugin-level hooks are documented for plugins; the edit hook exits at once for non-spec files, so the cost while inactive is one Node start per edit and zero context |
| Repository profile computed on demand, never stored | no settings per project; nothing can go stale |
| The profile names files to read and does not quote them | repository text must not enter the context as instructions from a hook |
| Activation by intent (verb), not by domain words | the same rules work for a web app, a game or a CLI |
| Cluster `kind` is free text | a fixed list cannot name the parts of every kind of project |
| UserPromptSubmit hint, not SessionStart injection | no context cost when the session is not about specification |
| Skill named `feature-spec` | avoids a clash with an existing user-level skill named `human-first-artifacts` |

## Known limits (v1)

- Architecture layout is a column per cluster. Very wide systems scroll horizontally.
- The repository scan covers three directory levels and 400 directories. It knows common stacks only.
- The prompt classifier is a keyword heuristic (EN, CZ). The skill description is the main
  activation path.
- Publishing depends on the tools present in the session (built-in `Artifact` or the
  claude-artifacts MCP). Neither is available in `claude -p`.
- Screenshots in External Discovery must be supplied as files; the plugin does not capture them.
