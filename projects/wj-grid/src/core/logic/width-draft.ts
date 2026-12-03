import { HeaderTarget, sameTarget } from './header-target';

/**
 * The widths shown while a resize is dragged (`inMode` false) or in resize mode (`inMode` true),
 * in rem, by column id. Never written to `widths` before the resize ends (#448, D2).
 */
export interface WidthDraft {
  readonly target: HeaderTarget;
  readonly widths: Readonly<Record<string, number>>;
  readonly inMode: boolean;
}

/** The draft of one column's resize. */
export function columnDraft(columnId: string, width: number, inMode: boolean): WidthDraft {
  return { target: { kind: 'column', columnId }, widths: { [columnId]: width }, inMode };
}

/** Whether `draft` is the resize of `target`: the same column, or the same group fragment. */
export function isDraftOf(draft: WidthDraft | null, target: HeaderTarget): draft is WidthDraft {
  return draft !== null && sameTarget(draft.target, target);
}

/** The width `draft` shows a column at, or null when the draft does not change it. */
export function draftedWidth(draft: WidthDraft | null, columnId: string): number | null {
  return draft && Object.hasOwn(draft.widths, columnId) ? draft.widths[columnId] : null;
}
