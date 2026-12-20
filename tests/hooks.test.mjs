import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { classifyPrompt } from '../skills/feature-spec/scripts/lib/intent.mjs';
import { ROOT, tempExample } from './helpers.mjs';

const activation = JSON.parse(readFileSync(join(ROOT, 'evals', 'activation.json'), 'utf8'));
const run = (script, input) => spawnSync(process.execPath, [join(ROOT, 'hooks', script)], { input: JSON.stringify(input), encoding: 'utf8' });

test('classifier triggers on specification prompts', () => {
  for (const p of activation.should_trigger) assert.equal(classifyPrompt(p).activate, true, p);
});

test('classifier stays silent on routine work', () => {
  for (const p of activation.should_not_trigger) assert.equal(classifyPrompt(p).activate, false, p);
});

test('prompt hook: hint as additionalContext, or no output', () => {
  const on = run('on-prompt.mjs', { prompt: activation.should_trigger[0] });
  assert.equal(on.status, 0);
  const out = JSON.parse(on.stdout);
  assert.equal(out.hookSpecificOutput.hookEventName, 'UserPromptSubmit');
  assert.match(out.hookSpecificOutput.additionalContext, /feature-design:feature-spec/);
  const off = run('on-prompt.mjs', { prompt: 'Run the tests.' });
  assert.equal(off.status, 0);
  assert.equal(off.stdout, '');
});

test('prompt hook tolerates empty input', () => {
  const r = spawnSync(process.execPath, [join(ROOT, 'hooks', 'on-prompt.mjs')], { input: '', encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
});

test('edit hook ignores files outside spec directories', () => {
  const r = run('on-edit.mjs', { tool_input: { file_path: join(ROOT, 'README.md') } });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
});

test('edit hook re-renders a valid spec', () => {
  const dir = tempExample('price-import');
  const r = run('on-edit.mjs', { tool_input: { file_path: join(dir, 'visuals', 'margin-calculator.html') } });
  assert.equal(r.status, 0);
  assert.match(JSON.parse(r.stdout).hookSpecificOutput.additionalContext, /re-rendered/);
  assert.ok(existsSync(join(dir, 'artifact.html')));
});

test('edit hook blocks with the errors of an invalid spec', () => {
  const dir = tempExample('webhook-retries', (s) => { s.scenarios[0].criteria = ['AC-42']; });
  const r = run('on-edit.mjs', { tool_input: { file_path: join(dir, 'spec.json') } });
  const out = JSON.parse(r.stdout);
  assert.equal(out.decision, 'block');
  assert.match(out.reason, /AC-42/);
  assert.ok(!existsSync(join(dir, 'artifact.html')));
});

test('edit hook resolves a relative path against cwd', () => {
  const dir = tempExample('webhook-retries');
  const r = run('on-edit.mjs', { cwd: dir, tool_input: { file_path: 'spec.json' } });
  assert.match(r.stdout, /re-rendered/);
});
