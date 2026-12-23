// Capabilities: the parts of a feature that are delivered and usable on their own.
// Older specs call them "modules". This file reads the old names, so
// an old spec renders with no change. The input is never changed.

const list = (v) => (Array.isArray(v) ? v : []);
const has = (o, key) => !!o && Object.hasOwn(o, key);

/**
 * Return the spec with the current names: "capabilities" at the top level, in
 * discovery items and in impl; "capability" in the items of impl.capabilities.
 * @returns {{spec: object, legacy: string[], errors: string[]}}
 *   legacy = places that use the old names; errors = places that use both names
 */
export function normalizeCapabilities(spec) {
  const legacy = [];
  const errors = [];
  // Old key -> new key on one object. Both keys together cannot be merged safely.
  const rename = (obj, where, mapItem) => {
    if (!has(obj, 'modules')) return obj;
    if (has(obj, 'capabilities')) {
      errors.push(`${where}: has "modules" and "capabilities"; keep "capabilities" only`);
      return obj;
    }
    const { modules, ...rest } = obj;
    if (!Array.isArray(modules) || modules.length) legacy.push(where); // an empty list has nothing to rename
    return { ...rest, capabilities: mapItem ? list(modules).map(mapItem) : modules };
  };

  let out = rename(spec, 'top level');
  if (spec.architecture?.nodes) {
    const nodes = spec.architecture.nodes.map((n) => {
      if (!has(n.impl, 'modules')) return n;
      const impl = rename(n.impl, `node ${n.id}.impl`, ({ module, ...rest }) => ({ capability: module, ...rest }));
      return impl === n.impl ? n : { ...n, impl };
    });
    out = { ...out, architecture: { ...spec.architecture, nodes } };
  }
  if (spec.discovery) {
    out = { ...out, discovery: spec.discovery.map((d) => rename(d, `discovery "${d.name}"`)) };
  }
  return { spec: out, legacy, errors };
}

export const legacyWarning = (places) =>
  `old format "modules" in ${places.join(', ')}: rename "modules" to "capabilities", and "module" to "capability" inside "impl". The ids can stay`;

/** "uses" must name other capabilities and must not form a circle. */
export function checkUses(capabilities) {
  const errors = [];
  const byId = new Map(list(capabilities).map((c) => [c.id, c]));
  for (const c of byId.values()) {
    for (const id of list(c.uses)) {
      if (id === c.id) errors.push(`capability ${c.id}.uses: a capability cannot use itself`);
      else if (!byId.has(id)) errors.push(`capability ${c.id}.uses: unknown capability "${id}"`);
    }
  }
  if (errors.length) return errors;
  const state = new Map(); // 1 = on the current path, 2 = done
  const visit = (id, path) => {
    if (state.get(id) === 2) return null;
    if (state.get(id) === 1) return [...path.slice(path.indexOf(id)), id];
    state.set(id, 1);
    for (const next of list(byId.get(id).uses)) {
      const circle = visit(next, [...path, id]);
      if (circle) return circle;
    }
    state.set(id, 2);
    return null;
  };
  for (const id of byId.keys()) {
    const circle = visit(id, []);
    if (circle) { errors.push(`capability ${circle[0]}.uses: circle ${circle.join(' → ')}; a capability can use only capabilities delivered before it`); break; }
  }
  return errors;
}
