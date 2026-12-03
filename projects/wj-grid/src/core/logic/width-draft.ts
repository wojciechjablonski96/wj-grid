/** What one resize changes: one column, or one fragment of a group (#448, D1). */
export type ResizeTarget =
  | { readonly kind: 'column'; readonly columnId: string }
  | {
      readonly kind: 'group';
      /** The fragment's key in the header plan, e.g. `details#0`. */
      readonly key: string;
      readonly groupId: string;
      readonly originColumnId: string;
    };

/**
 * The widths shown while a resize is dragged (`inMode` false) or in resize mode (`inMode` true),
 * in rem, by column id. Never written to `widths` before the resize ends (#448, D2).
 */
export interface WidthDraft {
  readonly target: ResizeTarget;
  readonly widths: Readonly<Record<string, number>>;
  readonly inMode: boolean;
}

/** The draft of one column's resize. */
export function columnDraft(columnId: string, width: number, inMode: boolean): WidthDraft {
  return { target: { kind: 'column', columnId }, widths: { [columnId]: width }, inMode };
}

/** Whether `draft` is the resize of `target`: the same column, or the same group fragment. */
export function isDraftOf(draft: WidthDraft | null, target: ResizeTarget): draft is WidthDraft {
  return draft !== null && identityOf(draft.target) === identityOf(target);
}

/** A target's identity: its column's id or its fragment's key, kept apart by kind. */
function identityOf(target: ResizeTarget): string {
  return target.kind === 'column' ? `column:${target.columnId}` : `group:${target.key}`;
}

/** The width `draft` shows a column at, or null when the draft does not change it. */
export function draftedWidth(draft: WidthDraft | null, columnId: string): number | null {
  return draft && Object.hasOwn(draft.widths, columnId) ? draft.widths[columnId] : null;
}
