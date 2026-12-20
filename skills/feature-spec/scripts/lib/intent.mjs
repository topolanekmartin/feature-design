// Cheap, deterministic intent detection for the UserPromptSubmit hook.
// It looks for the intent (design or add a capability), never for domain words,
// so it works the same in a web app, a game or a CLI. It only adds a short
// hint that the agent may ignore; the skill description stays the primary
// activation mechanism.

const POSITIVE = [
  /\bspec(ify|ification|s)?\b/i,
  /\b(feature|product)\s+(spec|design|idea|request|proposal|definition)/i,
  /\bacceptance criteri/i,
  /\buser stor(y|ies)\b/i,
  /\b(given|when|then)\b.*\b(given|when|then)\b/i,
  /\bPRD\b/,
  /\b(new|design|plan|define|shape|scope)\s+(a\s+|the\s+)?feature\b/i,
  /\bfeature\b.*\b(should|would|must)\b/i,
  /\bhow (should|would|will) (it|this|th(e|at) [\w\s-]{1,40}?) (work|behave|look)\b/i,
  // Czech
  /specifik(ace|aci|ovat|uj|ujme)/i,
  /akcepta[čc]n[íi]\s+krit[ée]ri/i,
  /\bsc[ée]n[áa]ř/i,
  /(nov[áo]u?|navrhni|navrhn[eě]me|navrhnout)\s+(funkc|feature|funkcionalit)/i,
  /\bfeature\b.*\b(m[áa]|mus[íi]|by\s+m[eě]l)/i,
  /jak\s+(by\s+)?(to\s+)?(m[áa]|m[eě]l[oa]?)\s+(to\s+)?(fungovat|vypadat|chovat)/i,
];

// \b is ASCII-only in JavaScript, so Czech words need explicit letter borders.
const word = (body) => new RegExp(`(?<!\\p{L})(?:${body})(?!\\p{L})`, 'iu');

// Verbs that ask for new behaviour, in any domain.
const INTENT = [
  word("(?:let['’]?s|let us|help me|i want to|i['’]?d like to|we need to|we should|can you|please)\\s+(?:design|add|build|create|introduce|invent|develop)"),
  /^(?:design|add|build|create|introduce|invent)\s/i,
  word('i have an idea|new (?:mechanic|capability|functionality|command|endpoint|screen|mode)'),
  word('navrhn(?:i|ěme|ete|out)|navrhuj(?:me)?|vymysl(?:i|eme|ete|et)|vymyslíme'),
  word('přidej(?:me|te)?|přidat|přidáme|doplň(?:me|te)?|doplnit|zaveď(?:me|te)?|zavést|vytvoř(?:me|te|it)?|vyvinout|vyvíjet'),
  word('mám nápad|nov(?:ou|á|ý|é) (?:mechanik[ua]|možnost|příkaz|obrazovk[ua]|režim)'),
];

// The same verbs with an object that needs no specification.
const ROUTINE = [
  word("(?:unit |e2e |integration )?tests?|comments?|docs|docstrings?|readme|changelog|logs?|logging|imports?|types?|typings|dependency|dependencies|package|migration|commit|branch|tag|pull request|pr|merge request|mr|file|folder|directory|gitignore|eslint|prettier|ci|screenshot"),
  word('(?:unit |e2e )?test(?:y|ů|u)?|komentář(?:e|ů)?|dokumentac[ei]|log(?:y|ování)?|závislost(?:i)?|balíč(?:ek|ky)|migrac[ei]|commit|větev|soubor(?:y)?|složk[uy]|typ(?:y)?|řádek|název|jméno'),
];

const NEGATIVE = [
  /\b(bug|fix|hotfix|crash|stack ?trace|exception|traceback|regression)\b/i,
  /\b(run|rerun|failing|flaky)\s+(the\s+)?tests?\b/i,
  /\b(refactor|rename|typo|lint|format|bump|upgrade)\b/i,
  /\b(oprav|chyb[au]|pad[áa]|spus[tť]\s+testy|p[řr]ejmenuj|refaktor)/i,
];

/** @returns {{activate: boolean, reason: string}} */
export function classifyPrompt(prompt) {
  const text = String(prompt || '').trim();
  if (text.length < 12 || text.startsWith('/')) return { activate: false, reason: 'short or command' };
  const neg = NEGATIVE.find((r) => r.test(text));
  if (neg) return { activate: false, reason: `negative: ${neg}` };
  const pos = POSITIVE.find((r) => r.test(text));
  if (pos) return { activate: true, reason: `positive: ${pos}` };
  const intent = INTENT.find((r) => r.test(text));
  if (!intent) return { activate: false, reason: 'no signal' };
  const routine = ROUTINE.find((r) => r.test(text));
  return routine ? { activate: false, reason: `routine: ${routine}` } : { activate: true, reason: `intent: ${intent}` };
}

export const HINT =
  'feature-design: this prompt may ask for a new capability or a feature specification. ' +
  'If it is, use the skill feature-design:feature-spec to keep the spec as one structured source and an interactive artifact. ' +
  'If superpowers:brainstorming runs, it leads the conversation; feature-spec holds the result. Ignore this hint for small edits, bug fixes, refactoring or questions.';
