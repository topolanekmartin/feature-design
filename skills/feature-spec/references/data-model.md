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
- Modules `M1`, `M2`… Nodes, edges, symbols, clusters: short kebab-case names.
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
module ──nodes──▶ architecture node ◀──nodes── criterion ◀──criteria── scenario
   └──criteria──▶ criterion                       question ──affects──▶ any id
```

- `modules[].nodes`: nodes the module delivers. Many-to-many: a node can be in several
  modules; a module spans several nodes and clusters.
- `modules[].edges`: optional. Edges between two nodes of the module are included anyway.
- `modules[].criteria`: criteria the module claims.
- `criteria[].nodes`: where the behaviour lives in the architecture. Set it from the
  architecture, not from the modules. It makes coverage checkable.
- A claim counts as **coverage** only when the module also delivers at least one node of the
  criterion. A claim without such a node is a warning and is shown as not covered.
- Confirmed criterion without coverage → `!` in the artifact. Open criterion, or any item a
  question affects → `?`.
- `scenarios[].criteria`: the criteria the scenario demonstrates. The reverse link
  (criterion → scenarios) is derived.

## Symbols in the artifact

| Symbol | Meaning |
|---|---|
| `?` | not specified: status `open`, `expected: null`, or a question affects the item |
| `!` | confirmed criterion that no module covers |
| `+` `~` `=` | new, modified, reused component |

There are no others. `proposed` shows as "Proposal, not approved" in the opened criterion or
scenario, so also name your proposals in chat.

"Unspecified only" shows items with `?`. It never affects the product preview.

## Implementation code

| Field | Content |
|---|---|
| `impl.code`, `symbols[].code` | the result after the entire feature, without line markers |
| `impl.before`, `symbols[].before` | the same part today, copied from the file in `path` |
| `impl.modules[]` | `{module, code, before?}`: the result of one module, for a node in several modules |
| `symbols[].node` | the node that implements the symbol; used instead of `code` |

The renderer derives the diff and the links. How to write the code: [architecture.md](architecture.md).

Old specs that mark lines with `+ ` and `~ ` still render. Convert them when you next change them.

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
