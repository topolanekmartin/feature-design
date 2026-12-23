# Acceptance criteria and scenarios

The reader scans names first and opens only what matters. Names are short. Definitions are
complete.

## Criteria

```json
{ "id": "AC-4", "name": "Temporary invulnerability", "value": "1.5 s", "status": "confirmed",
  "definition": [
    "The player is invulnerable after a hit.",
    "Invulnerability lasts 1.5 s.",
    "The player blinks during invulnerability."
  ],
  "source": "user", "nodes": ["player"] }
```

| Field | Rule |
|---|---|
| `name` | 2–5 words. Names the behaviour. No condition, no sentence. Unique in the spec. |
| `value` | The one number or code that informs on its own: `3 lives`, `1.5 s`, `409`. No such value → omit it. Never a word that repeats the name. |
| `definition` | The complete requirement. One idea per item. Every condition, exception and number is here, also the one in `value`. |

- One observable, verifiable behaviour per criterion. A tester can say pass or fail.
- Sources, in this order: the user's intent and needs, confirmed scenarios, constraints
  (security, data integrity, regulation, performance), existing behaviour that must stay.
  Record it in `source`.
- **Independent of capabilities.** Write criteria first, then decide which capability delivers
  each. One criterion belongs to one capability. A criterion that no capability delivers is a real
  gap (`!`), not an error to hide.
- Set `nodes` from the architecture: where the behaviour lives.
- `status`: `confirmed` only when the user or an authoritative source said so.
- No completion percentages. Coverage is planned responsibility, not done work.

Good: "A cancelled booking never causes a clash."
Bad: "The system should handle bookings correctly." (not verifiable)
Bad: "M1 implements the overlap query." (a task, not a behaviour)

### Rewording

New wording must not change an approved requirement. Compare old and new before you save:
every condition, exception, number and "also when" is still there, and nothing is added. Keep
the id, status, nodes and links. Meaning changes → that is a new decision for the user.

## Scenarios (Specification by Example)

```json
{ "id": "S-1", "title": "First enemy hit", "kind": "normal", "status": "confirmed", "criteria": ["AC-2"],
  "preconditions": ["The player has 3 lives.", "The player is vulnerable."],
  "steps": ["The player touches an enemy."],
  "expected": ["The player loses 1 life.", "The player is knocked back.", "The player is temporarily invulnerable."],
  "visual": { "kind": "change", "items": [{ "label": "Lives", "from": 3, "to": 2, "max": 3 }] } }
```

| Field | Rule |
|---|---|
| `title` | 2–5 words, natural, different from the other titles. Not a sentence with the result. |
| `preconditions` | The concrete starting state. One fact per item, with names and values. |
| `steps` | Actions and events in their natural order. One per item. |
| `actual` | Today's behaviour. Only when you know it (from the code or the user) **and** the feature changes it. New behaviour → omit it. Never guess it. |
| `expected` | The observable results. One per item. `null` when not decided. |

- Concrete: "Room Orion is busy 10:00–11:00", not "a room has a booking".
- Cover the meaningful set: normal, edge, failure, and unresolved cases. 2–8 scenarios per
  feature; more → the feature may need splitting.
- Every criterion should have at least one scenario. Link with `criteria`.
- `kind`: `normal` · `edge` · `failure`. Unresolved is a status (`open`), not a kind.
- A visual supports `expected`; it never replaces it. See [visualization.md](visualization.md).

## Decisions in a scenario

A decision lives once, in `questions[]`. Criteria and scenarios that it `affects` show the same
question and the same option cards. Never copy a question or its options into a scenario.

When an option changes what the user sees, give it `expected` and, if it helps, a `visual` of the
same kind as the scenario visual. The scenario `visual` then shows the neutral starting situation.

```json
"scenarios": [{ "id": "S-5", "status": "open", "expected": null,
  "visual": { "kind": "timeline", "lanes": [ … weeks, week 3 busy … ] } }],
"questions": [{ "id": "Q-3", "text": "What happens when one booking of a series clashes?", "affects": ["AC-6", "S-5"],
  "options": [
    { "label": "Book free weeks only", "impact": "3 bookings are made.",
      "expected": ["Weeks 1, 2 and 4 are booked."], "visual": { … weeks 1, 2, 4 new … } },
    { "label": "Block whole series", "impact": "No booking is made.", "expected": ["Nothing is booked."] }
  ] }]
```

The reader clicks a card to see its consequence and clicks again to return to the start. This never
changes the spec. A part of `expected` that is already agreed stays in `expected`; only the open part
is a question. When the user decides, write the chosen `expected` (and its visual) into the
scenario, set `status`, remove the question. `scenarios[].alternatives` is the old format.

A scenario about an existing defect has `actual` (the current wrong behavior). Other scenarios
leave it out.

## Questions

`questions[]` holds every undecided point: `text` (one short question that ends with "?"),
`affects` (ids) and optional `options`. The renderer shows each question in the detail of the items
it affects, under "To decide", apart from the behavior.

- Add options only when there are real alternatives. Never invent them to fill the artifact. A
  question without options is fine.
- Option: `label` (2–5 words), optional `impact` (the main consequence, 1–2 short sentences).
- Your advice: `recommended: true` and a one-sentence `reason` on at most one option. It is advice,
  not a decision: keep the question open until the user decides. Then write the behavior, set
  `status`, remove the question.
- Plain strings still work as options. `recommendation` (free text) is the old format.
- The reason gives a new argument. It never repeats the impact.
- A question never contradicts the behavior already written. Agreed rules stay in the definition,
  also when another point of the same criterion is open.

A criterion detail shows, in this order: the behavior (headed "Proposed behavior" when the status
is `proposed`), "To decide" only when a question affects it, then the collapsed "Context" (capabilities,
scenarios, components, source). Write nothing about absent questions.

## Old format

`criteria[].text` and `given` / `when` / `then` still render. The validator lists the items. Convert
them when you next change the spec, with the rules under Rewording.
