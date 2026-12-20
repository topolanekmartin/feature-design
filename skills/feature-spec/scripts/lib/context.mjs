// Deterministic repository profile. Reads marker files only, never runs project
// code and stores nothing, so the profile cannot go stale. It tells the agent
// where to look; it does not replace reading the code. An unknown project is a
// normal result, not an error.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';

const MAX_DEPTH = 3;
const MAX_DIRS = 400;
const MAX_BYTES = 256 * 1024;
const SKIP = new Set(['node_modules', 'vendor', 'dist', 'build', 'out', 'target', 'bin', 'obj', 'coverage', 'venv', '__pycache__',
  'Library', 'Temp', 'Intermediate', 'Saved', 'fixtures', 'testdata']);
const GUIDES = ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md', 'CONTRIBUTING.md', 'ARCHITECTURE.md', 'DESIGN.md', 'README.md', 'docs'];
const DESIGN = /^(tailwind\.config\.\w+|components\.json|tokens\.(json|css)|theme\.(json|css|ts|js|tres)|\.storybook|\.ladle)$/;

/** Project kind -> what a preview looks like there. */
export const PREVIEW = {
  web: 'the real screen with the project\'s own components and tokens',
  mobile: 'the real screen in a phone-sized frame',
  desktop: 'the real window',
  game: 'a small playable sketch of the mechanic',
  cli: 'a terminal session: command, output, errors',
  api: 'request and response, only when people call the API directly',
  library: 'a usage example with its result',
  data: 'sample input and output rows',
  infrastructure: 'usually none',
  plugin: 'the interaction as its user sees it in the host application',
};

// Dependency name -> [kind, label]. Names are matched whole.
const NODE = {
  react: ['web', 'React'], vue: ['web', 'Vue'], svelte: ['web', 'Svelte'], '@angular/core': ['web', 'Angular'], next: ['web', 'Next.js'],
  nuxt: ['web', 'Nuxt'], astro: ['web', 'Astro'], 'solid-js': ['web', 'Solid'],
  'react-native': ['mobile', 'React Native'], expo: ['mobile', 'Expo'],
  electron: ['desktop', 'Electron'], '@tauri-apps/api': ['desktop', 'Tauri'],
  phaser: ['game', 'Phaser'], '@babylonjs/core': ['game', 'Babylon.js'], babylonjs: ['game', 'Babylon.js'], excalibur: ['game', 'Excalibur'], kaplay: ['game', 'Kaplay'],
  express: ['api', 'Express'], fastify: ['api', 'Fastify'], koa: ['api', 'Koa'], hono: ['api', 'Hono'], '@nestjs/core': ['api', 'NestJS'],
};
const PYTHON = {
  django: ['web', 'Django'], flask: ['api', 'Flask'], fastapi: ['api', 'FastAPI'], pygame: ['game', 'Pygame'], arcade: ['game', 'Arcade'],
  click: ['cli', 'Click'], typer: ['cli', 'Typer'], pandas: ['data', 'pandas'], 'apache-airflow': ['data', 'Airflow'], pyspark: ['data', 'Spark'],
};
const RUST = {
  bevy: ['game', 'Bevy'], macroquad: ['game', 'macroquad'], ggez: ['game', 'ggez'], axum: ['api', 'Axum'], 'actix-web': ['api', 'Actix'],
  rocket: ['api', 'Rocket'], clap: ['cli', 'clap'], tauri: ['desktop', 'Tauri'],
};
const GO = {
  'github.com/gin-gonic/gin': ['api', 'Gin'], 'github.com/labstack/echo': ['api', 'Echo'], 'github.com/go-chi/chi': ['api', 'chi'],
  'github.com/spf13/cobra': ['cli', 'Cobra'], 'github.com/hajimehoshi/ebiten': ['game', 'Ebitengine'],
};

const read = (file) => {
  try {
    return statSync(file).size > MAX_BYTES ? '' : readFileSync(file, 'utf8');
  } catch { return ''; }
};
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const pick = (table, has) => Object.entries(table).filter(([name]) => has(name)).map(([, hit]) => hit);
// A dependency name at the start of a line or quoted, followed by a version or line end.
const inText = (text) => (name) => new RegExp(`(^|["'])\\s*${escapeRe(name)}(?![\\w-])`, 'mi').test(text);

