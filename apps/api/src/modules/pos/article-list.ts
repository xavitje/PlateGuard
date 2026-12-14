/**
 * An article list from the till, pasted or saved as CSV: "number;name" per line, with a
 * semicolon, tab or comma between. A line whose number has no digit (a header) is skipped, as
 * are empty lines. Quotes around a cell are taken off. The first name for a number counts.
 */
export function parseArticleList(text: string): { externalItemId: string; name: string }[] {
  const seen = new Map<string, string>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const sep = line.includes(';') ? ';' : line.includes('\t') ? '\t' : ',';
    const [id, ...rest] = line.split(sep).map((c) =>
      c
        .trim()
        .replace(/^"(.*)"$/, '$1')
        .trim(),
    );
    const name = rest.find((c) => c.length > 0);
    if (!id || !/\d/.test(id) || !name || seen.has(id)) continue;
    seen.set(id, name.slice(0, 200));
  }
  return [...seen].map(([externalItemId, name]) => ({ externalItemId, name }));
}
