import { type Signal, computed, linkedSignal } from '@angular/core';
import { isSameValue } from '../logic/same-value';
import type { WjGridCellChange, WjGridCellsChange } from '../model/wj-grid-cells-change';

/** What a {@link wjGridDraft} is made of. */
export type WjGridDraftOptions<T> = {
  /** The rows of the app, without the changes. */
  readonly rows: Signal<readonly T[]>;
  /** The key of a row, as the grid's `rowId`. */
  readonly rowId: (row: T) => string | number;
} & (
  | {
      /** The value of a cell where a column's `id` is not the name of a field; `write` goes with it. */
      readonly read: (row: T, columnId: string) => unknown;
      /** A copy of the row with the value: do not change `row`. */
      readonly write: (row: T, columnId: string, value: unknown) => T;
    }
  | { readonly read?: undefined; readonly write?: undefined }
);

/** Changes of rows that are not final yet (#281). */
export interface WjGridDraft<T> {
  /** The app's rows with the changes in; a row without changes is the same object. */
  readonly rows: Signal<readonly T[]>;
  /** Takes a `cellsChange` of the grid. */
  write(change: WjGridCellsChange<T>): void;
  /** What differs from the app's rows: `row` and `previous` are the app's. */
  readonly changes: Signal<readonly WjGridCellChange<T>[]>;
  /** How many cells differ. */
  readonly count: Signal<number>;
  /** How many changes belong to rows that are not in the app's rows now. */
  readonly asideCount: Signal<number>;
  /** Whether a cell differs, for the grid's `isCellChanged`. */
  readonly isChanged: (row: T, columnId: string) => boolean;
  /** Forgets the changes, of one row or of all. */
  discard(rowKey?: string | number): void;
}

type RowKey = string | number;

/** How values are read and written. */
interface DraftFields<T> {
  readonly read: (row: T, columnId: string) => unknown;
  readonly write: (row: T, columnId: string, value: unknown) => T;
}

/** The new values of a row, by column id. */
type RowValues = ReadonlyMap<string, unknown>;

type DraftValues = ReadonlyMap<RowKey, RowValues>;

/**
 * Keeps the user's changes until the app saves or discards them (#281, D4):
 *
 * ```ts
 * readonly draft = wjGridDraft({ rows: this.weeks, rowId: (week) => week.id });
 * ```
 * ```html
 * <wj-grid [rows]="draft.rows()" [isCellChanged]="draft.isChanged" (cellsChange)="draft.write($event)" … />
 * ```
 *
 * Once the app's rows have a value, its change is forgotten, so saving needs no call. Call
 * `discard(rowKey)` after you write your rows when the server stores another value than it was sent,
 * when a value is an object or a list, which comes back as another one, or when nothing shows the draft at that time. The changes of
 * a row that leaves the app's rows, as on another page of a server, are kept aside until it is back.
 */
export function wjGridDraft<T extends object>(options: WjGridDraftOptions<T>): WjGridDraft<T> {
  const { rows: appRows, rowId } = options;
  const { read, write }: DraftFields<T> = options.read
    ? options
    : { read: readField, write: writeField };

  const rowsByKey = computed(() => new Map(appRows().map((row) => [rowId(row), row])));

  /** Without what the app has by now, also when its value changes again later. */
  const values = linkedSignal<ReadonlyMap<RowKey, T>, DraftValues>({
    source: rowsByKey,
    computation: (byKey, before) => withoutWritten(before?.value ?? new Map(), byKey, read),
  });

  /** A row stays the same object until its app's row or its changes do. */
  const written = new WeakMap<RowValues, { readonly from: T; readonly row: T }>();
  const withValues = (from: T, rowValues: RowValues): T => {
    const known = written.get(rowValues);
    if (known?.from === from) {
      return known.row;
    }
    const row = [...rowValues].reduce((next, [id, value]) => write(next, id, value), from);
    written.set(rowValues, { from, row });
    return row;
  };

  const rows = computed(() => {
    const draft = values();
    return draft.size === 0
      ? appRows()
      : appRows().map((row) => {
          const rowValues = draft.get(rowId(row));
          return rowValues ? withValues(row, rowValues) : row;
        });
  });

  const changes = computed(() =>
    [...values()].flatMap(([key, rowValues]) => {
      const row = rowsByKey().get(key);
      return row === undefined
        ? []
        : [...rowValues].map(([columnId, value]) => ({
            row,
            columnId,
            value,
            previous: read(row, columnId),
          }));
    }),
  );
  const count = computed(() => changes().length);

  return {
    rows,
    changes,
    count,
    asideCount: computed(
      () => [...values().values()].reduce((sum, { size }) => sum + size, 0) - count(),
    ),
    write: ({ changes: newChanges }) => {
      values.update((draft) => {
        const next = new Map(draft);
        for (const { row, columnId, value } of newChanges) {
          const key = rowId(row);
          next.set(key, new Map(next.get(key)).set(columnId, value));
        }
        return withoutWritten(next, rowsByKey(), read);
      });
    },
    isChanged: (row, columnId) => values().get(rowId(row))?.has(columnId) ?? false,
    discard: (rowKey) => {
      values.update((draft) =>
        rowKey === undefined ? new Map() : new Map([...draft].filter(([key]) => key !== rowKey)),
      );
    },
  };
}

/** The values the app's rows do not have; those of a row that is not there stay. */
function withoutWritten<T>(
  draft: DraftValues,
  rowsByKey: ReadonlyMap<RowKey, T>,
  read: DraftFields<T>['read'],
): DraftValues {
  const left = [...draft].map(([key, rowValues]): [RowKey, RowValues] => {
    const row = rowsByKey.get(key);
    const isLeft = ([columnId, value]: [string, unknown]): boolean =>
      row === undefined || !isSameValue(read(row, columnId), value);
    const kept = [...rowValues].filter(isLeft);
    // The same object for a row of which nothing went: its row is then the same too.
    return [key, kept.length === rowValues.size ? rowValues : new Map(kept)];
  });
  return new Map(left.filter(([, rowValues]) => rowValues.size > 0));
}

function readField(row: object, columnId: string): unknown {
  return (row as Record<string, unknown>)[columnId];
}

function writeField<T extends object>(row: T, columnId: string, value: unknown): T {
  return { ...row, [columnId]: value };
}
