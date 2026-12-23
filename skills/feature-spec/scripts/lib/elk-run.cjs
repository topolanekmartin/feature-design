// Runs ELK layouts in their own process: a JSON array of graphs on stdin, the laid-out graphs on stdout.
// layout.mjs calls it, so a slow or broken layout can be stopped by a time limit.
const { join } = require('node:path');
const ELK = require(join(__dirname, '..', '..', 'vendor', 'elkjs', 'elk.bundled.js'));

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => { input += chunk; });
process.stdin.on('end', () => {
  const elk = new ELK();
  Promise.all(JSON.parse(input).map((graph) => elk.layout(graph)))
    .then((graphs) => process.stdout.write(JSON.stringify(graphs, (key, value) => (key === '$H' ? undefined : value))))
    .catch((e) => { process.stderr.write(String(e?.message || e)); process.exit(1); });
});
