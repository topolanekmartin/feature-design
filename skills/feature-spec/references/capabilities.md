# Capabilities

## Four terms

Use each term for one thing only. Do not swap them.

| Term | Meaning | In the spec |
|---|---|---|
| Feature | The whole product intent. | the spec |
| Capability | A part of the feature that is delivered and usable on its own. | `capabilities[]` |
| Component | A technical building block of the architecture. | `architecture.nodes[]` |
| Implementation step | A partial step of the implementation. It has no value alone. | not in the spec; the plan made from the handoff |

## Look for a split

Look for ways to split the feature into capabilities. Do this when the intent and the first
criteria are known. A capability must:

- give a user or a system value that is usable on its own;
- have one clear responsibility;
- have its own acceptance criteria that can be verified;
- have clear boundaries and interfaces to its surroundings;
- be deliverable without the capabilities that follow it.

Isolation and parallel work are preferred. They are not conditions.
A capability can use an existing capability or one that is delivered earlier (`uses`).

## Control question

Ask this for each capability:

> If we stopped the whole feature after this capability, would something meaningful and usable remain?

No → it is an implementation step, not a capability. Write the answer into `value`.

Never split only by:

- technology layers (frontend, API, database);
- architecture components;
- the order of implementation;
- complexity;
- estimated effort.

## A split is not mandatory

- Do not force a split. There is no minimum number of capabilities.
- Do not make artificial boundaries.
- Do not add an abstraction only to isolate a part.
- A split that adds no real value → the feature stays whole. Omit `capabilities`.
- One capability is the whole feature. Omit it.
- Write nothing in the spec or the artifact about why the feature is not split.

## Ask first

1. Tell the user the split you see: the capabilities and the value of each one.
2. Write `capabilities` into the spec only after the user approves.
3. No approval → no `capabilities`. A split is never a silent proposal.
4. Change an approved split only with the user.

## Example

It shows the principle. It is not a pattern for every feature.

Feature: a voice assistant for an app.

| Split | Parts | Why |
|---|---|---|
| Wrong | audio capture, text processing, LLM connection, answer playback | Layers of one flow. No part is usable alone. |
| Possibly right | meeting transcription, voice control of the app | A team can use the transcripts with no voice control. |

## In the spec

```json
"capabilities": [
  { "id": "C1", "name": "Meeting transcription",
    "value": "Teams read and search what was said.",
    "nodes": ["meeting-transcript", "transcribe-api"], "criteria": ["AC-1", "AC-2"] },
  { "id": "C2", "name": "Voice control of the app",
    "value": "Users run app actions hands-free.",
    "nodes": ["command-router", "transcribe-api"], "criteria": ["AC-3"] }
]
```

| Field | Rule |
|---|---|
| `id` | `C1`, `C2`… |
| `name` | The outcome for the user or the system ("Clash warning before save"). Not a layer ("Backend"), a component ("Conflict API") or a step. |
| `summary` | Optional. One sentence: what it does. |
| `value` | One short sentence, up to 10 words: what stays usable if development stops after it. The reader sees it. No filler, no "also", no reason. |
| `uses` | Capabilities delivered earlier that this one builds on. Omit it for an independent capability. |
| `nodes` | Components the capability adds or changes. Many-to-many: a component can serve several capabilities. |
| `edges` | Optional. Edges between two of its nodes are included anyway. |
| `criteria` | Its own criteria. One criterion belongs to one capability. |

- Derive criteria from the intent first, never from the capability list. Then give each criterion to
  the capability that delivers it.
- A criterion that needs two capabilities → the two are likely steps of one capability. Merge them
  or split the criterion.
- A confirmed criterion that no capability delivers is a real gap. Keep it; the artifact marks it.
- A component that several capabilities change → `impl.capabilities`: see [architecture.md](architecture.md).

The validator warns about: a `value` over 10 words or with two sentences, one capability only, a capability with no criteria, a criterion in two
capabilities, a claim with no component in common, a new or changed component in no capability.
`uses` with an unknown id, with its own id or in a circle is an error.

A capability has no status. It is normally approved with the feature: the feature would not exist
without it. What is only proposed shows through the status of its criteria and scenarios.

## In the artifact

With capabilities the context bar has a switch: "Entire feature", then each capability. The
selected capability highlights its components, criteria and scenarios, and its `value` stands
under the switch as one line with no label (on a narrow screen it is only the tooltip of the button).
With no capabilities there is no switch.

## Examples

| Case | Spec |
|---|---|
| No split | `../assets/examples/price-import/` |
| One after another (`uses`) | `../assets/examples/room-booking-conflicts/` (3 capabilities), `../assets/examples/webhook-retries/` (2), `../assets/examples/predani-smeny/` (2, Czech) |
| Independent | the voice assistant above |

## Old specs

`modules`, `impl.modules[].module` and `discovery[].modules` are the old names. They still render,
and `validate` names the places. When you next change such a spec, rename the keys to
`capabilities` and `capability`. The ids can stay. A spec with both names is an error.
Check the old split with the control question, and tell the user when a part is only a layer or a step.
