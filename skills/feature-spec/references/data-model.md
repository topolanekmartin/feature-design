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
| `lang` | Interface language of the artifact: `en` (default) or `cs`. Set it to the language the user writes in, and write all spec text in that language. Code stays as it is. |
| `updated` | YYYY-MM-DD, local date. |
| `publication` | `{url, slug, version}` after publishing. Stable identity for updates. |
| `preview` | `{file, fidelity, basis}`. Omit for backend-only features. |

## Ids

- Criteria `AC-<n>`, scenarios `S-<n>`, questions `Q-<n>`. Numbers only grow.
- Modules `M1`, `M2`… Nodes, edges, symbols, clusters: short kebab-case names.
- Ids are references. Change one only together with every reference to it.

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

## Markers the renderer derives

| Marker | Meaning |
|---|---|
| `?` | status `open`, `then: null`, or a question affects the item |
| `!` | confirmed criterion that no module covers |
| `proposed` tag | your proposal, not confirmed |

"Unresolved only" shows items with `?` or `!`. It never affects the product preview.

## Implementation code

`nodes[].impl.code` and `symbols[].code` are skeletons. Prefix lines:

- `+ ` proposed line, `~ ` modified line, no prefix: exists today.

Any identifier equal to a `symbols[].name` becomes a link to that symbol. Declare a symbol for
each function, hook, type or component the reader may want to open. Do not declare trivial ones.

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