function fromPackageJson(dir) {
  let pkg;
  try { pkg = JSON.parse(read(join(dir, 'package.json'))); } catch { return []; }
  if (!pkg || typeof pkg !== 'object') return [];
  const deps = { ...pkg.dependencies, ...pkg.peerDependencies };
  const all = { ...deps, ...pkg.devDependencies };
  let hits = pick(NODE, (n) => n in (n === 'electron' ? all : deps));
  // Svelte, Astro and Vite projects often list the framework as a dev dependency.
  if (!hits.length) hits = pick(NODE, (n) => n in all);
  if (hits.some(([k]) => k === 'mobile')) hits = hits.filter(([k]) => k !== 'web');
  if (pkg.bin) hits.push(['cli', 'Node.js']);
  if (!hits.length && (pkg.exports || pkg.main || pkg.module)) hits.push(['library', 'Node.js']);
  return hits.length ? hits : [[null, 'Node.js']];
}

/** What one directory is, judged by its own files. Returns [[kind|null, label]]. */
function detect(dir, names) {
  const has = (n) => names.includes(n);
  const hits = [];
  if (has('project.godot')) hits.push(['game', 'Godot']);
  if (has('ProjectSettings') && has('Assets')) hits.push(['game', 'Unity']);
  if (names.some((n) => n.endsWith('.uproject'))) hits.push(['game', 'Unreal Engine']);
  if (has('.claude-plugin')) hits.push(['plugin', 'Claude Code plugin']);
  if (has('package.json')) hits.push(...fromPackageJson(dir));
  if (has('pyproject.toml') || has('requirements.txt')) {
    const found = pick(PYTHON, inText(`${read(join(dir, 'pyproject.toml'))}\n${read(join(dir, 'requirements.txt'))}`));
    hits.push(...(found.length ? found : [[null, 'Python']]));
  }
  if (has('Cargo.toml')) {
    const found = pick(RUST, inText(read(join(dir, 'Cargo.toml'))));
    hits.push(...(found.length ? found : [[existsSync(join(dir, 'src', 'lib.rs')) ? 'library' : null, 'Rust']]));
  }
  if (has('go.mod')) {
    const text = read(join(dir, 'go.mod'));
    const found = pick(GO, (n) => text.includes(n));
    hits.push(...(found.length ? found : [[null, 'Go']]));
  }
  if (has('pubspec.yaml')) hits.push(/^\s*flutter:/m.test(read(join(dir, 'pubspec.yaml'))) ? ['mobile', 'Flutter'] : [null, 'Dart']);
  for (const f of ['pom.xml', 'build.gradle', 'build.gradle.kts'].filter(has)) {
    const text = read(join(dir, f));
    hits.push(/com\.android/.test(text) ? ['mobile', 'Android'] : /spring-?boot|springframework\.boot/i.test(text) ? ['api', 'Spring Boot'] : [null, 'JVM']);
  }
  const csproj = names.find((n) => n.endsWith('.csproj'));
  if (csproj && !hits.some(([k]) => k === 'game')) {
    const text = read(join(dir, csproj));
    hits.push(/Sdk="Microsoft\.NET\.Sdk\.Web"/.test(text) ? ['api', 'ASP.NET'] : /MonoGame/.test(text) ? ['game', 'MonoGame'] : [null, '.NET']);
  }
  if (has('composer.json')) hits.push(/laravel\/framework|symfony\//.test(read(join(dir, 'composer.json'))) ? ['web', 'PHP framework'] : [null, 'PHP']);
  if (has('Gemfile')) hits.push(/gem ['"]rails['"]/.test(read(join(dir, 'Gemfile'))) ? ['web', 'Rails'] : [null, 'Ruby']);
  if (has('dbt_project.yml')) hits.push(['data', 'dbt']);
  if (has('Chart.yaml')) hits.push(['infrastructure', 'Helm']);
  if (names.some((n) => n.endsWith('.tf'))) hits.push(['infrastructure', 'Terraform']);
  return hits;
}

function list(dir) {
  try { return readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)); } catch { return []; }
}

/** Nearest ancestor with .git; without one, the start directory itself. */
export function findRoot(start) {
  for (let dir = resolve(start); ; dir = dirname(dir)) {
    if (existsSync(join(dir, '.git'))) return dir;
    if (dirname(dir) === dir) return resolve(start);
  }
}

/** @returns {{root, name, kinds, parts, guides, design, specs, truncated}} */
export function buildContext(start = process.cwd()) {
  const root = findRoot(start);
  const rel = (p) => relative(root, p).replace(/\\/g, '/') || '.';
  const parts = [];
  const design = [];
  let queue = [{ dir: root, depth: 0 }];
  let seen = 0;
  while (queue.length && seen < MAX_DIRS) {
    const { dir, depth } = queue.shift();
    seen++;
    const entries = list(dir);
    const names = entries.map((e) => e.name);
    const hits = detect(dir, names);
    if (hits.length) {
      parts.push({
        path: rel(dir),
        kinds: [...new Set(hits.map(([k]) => k).filter(Boolean))],
        tech: [...new Set(hits.map(([, label]) => label))],
      });
    }
    design.push(...names.filter((n) => DESIGN.test(n)).map((n) => rel(join(dir, n))));
    if (depth < MAX_DEPTH) {
      for (const e of entries) if (e.isDirectory() && !e.name.startsWith('.') && !SKIP.has(e.name)) queue.push({ dir: join(dir, e.name), depth: depth + 1 });
    }
  }
  const specs = list(join(root, 'docs', 'specs'))
    .filter((e) => e.isDirectory() && existsSync(join(root, 'docs', 'specs', e.name, 'spec.json')))
    .map((e) => `docs/specs/${e.name}`);
  return {
    root,
    name: basename(root),
    kinds: [...new Set(parts.flatMap((p) => p.kinds))],
    parts,
    guides: GUIDES.filter((g) => existsSync(join(root, g))),
    design,
    specs,
    truncated: queue.length > 0,
  };
}

// Directory names come from the repository. Keep them to plain path characters
// so that a name cannot carry instructions or line breaks into the context.
const safe = (s) => String(s).replace(/[^\p{L}\p{N}@._/-]/gu, '_').slice(0, 80);
const some = (items, max) => items.slice(0, max).map(safe).join(', ') + (items.length > max ? ` and ${items.length - max} more` : '');

/** Full profile for the agent. */
export function formatContext(c) {
  const out = [`project: ${safe(c.name)}`];
  out.push(`kinds: ${c.kinds.join(', ') || 'unknown (read the code and decide)'}`);
  if (c.parts.length) out.push('parts:', ...c.parts.slice(0, 20).map((p) => `  ${safe(p.path)}: ${p.tech.join(', ')}${p.kinds.length ? ` (${p.kinds.join(', ')})` : ''}`));
  if (c.parts.length > 20) out.push(`  and ${c.parts.length - 20} more`);
  out.push(`read first: ${some(c.guides, 8) || 'no guide files'}`);
  if (c.design.length) out.push(`design system: ${some(c.design, 6)}`);
  out.push(`existing specs: ${some(c.specs, 20) || 'none'}`);
  if (c.kinds.length) out.push('preview form:', ...c.kinds.map((k) => `  ${k}: ${PREVIEW[k]}`));
  if (c.truncated) out.push('note: large repository, scan stopped early; look further yourself');
  return out.join('\n');
}

/** One line for the prompt hook. */
export function summarizeContext(c) {
  const bits = [];
  if (c.parts.length) {
    const tech = [...new Set(c.parts.flatMap((p) => p.tech))];
    bits.push(`${c.kinds.join(', ') || 'kind unknown'} (${tech.slice(0, 6).join(', ')})`);
  }
  const guides = c.guides.filter((g) => /^(CLAUDE|AGENTS|ARCHITECTURE|DESIGN)\.md$/.test(g));
  if (guides.length) bits.push(`read ${guides.join(', ')}`);
  if (c.specs.length) bits.push(`existing specs: ${some(c.specs, 5)}`);
  return bits.length ? `Repository: ${bits.join('; ')}.` : '';
}
