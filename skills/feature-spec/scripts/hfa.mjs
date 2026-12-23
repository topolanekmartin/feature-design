#!/usr/bin/env node
// Feature Design CLI. No npm dependencies; needs Node.js 18+. Uses the vendored elkjs (vendor/elkjs).
//
//   node hfa.mjs context [dir] [--json]
//   node hfa.mjs init <dir> --id <slug> --title "<title>" --definition "<text>"
//   node hfa.mjs validate <dir|spec.json>
//   node hfa.mjs render <dir|spec.json> [--out <file>]
//   node hfa.mjs handoff <dir|spec.json> [--capability <id>] [--out <file>]   (--module <id> still works)
//   node hfa.mjs strings <dir>      interface text to translate for a language without built-in text
//
// Exit codes: 0 ok, 1 spec errors, 2 usage error.

import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { loadSpec, renderToFile } from './lib/render.mjs';
import { validateSpec } from './lib/validate.mjs';
import { buildHandoff } from './lib/handoff.mjs';
import { buildContext, formatContext } from './lib/context.mjs';
import { builtInFor, writeStringsTemplate, UI_FILE } from './lib/strings.mjs';

const SCHEMA_URL = 'https://github.com/feature-design/feature-design/schema/spec.schema.json';

function parseArgs(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) flags[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined ? true : argv[++i];
    else pos.push(argv[i]);
  }
  return { pos, flags };
}

function report(errors, warnings) {
  for (const e of errors) console.log(`error   ${e}`);
  for (const w of warnings) console.log(`warning ${w}`);
}

function usage(msg) {
  if (msg) console.error(msg);
  console.error('usage: hfa.mjs <init|validate|render|handoff|strings> <dir|spec.json> [options]\n       hfa.mjs context [dir] [--json]');
  process.exit(2);
}

const [cmd, ...rest] = process.argv.slice(2);
const { pos, flags } = parseArgs(rest);
const target = pos[0];
if (!cmd || (!target && cmd !== 'context')) usage();

try {
  if (cmd === 'context') {
    const dir = target || (typeof flags.json === 'string' ? flags.json : '.');
    if (!existsSync(dir)) usage(`${dir} does not exist`);
    const context = buildContext(dir);
    console.log(flags.json ? JSON.stringify(context, null, 2) : formatContext(context));
  } else if (cmd === 'init') {
    if (!flags.id || !flags.title) usage('init needs --id and --title');
    const file = join(target, 'spec.json');
    if (existsSync(file)) usage(`${file} exists; init never overwrites`);
    mkdirSync(target, { recursive: true });
    const spec = {
      $schema: SCHEMA_URL,
      version: 1,
      id: flags.id,
      title: flags.title,
      ...(typeof flags.lang === 'string' && { lang: flags.lang }),
      definition: typeof flags.definition === 'string' ? flags.definition : 'Not defined yet.',
      updated: new Date().toLocaleDateString('sv-SE'),
      architecture: { clusters: [], nodes: [], edges: [] },
      symbols: [],
      criteria: [],
      scenarios: [],
      questions: [],
      discovery: [],
    };
    writeFileSync(file, JSON.stringify(spec, null, 2) + '\n');
    console.log(`created ${file}`);
  } else if (cmd === 'strings') {
    const { spec, dir } = loadSpec(target);
    const lang = spec.lang || 'en';
    if (builtInFor(lang)) { console.log(`"${lang}" has built-in interface text; nothing to translate`); process.exit(0); }
    const { file, created } = writeStringsTemplate(dir);
    console.log(created ? `created ${file}: translate every value into "${lang}". Keep the keys and the {placeholders}` : `${UI_FILE} exists; edit it, never overwrite it`);
  } else if (cmd === 'validate') {
    const { spec, dir } = loadSpec(target);
    const { errors, warnings } = validateSpec(spec, { dir });
    report(errors, warnings);
    console.log(errors.length ? `invalid: ${errors.length} error(s)` : `valid${warnings.length ? ` with ${warnings.length} warning(s)` : ''}`);
    process.exit(errors.length ? 1 : 0);
  } else if (cmd === 'render') {
    const r = renderToFile(target, typeof flags.out === 'string' ? flags.out : undefined);
    report(r.errors, r.warnings);
    if (!r.html) { console.log('not rendered: fix the errors'); process.exit(1); }
    console.log(`rendered ${relative(process.cwd(), r.file) || r.file}`);
  } else if (cmd === 'handoff') {
    const { spec, file, dir } = loadSpec(target);
    const only = flags.capability ?? flags.module; // --module: the old name of the option
    const md = buildHandoff(spec, { capabilityId: typeof only === 'string' ? only : undefined, dir, specPath: relative(process.cwd(), file).replace(/\\/g, '/') });
    if (typeof flags.out === 'string') { writeFileSync(flags.out, md); console.log(`wrote ${flags.out}`); }
    else process.stdout.write(md);
  } else {
    usage(`unknown command "${cmd}"`);
  }
} catch (e) {
  console.error(`error   ${e.message}`);
  process.exit(1);
}
