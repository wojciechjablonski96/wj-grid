/**
 * The strings of `raw`, the first of each; `null` when it is no list. `dropped` gets the path of
 * each entry that is left out.
 */
export function uniqueStrings(raw: unknown, path: string, dropped: string[]): string[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }
  const seen = new Set<string>();
  raw.forEach((id: unknown, index) => {
    if (typeof id === 'string' && !seen.has(id)) {
      seen.add(id);
    } else {
      dropped.push(`${path}.${index}`);
    }
  });
  return [...seen];
}
