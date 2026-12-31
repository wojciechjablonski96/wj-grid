import type { WjGridCellChange } from '../model/wj-grid-cells-change';
import { isBlank } from './blank';
import { cellChange, hasFormulaAt } from './cell-change';
import { isEditableAt } from './cell-fill';
import { refusalOf } from './cell-validation';
import type { ResolvedColumn } from './resolve-column';
import { toDate } from './to-date';
import { valueKeyOf } from './value-key';

/** A column of the groups, with what it says of the rows that move, in their order. */
interface EntryColumn<T> {
  readonly column: ResolvedColumn<T>;
  readonly keyOf: (row: T) => string | null;
  readonly keys: readonly (string | null)[];
  readonly writable: readonly boolean[];
  /** Whether the app takes the value with a key in all the rows that lack it, once asked. */
  readonly accepted: Map<string | null, boolean>;
}

/**
 * The values that put rows in another group (#289, D9). What does not depend on the group is read
 * once: a page may have thousands of groups, and as many rows may move.
 */
export class GroupEntry<T> {
  private readonly columns: readonly EntryColumn<T>[];

  constructor(
    private readonly rows: readonly T[],
    columns: readonly ResolvedColumn<T>[],
    mayWrite: (row: T, columnId: string) => boolean,
  ) {
    this.columns = columns.map((column) => {
      const keyOf = valueKeyOf(column.source, column.value, column.text);
      return {
        column,
        keyOf,
        keys: rows.map(keyOf),
        writable: rows.map(
          (row) =>
            isEditableAt(column.source, row) &&
            // The value of a group is no formula, and would replace this one (#887, D10).
            !hasFormulaAt(column, row) &&
            mayWrite(row, column.id),
        ),
        accepted: new Map(),
      };
    });
  }

  /** Whether the rows may join those that stay in an innermost group. */
  mayJoin(staying: readonly T[]): boolean {
    return this.columns.every((entry) => {
      const key = entry.keyOf(staying[0]);
      const isInAlready = entry.keys.every((own) => own === key);
      return (
        isInAlready ||
        (entry.keys.every((own, index) => own === key || entry.writable[index]) &&
          staying.every((row) => isWhole(entry.column, entry.column.value(row))) &&
          this.isAccepted(entry, key, entry.column.value(staying[0])))
      );
    });
  }

  /** What to write in the rows to put them with `anchor`: of each column in which they differ. */
  changesTo(anchor: T): readonly WjGridCellChange<T>[] {
    return this.columns.flatMap(({ column, keyOf, keys }) => {
      const key = keyOf(anchor);
      const value = column.value(anchor);
      return this.rows
        .filter((_, index) => keys[index] !== key)
        .map((row) => cellChange(column, row, value));
    });
  }

  private isAccepted(entry: EntryColumn<T>, key: string | null, value: unknown): boolean {
    let isAccepted = entry.accepted.get(key);
    if (isAccepted === undefined) {
      isAccepted = this.rows.every(
        (row, index) => entry.keys[index] === key || refusalOf(entry.column, value, row) === null,
      );
      entry.accepted.set(key, isAccepted);
    }
    return isAccepted;
  }
}

/**
 * Whether a group shares all its value says: not the hour of a day, nor what a `valueKey` leaves out
 * of a plain value, such as the day of a month. A row would get one that nobody chose.
 */
function isWhole<T>({ source }: ResolvedColumn<T>, value: unknown): boolean {
  if (isBlank(value)) {
    return true;
  }
  const isDate = value instanceof Date;
  if (source.valueKey && (isDate || typeof value !== 'object')) {
    return false;
  }
  const date = isDate || source.type === 'date' ? toDate(value) : undefined;
  return !date || isMidnight(date);
}

function isMidnight(date: Date): boolean {
  return date.getTime() === new Date(date).setHours(0, 0, 0, 0);
}
