# Writing

Optimize for scanning first, reading second. These rules apply to every text in the artifact, in
every language. They follow the principles of ASD-STE100; formal compliance is not required.

- One idea per sentence. Simple structure. Few subordinate clauses.
- 3–10 words per sentence. This is a preference, not a limit: never cut the meaning.
- Bullets before paragraphs. Never a paragraph where a list works.
- Active voice where it is natural. Present tense for behaviour.
- One term for one thing, in the whole spec and the preview. Use the product's own words.
- Digits for numbers, with units: "3 lives", "15 min", "409".
- Concrete examples: people, rooms, SKUs, amounts. Not "a user", "an item".
- No filler, no intro, no summary, no marketing words. No "should" in criteria ("must" or plain
  present: "The server rejects…").
- Say each thing once. Do not explain in text what a visual or code shows.
- Names: 2–5 words for criteria and scenarios, ≤ 5 words for nodes. Definition of the feature ≤ 2
  sentences.
- Node `summary`: at most one sentence, and only when the code does not say it. Otherwise omit it.
- Never write ids (`AC-1`, `M2`) or legends into text.

| Instead of | Write |
|---|---|
| "After being hit by an enemy, the player, who blinks, cannot be hurt again for one and a half seconds." | "The player is invulnerable after a hit." · "Invulnerability lasts 1.5 s." · "The player blinks during invulnerability." |
| "The system will then proceed to display an appropriate message." | "The dialog shows the new clash." |

Short text must not mean a shallow specification. Keep the detail; move it one layer deeper.

## Information layers

| Layer | Where | Content |
|---|---|---|
| Overview | title, definition, preview, architecture | the 30-second picture |
| Understanding | names and key values of criteria, selected scenario | what must be true |
| Details | implementation, definition of a criterion, source context, questions | how, why, what is open |

Over a limit → move detail one layer deeper. Never drop information to fit.
