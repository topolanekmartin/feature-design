// Reader-facing text: one structure for criteria and scenarios, and checks that
// keep it easy to scan. The checks are advice (warnings). Meaning comes first.

const list = (v) => (Array.isArray(v) ? v : []);
const bullets = (v) => (Array.isArray(v) ? v : v ? [v] : []);
export const TEXT_LIMITS = { nameWords: 6, sentenceWords: 16 };

/**
 * Old specs have criteria[].text and scenarios[].given/when/then. Return the
 * same spec in the current structure. The input is not changed.
 * @returns {{spec: object, legacy: string[]}} legacy = ids in the old format
 */
export function normalizeText(spec) {
  const legacy = [];
  const out = { ...spec };
  if (spec.criteria) {
    out.criteria = spec.criteria.map((c) => {
      if (c.text === undefined) return c;
      legacy.push(c.id);
      const { text, ...rest } = c;
      return { name: text, definition: [text], ...rest };
    });
  }
  if (spec.scenarios) {
    out.scenarios = spec.scenarios.map((s) => {
      const { given, when, then, ...rest } = s;
      const alternatives = s.alternatives?.map(({ then: t, ...a }) => (t === undefined ? a : { expected: bullets(t), ...a }));
      const old = given !== undefined || when !== undefined || then !== undefined;
      if (old || s.alternatives?.some((a) => a.then !== undefined)) legacy.push(s.id);
      return {
        ...(given !== undefined && { preconditions: bullets(given) }),
        ...(when !== undefined && { steps: bullets(when) }),
        ...(then !== undefined && { expected: then === null ? null : bullets(then) }),
        ...rest,
        ...(alternatives && { alternatives }),
      };
    });
  }
  return { spec: out, legacy };
}

/** Errors for parts the reader cannot do without. */
export function missingParts(spec) {
  const errors = [];
  for (const c of list(spec.criteria)) {
    if (!c.name) errors.push(`criterion ${c.id}: missing "name"`);
    if (!list(c.definition).length) errors.push(`criterion ${c.id}: missing "definition"`);
  }
  for (const s of list(spec.scenarios)) {
    for (const key of ['preconditions', 'steps']) if (!list(s[key]).length) errors.push(`scenario ${s.id}: missing "${key}"`);
    if (s.expected === undefined || (s.expected && !s.expected.length)) errors.push(`scenario ${s.id}: missing "expected" (null when it is not decided)`);
    for (const a of list(s.alternatives)) if (!list(a.expected).length) errors.push(`scenario ${s.id}.alternatives.${a.id}: missing "expected"`);
  }
  return errors;
}

export const words = (text) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
// A sentence end followed by a new sentence. Quoted text is one unit.
export const isSplit = (text) => /[\p{L}\p{N})][.!?]\s+\p{Lu}/u.test(text.replace(/„[^“]*“|“[^”]*”|"[^"]*"/gu, 'x'));

/** Advice on names and sentences. Old-format items are skipped. */
export function checkText(spec, legacy = []) {
  const warnings = [];
  const skip = new Set(legacy);
  const name = (where, text, seen) => {
    const n = words(text);
    if (n > TEXT_LIMITS.nameWords) warnings.push(`${where}: name has ${n} words; prefer 2–5. Move conditions to the details`);
    const key = text.trim().toLowerCase();
    if (seen.has(key)) warnings.push(`${where}: same name as ${seen.get(key)}; the reader cannot tell them apart`);
    else seen.set(key, where);
  };
  const sentences = (where, items) => {
    for (const text of list(items)) {
      const start = `${where}: "${text.length > 50 ? `${text.slice(0, 50)}…` : text}"`;
      if (isSplit(text)) warnings.push(`${start} holds more than one sentence; use one bullet for each idea`);
      else if (words(text) > TEXT_LIMITS.sentenceWords) warnings.push(`${start} has ${words(text)} words; prefer 3–10. Split it if the meaning stays the same`);
    }
  };
  const seenC = new Map(), seenS = new Map();
  for (const c of list(spec.criteria)) {
    if (skip.has(c.id)) continue;
    name(`criterion ${c.id}`, c.name, seenC);
    sentences(`criterion ${c.id}`, c.definition);
    const all = c.definition.join(' ');
    const lost = (c.value?.match(/\d+(?:[.,:]\d+)*/g) || []).find((v) => !all.includes(v));
    if (lost) warnings.push(`criterion ${c.id}: value "${c.value}" is not in the definition; the definition must be complete on its own`);
  }
  for (const q of list(spec.questions)) {
    if (!/\?\s*$/.test(q.text)) warnings.push(`question ${q.id}: ask a question; end it with "?"`);
    else if (words(q.text) > TEXT_LIMITS.sentenceWords) warnings.push(`question ${q.id}: ${words(q.text)} words; prefer one short question. Move the context to the options`);
    for (const o of list(q.options)) {
      if (typeof o === 'string') continue;
      if (words(o.label) > TEXT_LIMITS.nameWords) warnings.push(`question ${q.id}: option "${o.label}" has ${words(o.label)} words; prefer 2–5. Move the rest to "impact"`);
      sentences(`question ${q.id}.option "${o.label}"`, [o.impact, o.reason].filter(Boolean).flatMap((t) => t.split(/(?<=[.!?])\s+(?=\p{Lu})/u)));
      sentences(`question ${q.id}.option "${o.label}".expected`, o.expected);
    }
  }
  for (const s of list(spec.scenarios)) {
    if (skip.has(s.id)) continue;
    name(`scenario ${s.id}`, s.title, seenS);
    for (const key of ['preconditions', 'steps', 'actual', 'expected']) sentences(`scenario ${s.id}.${key}`, s[key]);
    for (const a of list(s.alternatives)) sentences(`scenario ${s.id}.alternatives.${a.id}`, a.expected);
  }
  return warnings;
}
