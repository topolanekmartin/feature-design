# Adaptive visualization

A scenario may carry one `visual`. Standardize the information, not the picture: choose the
form from what the reader must understand.

## Decide first

1. What must the reader understand from this scenario?
2. What changes between Given and Then?
3. Can that change be shown directly?
4. Does interaction help the reader decide or understand?
5. Is the visual clearer than the Given/When/Then text alone?

Answer 5 is "no" → no visual. No decoration, no repetition of the text.

## Built-in kinds

| Information | Kind | Shape |
|---|---|---|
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

- Room booking overlap → `timeline` (examples/room-booking-conflicts S-1).
- Concurrent saves → `sequence` (room-booking S-3).
- Webhook retry decision by HTTP code → `matrix` (webhook-retries S-2).
- Circuit breaker → `states` (webhook-retries S-3).
- CSV price change → `compare` (price-import S-1).
- Margin threshold → `custom` calculator (price-import S-2).
- Role access → `matrix` (price-import S-3).
