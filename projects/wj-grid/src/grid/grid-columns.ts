import { type Signal, computed } from '@angular/core';
import type { WjGridColumn } from '../core/angular/wj-grid-column';
import type { WjGridColumnGroup } from '../core/angular/wj-grid-column-group';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import type { Pivot } from '../core/contracts/pivot-port';
import { regather } from '../core/logic/column-moves';
import { effectiveOrder } from '../core/logic/column-order';
import { firstById } from '../core/logic/group-collapse';
import { chosenSides, pinSideOrder } from '../core/logic/pin-layout';
import {
  alwaysShownId,
  isHiddenByUser,
  sameColumns,
  searchedColumns,
} from '../core/logic/shown-columns';
import type { WjGridPin } from '../core/model/wj-grid-column-base';
import { moveGroupsOf } from './column-arrangement';

/** What {@link GridColumns} reads. */
export interface GridColumnsInputs<T> {
  /** The columns of the app, the calculated ones after them. */
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  readonly columnGroups: Signal<readonly WjGridColumnGroup[]>;
  readonly pivot: Signal<Pivot<T> | null>;
  /** Whether the rows come from a server. */
  readonly isRemote: Signal<boolean>;
  readonly visibility: Signal<Readonly<Record<string, boolean>>>;
  readonly order: Signal<readonly string[]>;
  readonly pinning: Signal<Readonly<Record<string, WjGridPin>>>;
  /** What the app says, which a pivot does not change. */
  readonly pinColumns: Signal<boolean>;
  /** All of `columns` by id, for the current language. */
  readonly resolved: Signal<ReadonlyMap<string, WjGridResolvedColumn<T>>>;
  /** Of the columns shown, which are those of the app without a pivot. */
  readonly shown: {
    readonly allResolved: Signal<readonly WjGridResolvedColumn<T>[]>;
  };
}

/**
 * The two lists of columns of the grid (#888, D19). What reads the rows of the app, such as a
 * filter, reads the columns of the app; what draws reads the columns shown. They are the same
 * objects without a pivot. In one, those shown are made from the rows, so nothing that the rows
 * come from may read them: it would be a circle.
 */
export class GridColumns<T> {
  /** The columns shown: the boxes of the app that select rows, then those of the pivot. */
  readonly shown = computed<readonly WjGridColumn<T>[]>(() => {
    const pivot = this.inputs.pivot();
    return pivot ? [...this.boxes(), ...pivot.columns()] : this.inputs.columns();
  });

  readonly shownGroups = computed<readonly WjGridColumnGroup[]>(
    () => this.inputs.pivot()?.columnGroups() ?? this.inputs.columnGroups(),
  );

  /** The column of the app that never hides. */
  readonly alwaysShown = computed(() => alwaysShownId(this.inputs.columns()));

  /** The columns of the app that the quick filter reads, whatever the grid's width (#274, D3). */
  readonly searched = computed(
    () => searchedColumns(this.inputs.columns(), this.alwaysShown(), this.inputs.visibility()),
    { equal: sameColumns },
  );

  /** Every column of the app, the hidden ones too, for the current language. */
  readonly allResolved = computed<readonly WjGridResolvedColumn<T>[]>(() =>
    this.inputs.pivot() ? [...this.inputs.resolved().values()] : this.inputs.shown.allResolved(),
  );

  /** Those that people did not hide, whatever the grid's width, in the order of the app. */
  readonly notHidden = computed(() =>
    this.allResolved().filter(
      ({ id, source }) =>
        id === this.alwaysShown() || !isHiddenByUser(source, this.inputs.visibility()),
    ),
  );

  /** The side that each column of the app is pinned to. */
  readonly sides = computed(() =>
    chosenSides(this.inputs.columns(), this.inputs.pinning(), this.inputs.pinColumns()),
  );

  /** Every column of the app, in the order people gave them: as the chooser has them, by side. */
  readonly listed = computed<readonly WjGridColumn<T>[]>(() => {
    const columns = this.inputs.columns();
    const byId = new Map(columns.map((column) => [column.id, column]));
    const ordered = effectiveOrder([...byId.keys()], this.inputs.order());
    const groups = moveGroupsOf(columns, firstById(this.inputs.columnGroups()));
    const ids = pinSideOrder(regather(ordered, groups, this.sides()), this.sides());
    return ids.flatMap((id) => byId.get(id) ?? []);
  });

  /** They stay at the start with the labels of the groups. */
  private readonly boxes = computed(() =>
    // The rows under the groups of a server are not here to be marked (#889, D9).
    this.inputs.isRemote()
      ? []
      : this.inputs
          .columns()
          .filter((column) => column.rowSelector)
          .map((column): WjGridColumn<T> => ({ ...column, pinned: 'start' })),
  );

  constructor(private readonly inputs: GridColumnsInputs<T>) {}
}
