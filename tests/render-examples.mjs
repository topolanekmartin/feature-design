// Renders every example into its own directory (artifact.html is gitignored).
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderToFile } from '../skills/feature-spec/scripts/lib/render.mjs';

const root = fileURLToPath(new URL('../skills/feature-spec/assets/examples/', import.meta.url));
let failed = 0;
for (const name of readdirSync(root)) {
  const r = renderToFile(join(root, name));
  if (!r.html) failed++;
  console.log(`${r.html ? 'ok  ' : 'FAIL'} ${name}${r.errors.length ? `\n  ${r.errors.join('\n  ')}` : ''}`);
}
process.exit(failed ? 1 : 0);
