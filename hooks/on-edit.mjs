#!/usr/bin/env node
// PostToolUse (Write|Edit|MultiEdit): when the edited file belongs to a feature
// spec directory, validate and re-render artifact.html. Errors go back to the
// agent as a blocking reason. Any other file: exit at once, no output.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, basename, resolve, isAbsolute } from 'node:path';
import { readStdin } from './read-stdin.mjs';
import { renderToFile } from '../skills/feature-spec/scripts/lib/render.mjs';

const input = await readStdin();
const file = input.tool_input?.file_path;
if (!file || !/\.(json|html)$/i.test(file) || basename(file) === 'artifact.html') process.exit(0);
const abs = isAbsolute(file) ? file : resolve(input.cwd || process.cwd(), file);

function findSpecDir(start) {
  let dir = dirname(start);
  for (let i = 0; i < 3; i++) {
    const spec = join(dir, 'spec.json');
    if (existsSync(spec)) {
      try {
        const head = readFileSync(spec, 'utf8').slice(0, 400);
        if (head.includes('feature-design') || head.includes('human-first-artifacts')) return dir;
      } catch { /* unreadable: not ours */ }
      return null;
    }
    dir = dirname(dir);
  }
  return null;
}

const dir = findSpecDir(abs);
if (!dir) process.exit(0);

let result;
try {
  result = renderToFile(dir);
} catch (e) {
  result = { html: null, errors: [e.message], warnings: [] };
}
const lines = [...result.errors.map((e) => `error: ${e}`), ...result.warnings.map((w) => `warning: ${w}`)];
if (!result.html) {
  process.stdout.write(JSON.stringify({ decision: 'block', reason: `Feature spec ${dir} is invalid; artifact.html was not updated.\n${lines.join('\n')}` }));
} else {
  const msg = `Feature spec re-rendered: ${join(dir, 'artifact.html')}${lines.length ? `\n${lines.join('\n')}` : ''}`;
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: msg } }));
}
