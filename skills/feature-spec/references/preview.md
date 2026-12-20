# Product preview and custom visuals

## When

- The feature changes what a user sees or does → build a preview.
- Backend-only feature (API, jobs, data) → no preview. Omit `preview` from the spec. Do not
  draw a fake UI for it.

## Fidelity

The preview must look and behave like the real application, not like documentation.

1. Find the screens the feature lives in, the design system and its tokens (colours, type,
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
