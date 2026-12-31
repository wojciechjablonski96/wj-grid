import type { Signal } from '@angular/core';
import type { WjGridColumn } from '../angular/wj-grid-column';
import type { WjGridColumnGroup } from '../angular/wj-grid-column-group';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { WjGridResolvedColumn } from '../angular/wj-grid-resolved-column';
import type { GroupLevel, GroupRow } from '../logic/group-rows';
import type { TotalRow } from '../logic/total-row';
import type { WjGridPivot } from '../model/wj-grid-pivot';
import type { WjGridSortKey } from '../model/wj-grid-sort';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { PivotQuestion, SentPivot } from './remote-port';

/** The id of the made column with the labels of the row groups (#888, D5). */
export const PIVOT_ROWS_ID = 'pivot:rows';

/** What `wj-grid-pivot` gives the grid (#888, D19), read only while the grid is pivoted. */
export interface Pivot<T = unknown> {
  /** The made columns, in place of those of the app. */
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  readonly columnGroups: Signal<readonly WjGridColumnGroup[]>;
  /**
   * What each made column shows, by its id: its source column with the total chosen, under the id of
   * the made one, as totals are kept by group and id (D13). The column of the labels is not there.
   */
  readonly cellColumns: Signal<ReadonlyMap<string, WjGridResolvedColumn<T>>>;
  /** The rows of a group that a made column is of; `null` when there are none. */
  cellGroup(group: GroupRow<T>, columnId: string): GroupRow<T> | null;
  /** The made columns that one is the total of, other totals too; none for others (#891, D5). */
  partsOf(columnId: string): ReadonlySet<string>;
  /** The last row, of all the rows (D12). */
  readonly total: Signal<TotalRow<T>>;
  /** What the models ask of a server that makes the pivot (#889, D5). */
  readonly question: Signal<PivotQuestion>;
  /** The key of the sort that counts in the pivot of a server; `null` for none (#889, D4). */
  readonly sortKey: Signal<WjGridSortKey | null>;
}

/** What people change of a pivot in its panel; what is not here stays. */
export interface PivotChange {
  readonly groupBy?: readonly string[];
  readonly pivot?: WjGridPivot | null;
}

/**
 * What a grid gives `wj-grid-pivot` next to it (#888, D19). The made columns come from these alone:
 * they are the columns shown, so what comes from those, such as the sort in effect, would be a
 * circle.
 */
export interface PivotPort<T = unknown> {
  /** Takes the one place there is; `null` when it is taken. `onGone` runs if the grid is destroyed. */
  bind(pivot: Pivot, onGone: () => void): (() => void) | null;
  /** Whether a tree has the rows, or a server that makes no pivot: there is none of them. */
  readonly isRefused: Signal<boolean>;
  /** Whether the models ask for a pivot: a `pivot`, a component and rows that can have one (D2). */
  readonly isWanted: Signal<boolean>;
  /** Whether the grid is pivoted: with a server, whether what it sent last is (#889, D7). */
  readonly isShown: Signal<boolean>;
  /** Whether a server makes the pivot. The `rows` are then none of its rows. */
  readonly isRemote: Signal<boolean>;
  /** The pivot that the server sent; `null` before that, and without a server that makes one. */
  readonly sent: Signal<SentPivot | null>;
  /** The model, cleaned; `null` for no pivot. */
  readonly pivot: Signal<WjGridPivot | null>;
  /** The model of the sort, with the keys without effect. */
  readonly sort: Signal<readonly WjGridSortKey[]>;
  /** The ids that the rows are grouped by, those without effect too. */
  readonly groupBy: Signal<readonly string[]>;
  /** The columns of the grid, by id, the hidden ones too. */
  readonly columns: Signal<ReadonlyMap<string, WjGridResolvedColumn<T>>>;
  /** The columns that the rows are grouped by, the outermost first. */
  readonly rowFields: Signal<readonly WjGridResolvedColumn<T>[]>;
  /** The rows that pass the filters. */
  readonly rows: Signal<readonly T[]>;
  /** The groups of a column by their value, ascending, whatever the sort. */
  levelOf(column: WjGridResolvedColumn<T>): GroupLevel<T>;
  labelOf(group: GroupRow<T>): string;
  readonly intl: Pick<WjGridIntl, 'locale' | 'texts'>;
  /** Writes the models as the person's doing, with one `stateChange`. */
  write(change: PivotChange): void;
  /** Its `announceLater` waits for the answer of the server too. */
  readonly announcer: Pick<GridAnnouncer, 'announce' | 'announceLater' | 'speakThrough'>;
}
