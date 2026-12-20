# Architecture, modules and the implementation explorer

## Clusters

Derive clusters from the real codebase. Typical cluster boundaries: an app (`apps/web`), a
service, a package, the database, infrastructure, an external system. Use the project's own
names and paths. `kind` is free text: use the word the project uses (`scene`, `autoload`,
`command`, `pipeline`, `crate`). Do not force frontend/backend/data when the project is shaped
differently.
Order clusters in the direction data flows (left → right).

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
`publish`, `overlapping()`). Topology must not change when modules switch; modules only
highlight.

## Delivery modules

- A module is a deliverable slice: it can be built, reviewed and released on its own.
- Modules and nodes are many-to-many. A module is not a cluster and not a component.
- Name modules by outcome ("Conflict check API"), not by layer ("Backend").
- 1 module is fine for a small feature. Then omit modules entirely: the context selector
  disappears.

## Implementation skeletons

The explorer shows `impl.code` of the selected node. Write a coherent skeleton, not snippets:

- Show how the pieces connect: where data comes from, how it is transformed, what is
  rendered or returned. Example: container → hook → API call → transform → component props.
- Keep existing lines (no prefix) only where they give context to the change.
- Mark proposed lines `+ ` and modified lines `~ `.
- Use the project's language and style. 5–25 lines per node.
- Every function, hook, type or component the reader may want to open → a `symbols[]` entry
  with its own `code` or `signature`, `status`, `path`. Symbols nest: a symbol's code can
  reference other symbols. The explorer keeps a breadcrumb for back navigation.
- Do not add a separate symbol inventory or a second diagram.
- Unresolved decisions that affect the code: a question in `nodes[].questions` or
  `symbols[].questions`.
