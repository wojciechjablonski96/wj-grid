/**
 * What a header cell stands for: a column, or one fragment of a group (#448 D1, #449 D1). A
 * resize and a header menu each belong to one.
 */
export type HeaderTarget =
  | { readonly kind: 'column'; readonly columnId: string }
  | {
      readonly kind: 'group';
      /** The fragment's key in the header plan, e.g. `details#0`. */
      readonly key: string;
      readonly groupId: string;
      readonly originColumnId: string;
    };

/** A group fragment's target. */
export type GroupTarget = Extract<HeaderTarget, { kind: 'group' }>;

/** Whether two targets are the same column or the same group fragment. */
export function sameTarget(a: HeaderTarget, b: HeaderTarget): boolean {
  return identityOf(a) === identityOf(b);
}

/** A target's identity: its column's id or its fragment's key, kept apart by kind. */
export function identityOf(target: HeaderTarget): string {
  return target.kind === 'column' ? `column:${target.columnId}` : `group:${target.key}`;
}
