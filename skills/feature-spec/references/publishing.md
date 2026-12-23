# Publishing, links and handoff

## Render

`artifact.html` is one self-contained file (inline CSS, JS, data, images). It opens from disk
and works under the claude.ai artifact CSP. The hook renders it after each edit; otherwise run
`hfa.mjs render`.

## Publish (only when the user asks, or the workflow says so)

Check which mechanism this session has. Use the first that exists:

1. **Built-in `Artifact` tool** (Claude Code with claude.ai login): call it with
   `file_path` = `docs/specs/<id>/artifact.html`. On an update pass the stored
   `publication.url` so the same URL gets a new version.
2. **claude-artifacts MCP server** (`publish_files` / `publish_version` tools): read its
   `guide` once per session. First publish: `publish_files` with `index.html` ←
   `artifact.html`, title = spec title, icon `spec`. Update: pass `slug` and
   `base_version` from `publication`.
3. **Neither:** give the user the local path. Do not improvise another host.

After publishing, write `publication: {url, slug, version}` into `spec.json`. It is the
artifact's stable identity: later updates publish to the same address.

A new artifact is private. Only the owner can share it, from the claude.ai page. The
`Artifact` tool is not available in `claude -p` sessions.

## Linear or another tracker

The spec stays in the repository. Attach only the artifact URL (and the spec path) to the
issue, for example as a link attachment or one comment line. Never copy the spec into the
tracker. Write to a tracker only when the user asks.

## Handoff to implementation

```bash
node "${CLAUDE_SKILL_DIR}/scripts/hfa.mjs" handoff docs/specs/<id> --capability C1 --out docs/specs/<id>/handoff-C1.md
```

The handoff lists for one capability (or the entire feature): its value, the capabilities it builds on, architecture changes with paths and contracts,
code skeletons, symbols to add, criteria with their scenarios, and the open questions that
block the scope. Open questions that block the capability → resolve them with the user first, or
state that the implementer must not decide them.

With Superpowers installed: hand the file to `superpowers:writing-plans`. This skill does not
write implementation plans or code.
