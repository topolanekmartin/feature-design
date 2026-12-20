#!/usr/bin/env node
// UserPromptSubmit: add a short hint and a one-line repository profile when the
// prompt asks for a new capability. Silent otherwise, so the plugin costs no
// context while inactive. The repository is scanned only after a match.
import { readStdin } from './read-stdin.mjs';
import { classifyPrompt, HINT } from '../skills/feature-spec/scripts/lib/intent.mjs';
import { buildContext, summarizeContext } from '../skills/feature-spec/scripts/lib/context.mjs';

const input = await readStdin();
if (classifyPrompt(input.prompt).activate) {
  let profile = '';
  try {
    profile = summarizeContext(buildContext(input.cwd || process.cwd()));
  } catch { /* the hint works without a profile */ }
  const additionalContext = [HINT, profile].filter(Boolean).join(' ');
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext } }));
}
