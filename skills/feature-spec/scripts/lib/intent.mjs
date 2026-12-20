// Cheap, deterministic intent detection for the UserPromptSubmit hook.
// It only adds a one-line hint; the skill description stays the primary
// activation mechanism. False negatives are cheap, false positives cost
// context, so the rules lean towards silence.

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
  return pos ? { activate: true, reason: `positive: ${pos}` } : { activate: false, reason: 'no signal' };
}

export const HINT =
  'feature-design: this prompt looks like product or feature specification. ' +
  'If it is, use the skill feature-design:feature-spec to keep the spec as one structured source and an interactive artifact. ' +
  'If superpowers:brainstorming runs, it leads the conversation; feature-spec holds the result. Ignore this hint for bug fixes, refactoring or questions.';
