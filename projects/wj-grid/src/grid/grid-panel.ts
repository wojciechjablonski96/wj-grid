import { type Signal, computed, isDevMode } from '@angular/core';
import type { ColumnListDrag } from '../core/column-list/column-list-drag';
import type { ColumnReads } from '../core/contracts/column-commands';
import type { PanelColumns, PanelFilter, PanelPort } from '../core/contracts/panel-port';
import type { WjGridColumn } from '../core/angular/wj-grid-column';
import type { WjGridIntl } from '../core/angular/wj-grid-intl';
import type { AnnouncerVoice, GridAnnouncer } from '../core/services/grid-announcer';
import type { ColumnChooserState } from '../features/column-chooser/column-chooser-state';
import type { FilterDialogState } from '../features/filtering/filter-dialog-state';
import type { GridFiltering } from '../features/filtering/grid-filtering';

/** What {@link GridPanel} reads of the grid, and calls. */
export interface GridPanelInputs<T> {
  readonly host: HTMLElement;
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'speakThrough'>;
  readonly columnModel: Pick<ColumnReads<T>, 'chooserAvailable'>;
  /** The columns of the app, as people ordered them: those that filter (#888, D15). */
  readonly listed: Signal<readonly WjGridColumn<T>[]>;
  readonly reorderColumns: Signal<boolean>;
  readonly chooser: ColumnChooserState<T>;
  readonly filtering: Pick<GridFiltering<T>, 'words' | 'applyFilter' | 'clearAll'>;
  readonly filterDialog: Pick<FilterDialogState<T>, 'openFor'>;
  /** Runs an action from outside the grid (`outsideAction`). */
  act(run: () => void): void;
  isDestroyed(): boolean;
}

/**
 * The grid's side of `wj-grid-side-panel` (#292): the columns and the filters, written by those who
 * write them for the menus and the dialogs.
 */
export class GridPanel<T> implements PanelPort {
  readonly intl: Pick<WjGridIntl, 'texts'>;

  readonly columns = computed(() =>
    this.inputs.columnModel.chooserAvailable() ? this.chooserColumns : null,
  );

  readonly filters = computed<readonly PanelFilter[]>(() => {
    const words = this.inputs.filtering.words();
    return this.inputs
      .listed()
      .filter((column) => column.filterable)
      .map(({ id, header }) => ({ id, header, words: words.get(id) ?? null }));
  });

  private readonly chooserColumns: PanelColumns;

  constructor(private readonly inputs: GridPanelInputs<T>) {
    this.intl = inputs.intl;
    const { chooser } = inputs;
    this.chooserColumns = {
      items: chooser.chooserItems,
      canMove: inputs.reorderColumns,
      canReset: chooser.chooserCanReset,
      drag: this.dragOf(chooser.moves),
      toggleColumn: (change) => this.inputs.act(() => chooser.onChooserToggle(change)),
      toggleGroup: (change) => this.inputs.act(() => chooser.onChooserGroupToggle(change)),
      moveColumn: (move) => this.inputs.act(() => chooser.onChooserMove(move)),
      moveGroup: (move) => this.inputs.act(() => chooser.onChooserGroupMove(move)),
      reset: () => this.inputs.act(() => chooser.onChooserReset()),
    };
  }

  openFilter(columnId: string, from: HTMLElement): void {
    this.inputs.act(() => {
      if (this.isDrawn()) {
        this.inputs.filterDialog.openFor(columnId, { element: from });
      } else if (isDevMode()) {
        console.warn('wj-grid: a filter opens only while the grid is shown; ignored.');
      }
    });
  }

  removeFilter(columnId: string): void {
    this.inputs.act(() => this.inputs.filtering.applyFilter(columnId, null));
  }

  removeAllFilters(): void {
    this.inputs.act(() => this.inputs.filtering.clearAll());
  }

  speakThrough(voice: AnnouncerVoice): () => void {
    return this.inputs.announcer.speakThrough(voice);
  }

  /** The drags of the chooser, from outside the grid. */
  private dragOf(moves: ColumnListDrag): ColumnListDrag {
    return {
      placesOf: (unit) => moves.placesOf(unit),
      drop: (unit, target) => {
        if (target) {
          this.inputs.act(() => moves.drop(unit, target));
        } else if (!this.inputs.isDestroyed()) {
          // Nothing is written, so a move or a resize by keys in the grid goes on (#858, D2).
          moves.drop(unit, null);
        }
      },
    };
  }

  /** The dialog is in the grid: when that is hidden it would block the page, unseen. */
  private isDrawn(): boolean {
    const { host } = this.inputs;
    // Not in jsdom, where an app may run its tests.
    return (
      typeof host.checkVisibility !== 'function' ||
      host.checkVisibility({ visibilityProperty: true })
    );
  }
}
