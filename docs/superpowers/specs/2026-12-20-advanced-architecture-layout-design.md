# Advanced architecture layout

Status: approved by the owner on 2026-12-20 (variant A). Released in 1.5.0.

## Intent

The column diagram stays the simple default. A reader who needs the real structure of a
larger system opens an "Advanced" view on demand: nested clusters, a layout derived from the
relations, right-angled edges. One architecture, two representations.

## Goals

- Overview stays the first view and does not change for flat architectures.
- Advanced layout from the same `architecture` data. The agent never writes coordinates.
- Optional nesting of clusters that mirrors the real codebase, for any kind of project.
- Switching views keeps the capability, the selected component, the opened definition and the
  code/changes mode. Switching capabilities never moves a component.
- A layout failure never breaks the artifact.

## Non-goals

Collapsible clusters, moving nodes by hand, user settings for direction or routing, any new
control other than the view switch.

## Existing mechanisms

- Column layout and edge routing: `skills/feature-spec/assets/renderer/app.js:88` (`computeLayout`).
  Kept; extended to show nested clusters as headings in their top-level column.
- Derived data next to the spec: `skills/feature-spec/scripts/lib/validate.mjs` (`derive`) and the
  payload in `skills/feature-spec/scripts/lib/render.mjs:62`. Positions go into `derived.layout`
  the same way.
- Toggle markup and state: the code/changes switch in `app.js` (`.choices`, `aria-pressed`).
  The view switch reuses it.

## Analogy

Problem in general terms: one model, several views; the layout is computed from the model,
never stored in it.

- Source: Structurizr, "Automatic layout" (https://docs.structurizr.com/ui/diagrams/automatic-layout)
  and the model/views concept (https://structurizr.com/).
- Principle: a single model holds elements and relations; each view selects and arranges them;
  automatic layout places elements when the view has no stored layout.
- Mapping: `architecture` is the model; Overview and Advanced are two views; ELK is the
  automatic layout.
- Not taken over: stored manual layouts and per-view element selection. Both views here show
  every element, and nothing about the layout is stored.

## Approaches considered

| | Approach | Result |
|---|---|---|
| A (chosen) | elkjs vendored, layout at generation time, positions embedded | no install, no CDN, no ELK code in artifacts; +1.6 MB in the plugin; EPL-2.0 file in an MIT repository |
| B | elkjs as an npm dependency | plugin install from git runs no `npm install`: breaks |
| C | Graphviz (WebAssembly) | nested clusters are good; orthogonal edges with clusters are poor |
| D | own layout engine | large effort, worse than an established algorithm |

## Design

- Data: `architecture.clusters[].parent` (optional). Validator: unknown parent, self, cycle are
  errors; depth above 3 and a cluster without nodes are warnings.
- `scripts/lib/layout.mjs` builds the ELK graph (clusters as compound nodes, `INCLUDE_CHILDREN`,
  layered, `RIGHT`, orthogonal routing, `NETWORK_SIMPLEX` placement, cycles broken by model
  order, fixed random seed). Node sizes come from a character width table of the artifact font
  (13 px Segoe UI, measured in Chrome) plus 10 %.
- `scripts/lib/elk-run.cjs` runs ELK in a child process with a 15 s limit. The render API stays
  synchronous.
- `checkLayout` rejects overlapping nodes, nodes outside their cluster, crossing clusters and
  edges without a route. A rejected or failed layout becomes a warning; the artifact keeps the
  Overview and hides the switch.
- The renderer draws both views with the same node, edge and highlight code. The Advanced view
  keeps its natural size and scrolls; the Overview may shrink to 80 %.

## Left to the builder

Option values of ELK (spacing), the exact look of nested cluster boxes, the test fixture.

## Known limits

See README, "Known limits of the Advanced layout".
