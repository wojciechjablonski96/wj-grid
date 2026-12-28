import { type Signal, computed, isDevMode } from '@angular/core';
import type { ColumnReads } from '../core/contracts/column-commands';
import type { GestureCommands } from '../core/contracts/gesture-commands';
import type { MenuStatus } from '../core/contracts/menu-status';
import type { PanelColumns, PanelFilter, PanelPort } from '../core/contracts/panel-port';
import type { TooltipCommands } from '../core/contracts/tooltip-commands';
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
  readonly reorderColumns: Signal<boolean>;
  readonly chooser: ColumnChooserState<T>;
  readonly filtering: Pick<GridFiltering<T>, 'words' | 'applyFilter' | 'clearAll'>;
  readonly filterDialog: Pick<FilterDialogState<T>, 'openFor'>;
  readonly gestures: Pick<GestureCommands, 'endGesture'>;
  readonly menuStatus: Pick<MenuStatus, 'close'>;
  readonly cellTooltip: Pick<TooltipCommands, 'hideTooltip'>;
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
    return this.inputs.chooser
      .listedColumns()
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
      toggleColumn: (change) => this.act(() => chooser.onChooserToggle(change)),
      toggleGroup: (change) => this.act(() => chooser.onChooserGroupToggle(change)),
      moveColumn: (move) => this.act(() => chooser.onChooserMove(move)),
      moveGroup: (move) => this.act(() => chooser.onChooserGroupMove(move)),
      reset: () => this.act(() => chooser.onChooserReset()),
    };
  }

  openFilter(columnId: string, from: HTMLElement): void {
    this.act(() => {
      if (this.isDrawn()) {
        this.inputs.filterDialog.openFor(columnId, { element: from });
      } else if (isDevMode()) {
        console.warn('wj-grid: a filter opens only while the grid is shown; ignored.');
      }
    });
  }

  removeFilter(columnId: string): void {
    this.act(() => this.inputs.filtering.applyFilter(columnId, null));
  }

  removeAllFilters(): void {
    this.act(() => this.inputs.filtering.clearAll());
  }

  speakThrough(voice: AnnouncerVoice): () => void {
    return this.inputs.announcer.speakThrough(voice);
  }

  /** As when the chooser opens: a gesture is kept as it is, the menu and the tooltip close (D8). */
  private act(run: () => void): void {
    if (this.inputs.isDestroyed()) {
      return;
    }
    this.inputs.gestures.endGesture('commit');
    this.inputs.menuStatus.close();
    this.inputs.cellTooltip.hideTooltip();
    run();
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
