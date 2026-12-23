// Runs the scripts of a rendered artifact against a small stand-in for the DOM.
// It records what the page writes, so a test can read the result without a browser.
import vm from 'node:vm';

/** saved: the state the page kept before a reload. */
export function runPage(html, { saved } = {}) {
  const els = new Map();
  const listeners = {};
  const make = (id) => ({
    id, hidden: false, innerHTML: '', textContent: '', checked: false, style: {}, dataset: {}, shadowRoot: null, listeners: {},
    classList: { add() {}, remove() {} },
    setAttribute() {}, focus() {}, scrollIntoView() {},
    addEventListener(type, fn) { this.listeners[type] = fn; },
    attachShadow() { this.shadowRoot = make(`${id}#shadow`); return this.shadowRoot; },
    querySelector: () => make('query'),
    getContext: () => ({ measureText: (text) => ({ width: String(text).length * 7 }) }),
  });
  const get = (id) => { if (!els.has(id)) els.set(id, make(id)); return els.get(id); };
  get('hfa-data').textContent = html.match(/id="hfa-data">([\s\S]*?)<\/script>/)[1];
  const document = {
    body: make('body'),
    getElementById: get,
    createElement: make,
    querySelector: () => null,
    addEventListener(type, fn) { listeners[type] = fn; },
  };
  const context = {
    document, location: { hash: '' }, CSS: { escape: (s) => s },
    getComputedStyle: () => ({ fontFamily: 'sans-serif' }),
    matchMedia: () => ({ matches: true }),
    addEventListener() {},
    claude: { hot: { data: saved ?? null } },
  };
  context.window = context; // fragment scripts are registered on window and read as globals
  for (const [, src] of html.matchAll(/<script(?![^>]*application\/json)[^>]*>([\s\S]*?)<\/script>/g)) vm.runInNewContext(src, context);
  return {
    el: get,
    /** Click a button of the page, given its data attributes: click({ cap: 'C1' }). */
    click: (dataset) => listeners.click({ target: { closest: () => ({ dataset }) } }),
    setOnlyOpen(checked) { get('only-open').listeners.change({ target: { checked } }); },
    /** Everything the page wrote, in one string. */
    text: () => [...els.values()].filter((e) => e.id !== 'hfa-data').map((e) => `${e.innerHTML} ${e.textContent}`).join('\n'),
  };
}
