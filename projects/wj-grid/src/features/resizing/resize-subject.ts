import { ownValue } from '../../core/logic/own-value';
import type { SharedChild } from '../../core/logic/group-widths';
import type { WjGridBounds } from '../../core/logic/resolve-column';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import type { HeaderTarget } from '../../core/logic/header-target';

/**
 * What one resize changes, read once as it begins (#448, D3): a column, or the resizable shown
 * columns of a group fragment. Every draft of the resize is computed from it, never from the
 * previous one.
 */
export interface ResizeSubject {
  readonly target: HeaderTarget;
  /** The column's or the group's header, for the announcements. */
  readonly header: string;
  /** Its width as the resize began, in rem: the column's, or the sum of the fragment's columns. */
  readonly original: number;
  readonly bounds: WjGridBounds;
  /** The columns the resize changes, with their widths as the resize began. */
  readonly children: readonly SharedChild[];
  /** The width of the fragment's columns that are not resizable; 0 for a column. */
  readonly fixed: number;
}

/** A column's resize, from `original`, its width now or in resize mode. */
export function columnSubject<T>(column: WjGridResolvedColumn<T>, original: number): ResizeSubject {
  return {
    target: { kind: 'column', columnId: column.id },
    header: column.header,
    original,
    bounds: column.bounds,
    children: [{ id: column.id, width: original, bounds: column.bounds }],
    fixed: 0,
  };
}

/** The entries of `widths` that differ from the children's widths as the resize began (D5). */
export function changedWidths(
  subject: ResizeSubject,
  widths: Readonly<Record<string, number>>,
): Readonly<Record<string, number>> {
  return Object.fromEntries(
    subject.children
      .filter((child) => Object.hasOwn(widths, child.id) && widths[child.id] !== child.width)
      .map((child) => [child.id, widths[child.id]]),
  );
}

/** The subject's width with these children's widths: theirs plus the fixed columns'. */
export function subjectWidth(
  subject: ResizeSubject,
  widths: Readonly<Record<string, number>>,
): number {
  return subject.children.reduce(
    (total, child) => total + (ownValue(widths, child.id) ?? child.width),
    subject.fixed,
  );
}
