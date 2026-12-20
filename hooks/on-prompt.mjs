#!/usr/bin/env node
// UserPromptSubmit: add a one-line hint when the prompt looks like feature
// specification. Silent otherwise, so the plugin costs no context while inactive.
import { readStdin } from './read-stdin.mjs';
import { classifyPrompt, HINT } from '../skills/feature-spec/scripts/lib/intent.mjs';

const input = await readStdin();
if (classifyPrompt(input.prompt).activate) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: HINT } }));
}
