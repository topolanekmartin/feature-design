import { mkdtempSync, cpSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const SKILL = join(ROOT, 'skills', 'feature-spec');
export const EXAMPLES = join(SKILL, 'assets', 'examples');
export const EXAMPLE_NAMES = ['room-booking-conflicts', 'webhook-retries', 'price-import', 'rezervace-mistnosti', 'predani-smeny'];

export const FIXTURES = join(ROOT, 'tests', 'fixtures');
export const loadFixture = (name) => JSON.parse(readFileSync(join(FIXTURES, name, 'spec.json'), 'utf8'));

export const loadExample = (name) => JSON.parse(readFileSync(join(EXAMPLES, name, 'spec.json'), 'utf8'));

/** Copy an example into a fresh temp dir; optionally mutate its spec. */
export function tempExample(name, mutate) {
  const dir = mkdtempSync(join(tmpdir(), 'hfa-'));
  cpSync(join(EXAMPLES, name), dir, { recursive: true, filter: (src) => !src.endsWith('artifact.html') });
  if (mutate) {
    const spec = JSON.parse(readFileSync(join(dir, 'spec.json'), 'utf8'));
    mutate(spec);
    writeFileSync(join(dir, 'spec.json'), JSON.stringify(spec, null, 2));
  }
  return dir;
}
