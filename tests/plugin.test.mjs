import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, SKILL } from './helpers.mjs';

const json = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
function frontmatter(file) {
  const m = readFileSync(file, 'utf8').match(/^---\n([\s\S]*?)\n---/);
  assert.ok(m, `no frontmatter in ${file}`);
  const out = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([a-zA-Z_-]+):\s*(.*)$/);
    if (kv) out[kv[1]] = kv[2];
  }
  return out;
}

test('manifests parse and agree', () => {
  const plugin = json('.claude-plugin/plugin.json');
  const market = json('.claude-plugin/marketplace.json');
  const pkg = json('package.json');
  assert.equal(plugin.name, 'feature-design');
  assert.equal(market.plugins[0].name, plugin.name);
  assert.equal(market.plugins[0].source, './');
  assert.equal(pkg.version, plugin.version);
  assert.equal(pkg.dependencies, undefined, 'no runtime dependencies: third-party code is vendored');
});

test('skill follows the Agent Skills naming and length rules', () => {
  const fm = frontmatter(join(SKILL, 'SKILL.md'));
  assert.equal(fm.name, 'feature-spec');
  assert.match(fm.name, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  assert.ok(fm.description.length > 50 && fm.description.length <= 1024, `description length ${fm.description.length}`);
  const lines = readFileSync(join(SKILL, 'SKILL.md'), 'utf8').split('\n').length;
  assert.ok(lines < 150, `SKILL.md has ${lines} lines; keep it short`);
});

test('every reference linked from SKILL.md exists', () => {
  const body = readFileSync(join(SKILL, 'SKILL.md'), 'utf8');
  const links = [...body.matchAll(/\]\((references\/[^)]+)\)/g)].map((m) => m[1]);
  assert.ok(links.length >= 6);
  for (const l of links) assert.ok(existsSync(join(SKILL, l)), l);
  for (const f of readdirSync(join(SKILL, 'references'))) assert.ok(body.includes(`references/${f}`), `unlinked reference ${f}`);
});

test('agent has name, description and read-only tools', () => {
  const fm = frontmatter(join(ROOT, 'agents', 'spec-reviewer.md'));
  assert.equal(fm.name, 'spec-reviewer');
  assert.ok(fm.description.length > 30);
  assert.doesNotMatch(fm.tools, /Write|Edit/);
});

test('hook commands point at existing scripts', () => {
  const hooks = json('hooks/hooks.json').hooks;
  const commands = Object.values(hooks).flat().flatMap((h) => h.hooks.map((x) => x.command));
  assert.ok(commands.length >= 2);
  for (const c of commands) {
    const m = c.match(/\$\{CLAUDE_PLUGIN_ROOT\}\/([^"]+)"/);
    assert.ok(m, `command must use a quoted \${CLAUDE_PLUGIN_ROOT} path: ${c}`);
    assert.ok(existsSync(join(ROOT, m[1])), m[1]);
  }
});

test('evals are well-formed', () => {
  const e = json('evals/evals.json');
  assert.equal(e.skill_name, 'feature-spec');
  for (const item of e.evals) {
    assert.ok(item.id && item.prompt && item.expectations.length, item.id);
  }
});
