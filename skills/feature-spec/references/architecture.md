# Architecture, components and implementation

## Clusters

Derive clusters from the real codebase. Typical cluster boundaries: an app (`apps/web`), a
service, a package, the database, infrastructure, an external system. Use the project's own
names and paths. `kind` is free text: use the word the project uses (`scene`, `autoload`,
`command`, `pipeline`, `crate`). Do not force frontend/backend/data when the project is shaped
differently.
Order clusters in the direction data flows (left → right).

### Nested clusters

Set `parent` only when the codebase has that grouping: apps of a monorepo under `apps/`, packages
of a workspace, the domain and repository layers of one service, scenes inside a scene folder.
Never add a layer the code does not have, and never a parent with a single child only for looks.
Keep it to 3 levels or fewer.

```json
{ "id": "packages", "name": "Packages", "kind": "package", "path": "packages" },
{ "id": "booking", "name": "Booking", "kind": "package", "path": "packages/booking", "parent": "packages" }
```

A node belongs to the innermost cluster that contains its file.

### Two views, one architecture

The artifact shows the same clusters, nodes and edges in two views. The reader switches them.

| View | Layout |
|---|---|
| Overview (default) | one column for each top-level cluster; a nested cluster is a heading in its column |
| Advanced | computed from the edges and the cluster tree by ELK when the artifact is generated; nested boxes, right-angled edges |

Never write positions, sizes or a direction into the spec. The renderer derives them. When the
Advanced layout cannot be computed, `render` gives a warning and the artifact shows the Overview
only.

## Nodes

- A node is a component a developer would name in a design review: a page, container, hook,
  endpoint, service, table, queue, job. Not every file.
- 5–14 nodes. Above that, group minor parts into one node.
- `change`: `new` (`+`), `modified` (`~`), `reused` (`=`). Include reused nodes only when they
  explain the flow.
- `path`: the real path (existing) or the intended path (new).
- `contracts`: API shapes, events, table columns. One line each.
- `questions`: open questions that block this node's implementation.

## Edges

Direction = call or data flow. `label` only when it adds information (`GET /conflicts`,
`publish`, `overlapping()`). Topology must not change when the reader selects a capability; a
capability only highlights.

## Components and capabilities

- A node is a component: a technical building block. A capability is a part of the feature that is
  usable on its own. Never make a capability from a cluster, a layer or one component.
- Capabilities and nodes are many-to-many. `capabilities[].nodes` lists the components a
  capability adds or changes.
- When and how to split a feature: [capabilities.md](capabilities.md). No split → no
  `capabilities`, and the artifact has no switch.

## Implementation skeletons

The reader selects a node and sees its code under the diagram. The code must explain how this
part of the system works. Give every new or modified node `impl` or `contracts`.

Write `impl.code` as the **whole result after the feature**, in the language and style of the
project, usually 8–30 lines. Fit the content to the responsibility of the node:

| Node | The skeleton shows |
|---|---|
| UI component | data source, hooks, key conditions, what goes to child components, render, user actions |
| hook, client logic | inputs, request, transformation, returned states |
| API operation | the contract (method, path, input, output, errors), then the handler flow |
| backend service, job | the main processing flow: reads, decisions, writes, failures, transaction |
| database | table or migration: columns, types, keys, constraints, indexes |
| game object, CLI command, library, infrastructure | its input, rule and output, in its own natural form |

This is guidance, not a template. Leave out what the node does not do.

Not enough: a file name, a signature, an isolated snippet, a text description, a comment in place
of logic. Do not add a diagram that repeats the code.

### Definitions the reader can open

A `symbols[]` entry turns its name into a link in all code ("Go to definition").

- Give it `code` (its definition), or `node` when an architecture node implements it
  (`bookingService` → node `booking-service`). Without one of them there is no link.
- A node whose name is an identifier (`useConflicts`) is a link already. Do not repeat it.
- Declare functions, hooks, components, types, services and operations that the reader needs to
  understand the change. Definitions can use other symbols: depth comes from nesting, so keep
  each skeleton short.
- Check that every symbol is used in some code. The validator lists the ones nobody can open.

### Changes

The renderer computes the diff. Never write `+` or `-` into code.

- Modified node or symbol → add `before`: the same part as it is today. **Copy it from the source
  file** in `path`; do not write it from memory. Use a line with only `…` for omitted code.
  Keep `before` and `code` the same in all lines that do not change.
- The validator compares `before` with the file. On a mismatch it warns, and the artifact calls the
  comparison illustrative. Fix the text, not the warning.
- No source code available (idea stage, other repository) → set `"illustrative": true` at the top.
- After the feature is implemented, the file no longer matches `before`. That is expected.
- New node → no `before`. There is nothing to compare, so the artifact shows no switch.

### A node in several capabilities

`impl.code` shows the entire feature. When two or more capabilities change the node, add
`impl.capabilities`: the result after that capability alone.

```json
"impl": {
  "lang": "go", "before": "today", "code": "all capabilities",
  "capabilities": [
    { "capability": "C1", "code": "today + C1" },
    { "capability": "C2", "code": "C1 + C2", "before": "after C1" }
  ]
}
```

Set `before` of a capability only when it builds on another capability (`uses`). Copy it exactly
from the `code` of that capability; then the comparison counts as verified when that one is. See
`../assets/examples/webhook-retries/spec.json`, node `dispatcher`.

Unresolved decisions that affect the code: a question in `nodes[].questions` or
`symbols[].questions`.
