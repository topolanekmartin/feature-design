# Data model (`spec.json`)

Schema: `../assets/schema/spec.schema.json`. `hfa.mjs validate` checks the schema, every
reference between items, and coverage. Fix every error; read every warning.

## Top level

| Field | Rule |
|---|---|
| `$schema` | Keep the value `init` wrote. The hook uses it to find spec files. |
| `id` | kebab-case slug. Never change it after the first publish. |
| `title` | ≤ 80 chars. The feature's name, not a sentence. |
| `definition` | 1–2 sentences: what it does, for whom. |
| `lang` | Language of the artifact, BCP 47 (`en` default, `cs`, `de`, `pt-BR`). Set it to the language the user writes in, and write all spec text in that language. Code stays as it is. Interface text: built in for `en` and `cs` (also `cs-CZ`); any other language reads `ui-strings.json` next to the spec, created by `hfa.mjs strings <dir>` and translated by you. Keep its keys and `{placeholders}`. Without it the interface is English and `render` warns. |
| `updated` | YYYY-MM-DD, local date. |
| `publication` | `{url, slug, version}` after publishing. Stable identity for updates. |
| `illustrative` | `true` when there is no source code to read. Comparisons are then marked as illustrative. |
| `preview` | `{file, fidelity, basis}`. Omit for backend-only features. |

## Ids

- Criteria `AC-<n>`, scenarios `S-<n>`, questions `Q-<n>`. Numbers only grow.
- Question options: a string or `{label, impact?, recommended?, reason?, expected?, visual?}`. At most one option is
  recommended. See criteria-and-scenarios.md, Questions.
- Capabilities `C1`, `C2`… Nodes, edges, symbols, clusters: short kebab-case names.
- `architecture.clusters[].parent`: optional, the containing cluster. Only for a grouping the code
  has. Positions of the diagram are never part of the spec: the renderer derives them.
- Ids are references. Change one only together with every reference to it.
- The short name and the complete definition are separate fields: criteria `name`, `value?`,
  `definition[]`; scenarios `title`, `preconditions[]`, `steps[]`, `actual[]?`, `expected[]`. Rules:
  [criteria-and-scenarios.md](criteria-and-scenarios.md).
- The artifact never shows ids. Never write an id into visible text; use the name of the item.

## Statuses

`criteria[].status` and `scenarios[].status`: `confirmed` · `proposed` · `open`.
Nodes and edges: `change` = `new` (`+`) · `modified` (`~`) · `reused` (`=`).
Symbols: `status` = `proposed` · `modified` · `existing`.

## Relationships

```
capability ──nodes──▶ architecture node ◀──nodes── criterion ◀──criteria── scenario
   ├──criteria──▶ criterion                           question ──affects──▶ any id
   └──uses──▶ capability delivered earlier
```

- `capabilities` is optional. A feature that is not split has none. Rules and fields:
  [capabilities.md](capabilities.md).
- `capabilities[].nodes`: components the capability adds or changes. Many-to-many: a node can be
  in several capabilities; a capability spans several nodes and clusters.
- `capabilities[].edges`: optional. Edges between two nodes of the capability are included anyway.
- `capabilities[].criteria`: the capability's own criteria. One criterion belongs to one capability.
- `capabilities[].value`: one short sentence, what stays usable if development stops after it.
  The artifact shows it for the selected capability. No filler. `capabilities[].uses`:
  capabilities delivered earlier that it builds on. Both optional. A capability has no status.
- `criteria[].nodes`: where the behaviour lives in the architecture. Set it from the
  architecture, not from the capabilities. It makes coverage checkable.
- A claim counts as **coverage** only when the capability also delivers at least one node of the
  criterion. A claim without such a node is a warning and is shown as not covered.
- Confirmed criterion without coverage → `!` in the artifact. Open criterion, or any item a
  question affects → `?`.
- `scenarios[].criteria`: the criteria the scenario demonstrates. The reverse link
  (criterion → scenarios) is derived.

## Symbols in the artifact

| Symbol | Meaning |
|---|---|
| `?` | not specified: status `open`, `expected: null`, or a question affects the item |
| `!` | confirmed criterion that no capability delivers |
| `+` `~` `=` | new, modified, reused component |

There are no others. `proposed` shows as "Proposal, not approved" in the opened criterion or
scenario, so also name your proposals in chat.

"Unspecified only" shows items with `?`. It never affects the product preview.

## Implementation code

| Field | Content |
|---|---|
| `impl.code`, `symbols[].code` | the result after the entire feature, without line markers |
| `impl.before`, `symbols[].before` | the same part today, copied from the file in `path` |
| `impl.capabilities[]` | `{capability, code, before?}`: the result of one capability, for a node in several capabilities |
| `symbols[].node` | the node that implements the symbol; used instead of `code` |

The renderer derives the diff and the links. How to write the code: [architecture.md](architecture.md).

Old specs that mark lines with `+ ` and `~ ` still render. Convert them when you next change them.
Old specs that say `modules` in place of `capabilities` still render too: see [capabilities.md](capabilities.md), Old specs.

## Minimal valid spec

```json
{
  "$schema": "https://github.com/feature-design/feature-design/schema/spec.schema.json",
  "version": 1,
  "id": "csv-export",
  "title": "CSV export",
  "definition": "Analysts export the filtered report table to CSV."
}
```
