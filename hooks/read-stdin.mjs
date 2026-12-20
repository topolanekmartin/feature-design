// Read the hook input JSON from stdin. Returns {} on empty or invalid input.
export async function readStdin() {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  try {
    return JSON.parse(raw || '{}');
  } catch {
    return {};
  }
}
