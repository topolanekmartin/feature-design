// Minimal JSON Schema validator for the subset used by spec.schema.json.
// Supported: type, const, enum, pattern, minLength, maxLength, minItems, required,
// properties, additionalProperties:false, items, $ref (local "#/$defs/..").
// Zero dependencies on purpose: plugin install does not run npm install.

export function validateSchema(schema, data) {
  const errors = [];
  walk(schema, data, '', schema, errors);
  return errors;
}

function typeOf(v) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (Number.isInteger(v)) return 'integer';
  return typeof v;
}

function typeMatches(expected, v) {
  const t = typeOf(v);
  if (expected === 'number') return t === 'number' || t === 'integer';
  return expected === t;
}

function resolve(root, ref) {
  if (!ref.startsWith('#/')) throw new Error(`Unsupported $ref ${ref}`);
  return ref.slice(2).split('/').reduce((node, key) => node[key], root);
}

function walk(s, v, path, root, errors) {
  if (s.$ref) s = resolve(root, s.$ref);
  const at = path || '(root)';
  if (s.type !== undefined) {
    const types = Array.isArray(s.type) ? s.type : [s.type];
    if (!types.some((t) => typeMatches(t, v))) {
      errors.push(`${at}: must be ${types.join(' or ')}`);
      return;
    }
  }
  if ('const' in s && v !== s.const) errors.push(`${at}: must be ${JSON.stringify(s.const)}`);
  if (s.enum && !s.enum.includes(v)) errors.push(`${at}: must be one of ${s.enum.join(', ')}`);
  if (typeof v === 'string') {
    if (s.pattern && !new RegExp(s.pattern).test(v)) errors.push(`${at}: does not match ${s.pattern}`);
    if (s.minLength !== undefined && v.length < s.minLength) errors.push(`${at}: too short`);
    if (s.maxLength !== undefined && v.length > s.maxLength) errors.push(`${at}: longer than ${s.maxLength} characters`);
  }
  if (typeOf(v) === 'object') {
    for (const key of s.required || []) {
      if (!(key in v)) errors.push(`${at}: missing "${key}"`);
    }
    const props = s.properties || {};
    for (const [key, val] of Object.entries(v)) {
      if (props[key]) walk(props[key], val, `${path}${path ? '.' : ''}${key}`, root, errors);
      else if (s.additionalProperties === false) errors.push(`${at}: unknown property "${key}"`);
    }
  }
  if (Array.isArray(v) && s.minItems !== undefined && v.length < s.minItems) errors.push(`${at}: needs at least ${s.minItems} item(s)`);
  if (Array.isArray(v) && s.items) {
    v.forEach((item, i) => walk(s.items, item, `${path}[${i}]`, root, errors));
  }
}
