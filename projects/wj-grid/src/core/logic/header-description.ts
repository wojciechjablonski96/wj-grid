/** A column or a group: what a header description is read from (#451). */
interface Described {
  readonly header: string;
  readonly headerDescription?: string;
}

/**
 * The description a header has (D4): none when unset, empty, or the header again, which would be
 * read twice.
 */
export function descriptionOf({ header, headerDescription }: Described): string | null {
  const description = headerDescription?.trim();
  return description && description !== header.trim() ? description : null;
}

/** A description that repeats the header, so the grid ignores it (D4). */
export function repeatsHeader({ header, headerDescription }: Described): boolean {
  const description = headerDescription?.trim();
  return !!description && description === header.trim();
}
