# Adaptive visualization

A scenario may carry one `visual`. Standardize the information, not the picture: choose the
form from what the reader must understand.

## Decide first

1. What must the reader understand from this scenario?
2. What changes between the preconditions and the expected behaviour?
3. Can that change be shown directly?
4. Does interaction help the reader decide or understand?
5. Does the visual show something faster than the bullets alone?

Answer 5 is "no" → no visual. No decoration, no visual to fill a template.

- Show the concrete change of this scenario (3 lives → 2 lives) before a general diagram of the
  system. A diagram fits the one scenario that is about the whole cycle.
- The visual appears under the expected behaviour. It never replaces the bullets: the definition
  must be complete without it.
- Short text is no reason to remove a visual. Use interaction (`custom`, option visuals) when
  trying values or options helps the reader decide.
- Choose the kind from what the scenario is about: time → timeline, state → states, a screen →
  mockup or `custom`, data → table or change, a running system → `custom` simulation. No kind is
  a default for every scenario or project.
- Open decision: the scenario visual shows the neutral starting situation; each option may carry
  its own visual of the same kind, so the reader compares them in one place.

## Built-in kinds

| Information | Kind | Shape |
|---|---|---|
| one or a few values before and after | `change` | `{items:[{label, from, to, max?, tone?}]}` — text or numbers; `max` (≤ 10) also draws the amount |
| overlap, order in time | `timeline` | `{start?, end?, lanes:[{label, items:[{label, from, to, tone?}]}]}` — `from`/`to` are numbers or `"HH:MM"` |
| data transformation | `compare` | `{before:{label?, columns, rows}, after:{…}}` — changed cells are marked automatically |
| permissions, decision tables | `matrix` | `{title?, rows, cols, cells}` — `✓`, `—`, `?` get symbols |
| hierarchy | `tree` | `{root:{label, tone?, children?}}` |
| lifecycle | `states` | `{states:[{id,label,tone?}], transitions:[{from,to,label?}], current?}` |
| messages between parties | `sequence` | `{actors, messages:[{from,to,label,tone?,async?}]}` |
| a simple rule | `text` | `{text}` |
| mockup, calculator, simulation | `custom` | `{file: "visuals/x.html"}` — see preview.md |

All kinds accept `caption` (one short line).

## Tones

`base` · `new` (added) · `changed` · `conflict` (gets `!`) · `open` (gets `?`) · `muted`.
Meaning never depends on colour alone: `conflict` and `open` add a symbol.

## Examples across domains

- Lives after a hit, seats left, cards in a deck, order state → `change`.
- Room booking overlap → `timeline` (examples/room-booking-conflicts S-1).
- Concurrent saves → `sequence` (room-booking S-3).
- Webhook retry decision by HTTP code → `matrix` (webhook-retries S-2).
- Circuit breaker → `states` (webhook-retries S-3).
- CSV price change → `compare` (price-import S-1).
- Margin threshold → `custom` calculator (price-import S-2).
- Role access → `matrix` (price-import S-3).
