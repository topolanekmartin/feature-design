# Product preview and custom visuals

## When

- The feature changes what its user sees, types, calls or plays → build a preview. The user of
  a CLI, a library or a public API is a developer.
- Internal behaviour that nobody operates directly (jobs, retries, storage, internal endpoints)
  → no preview. Omit `preview` from the spec. Do not draw a fake UI for it.

## Form

The form follows the part of the project the feature changes, not the whole repository:

| Project | Preview |
|---|---|
| web, mobile, desktop | the real screen with the project's components and tokens |
| game | a small playable sketch of the one mechanic: input, rule, feedback. Simple shapes are enough; show tunable values as controls only when they are open questions |
| CLI | a terminal session: the command, its output, an error, the `--help` text if it changes |
| public API | request and response for success and for each specified error |
| library | a usage example and its result; let the reader change the input |
| data | sample input rows and the output rows |
| plugin or extension | the interaction inside the host application |

Another kind of project → show the thing its user touches, in its natural form.

## Fidelity

The preview must look and behave like the finished application, not like documentation.
The artifact adds only a thin frame, so the fragment must stand on its own: no explanatory text,
no decorative background, no heading such as "Preview".

1. Find the place the feature lives in and, for a visual product, the design system and its tokens (colours, type,
   spacing, radius), and the components to reuse.
2. Copy the real tokens and component styles into the fragment's `<style>`. Imitate the real
   layout around the feature (navigation, page header) only as much as needed for context.
3. Show the complete intended feature: every meaningful state (empty, loading, success,
   error, conflict) reachable by interaction.
4. Use realistic sample data from the domain. No lorem ipsum, no real personal data.
5. Set `preview.fidelity`: `faithful` when built from the real tokens and components,
   otherwise `approximation`. Set `preview.basis` to what it imitates.

Never put spec markers, requirement ids, `?`, annotations or artifact controls in the
preview. Show undecided behaviour in Scenarios, not in the preview. When the preview must
choose an undecided behaviour to work at all, pick the `proposed` one and list it as a
question.

## Fragment contract

`preview.html` and `visuals/*.html` are HTML fragments, not documents:

- No `<html>`, `<head>` or `<body>`. One optional `<style>`, markup, one optional `<script>`.
- The renderer mounts the fragment in a shadow root. Styles do not leak in either direction.
  Start the style with `:host { all: initial; display: block; font: … }`.
- The script runs as a function body with `root` (the shadow root) and `host` (the element).
  Use `root.getElementById`, `root.querySelector`. Never use `document` to find own elements.
- Self-contained: no external scripts, fonts, images or network calls (the artifact CSP blocks
  them). Images as inline SVG or `data:` URIs.
- No `alert`, `confirm`, `prompt`, downloads or `window.open`. Build in-page feedback.
- Forms: handle `submit` with `preventDefault()`.
- Width: works from 360 px to 1240 px. Inputs ≥ 16 px font, targets ≥ 40 px.

See `../assets/examples/room-booking-conflicts/preview.html` and
`../assets/examples/price-import/preview.html`.

## Custom scenario visuals

Use `{"kind": "custom", "file": "visuals/<name>.html"}` only when no built-in kind
(see visualization.md) fits: an interactive mockup of one state, a calculator, a simulation.
Same fragment contract. Example: `../assets/examples/price-import/visuals/margin-calculator.html`.
