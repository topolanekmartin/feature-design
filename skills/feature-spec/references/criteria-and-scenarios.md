# Acceptance criteria and scenarios

## Criteria

- One observable, verifiable behaviour per criterion. ≤ 200 chars. A tester can say pass/fail.
- Sources, in this order: the user's intent and needs, confirmed scenarios, constraints
  (security, data integrity, regulation, performance), existing behaviour that must stay.
  Record it in `source`.
- **Independent of modules.** Write criteria first, then decide which module plans each.
  A criterion that no module covers is a real gap (`!`), not an error to hide.
- Set `nodes` from the architecture: where the behaviour lives.
- `status`: `confirmed` only when the user or an authoritative source said so.
- No completion percentages. Coverage is planned responsibility, not done work.

Good: "Cancelled bookings never cause a clash."
Bad: "The system should handle bookings correctly." (not verifiable)
Bad: "M1 implements the overlap query." (a task, not a behaviour)

## Scenarios (Specification by Example)

- Given: the concrete starting situation with names and values.
- When: one action or event.
- Then: the observable result. `null` when not decided.
- Concrete: "Room Orion has Design sync 10:00–11:00", not "a room has a booking".
- Cover the meaningful set: normal, edge, failure, and unresolved cases. 2–8 scenarios per
  feature; more → the feature may need splitting.
- Every criterion should have at least one scenario. Link with `criteria`.
- `kind`: `normal` · `edge` · `failure`. Unresolved is a status (`open`), not a kind.

## Alternatives

When the user must choose between behaviours, add `alternatives` to the open scenario:

```json
"then": null, "status": "open",
"alternatives": [
  { "id": "skip", "label": "Book free weeks only", "then": "Weeks 1, 2 and 4 are booked." },
  { "id": "block", "label": "Block whole series", "then": "Nothing is booked." }
]
```

The reader switches between them in the artifact. This never changes the spec. When the user
decides, write the chosen `then`, set `status`, remove the alternatives and the question.

## Questions

`questions[]` holds every undecided point: `text`, `affects` (ids), `options`, and your
`recommendation`. The renderer shows each question where it applies.
