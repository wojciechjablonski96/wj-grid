import {
  ChangeDetectionStrategy,
  Component,
  type OnChanges,
  type OnDestroy,
  type SimpleChanges,
  afterRenderEffect,
  booleanAttribute,
  computed,
  effect,
  input,
  isDevMode,
  signal,
  untracked,
} from '@angular/core';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type {
  CalculatedColumns,
  CalculatedColumnsPort,
} from '../../core/contracts/calculated-columns-port';
import {
  WJ_GRID_CALCULATED_EN,
  type WjGridCalculatedTexts,
} from '../../core/i18n/calculated-texts';
import type { MenuItem } from '../../core/contracts/menu-contributor';
import { MOST_EXPRESSIONS } from '../../core/logic/expression-set';
import type { WjGridCalculatedColumn } from '../../core/model/wj-grid-calculated-column';
import { gridPortsOf } from '../../core/services/grid-ports';
import { calculatedColumns } from './calculated-columns';
import { type CalculatedItemId, calculatedMenuItems, headersUsing } from './calculated-menu-items';
import { type CalculationOptions, calculationOf, repeatedIds } from './calculation';
import { WjGridCalculatedDialog } from './wj-grid-calculated-dialog';

/** The dialog that is open, for a column of `port`; `entry` is `null` for a new one. */
interface OpenCalculation {
  readonly port: CalculatedColumnsPort;
  readonly entry: WjGridCalculatedColumn | null;
}

/**
 * Calculates the columns in the `calculatedColumns` of a `wj-grid` (#886). A sibling of the grid,
 * bound with a template reference:
 *
 * ```html
 * <wj-grid #grid [rows]="orders()" [columns]="columns" [(calculatedColumns)]="calculated" />
 * <wj-grid-calculated-columns [for]="grid" />
 * ```
 *
 * They come after the columns of the app, and people sort, filter, group, copy and export them as
 * the others. People write them in a dialog, from the menu of a header, or from a button of the app
 * with `add()` and `edit()`. One that cannot be calculated has blank cells, and its header says why.
 * With rows of a server (`remote`) they are only shown, unless `column` says more. One for each grid:
 * a second one is refused with a dev warning.
 */
@Component({
  selector: 'wj-grid-calculated-columns',
  imports: [WjGridCalculatedDialog],
  templateUrl: './wj-grid-calculated-columns.html',
  styleUrl: './wj-grid-calculated-columns.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridCalculatedColumns implements OnChanges, OnDestroy {
  /** The grid whose columns are calculated: a template reference to a `wj-grid`. */
  readonly for = input.required<object>();
  /**
   * Changes a calculated column: its width, its group, a currency as `format`, for example. It gets
   * the column and its entry in `calculatedColumns`, and gives the column to use. Without it the
   * column can do what at least one column of the app can: `sortable`, `filterable`, `groupable`,
   * `resizable`, `hideable`; its `minWidth` is 8. Its `id`, `type` and `value` stay, and it is never
   * `editable`; `format` is not called for a blank cell. For the total of a sum or an average there
   * is `aggregateFormat`.
   */
  readonly column = input<
    (column: WjGridColumn<unknown>, calculated: WjGridCalculatedColumn) => WjGridColumn<unknown>
  >((column) => column);
  /** The words, in English by default; `WJ_GRID_CALCULATED_IT` has the Italian ones. */
  readonly texts = input<WjGridCalculatedTexts>(WJ_GRID_CALCULATED_EN);
  /**
   * Lets people add, change and remove calculated columns. With `false` they are calculated, and
   * nothing about them is in the menus.
   */
  readonly editable = input(true, { transform: booleanAttribute });

  private readonly port = signal<CalculatedColumnsPort | null>(null);
  /** What the grid asks. */
  private readonly calculated: CalculatedColumns = {
    columns: computed(() => {
      const port = this.port();
      return port ? calculatedColumns(port, this.options()) : [];
    }),
    offersItems: ({ id }) => this.offersItems(id),
    menuItems: ({ id }) => this.menuItems(id),
    runMenuItem: (columnId, id) => this.runMenuItem(columnId, id as CalculatedItemId),
    isOpen: () => this.opened().length > 0,
  };
  /** @internal */
  protected readonly options = computed<CalculationOptions>(() => ({
    texts: this.texts(),
    change: this.column(),
  }));
  /** The entries that are columns of the grid. */
  private readonly list = computed(() => {
    const port = this.port();
    return port ? calculationOf(port, this.options()).list : [];
  });
  /** The dialog, or none. @internal */
  protected readonly opened = signal<readonly OpenCalculation[]>([]);
  /** Leaves the place of the grid free; `null` while there is none. */
  private unbind: (() => void) | null = null;
  /** The ids of the last warning, which comes once for the same ones. */
  private warnedIds = '';

  constructor() {
    effect(() => this.dropWithoutEntry());
    if (isDevMode()) {
      // After a render: the inputs of the grid are there, also when it comes after this one.
      afterRenderEffect(() => this.warnOfRepeatedIds());
    }
  }

  /** Binds when `for` changes. */
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['for']) {
      this.leave();
      this.bindTo(this.for());
    }
  }

  /** Takes the columns out of the grid. */
  ngOnDestroy(): void {
    this.leave();
  }

  /**
   * Opens the dialog for a new column, as the menu of a header does: for a button of the app, where
   * cards have no headers. `false` when nothing opens: without a grid, with `editable` off, with a
   * dialog of the grid open, or with 50 calculated columns.
   */
  add(): boolean {
    return untracked(() => {
      // Those that the app's own columns took the id of count too: the list keeps them.
      const count = this.port()?.list().length ?? 0;
      return count < MOST_EXPRESSIONS && this.open(null);
    });
  }

  /**
   * Opens the dialog of a calculated column. `false` when nothing opens: as for `add()`, or when no
   * calculated column has this id.
   */
  edit(id: string): boolean {
    return untracked(() => {
      const entry = this.list().find((other) => other.id === id);
      return entry !== undefined && this.open(entry);
    });
  }

  /** @internal */
  protected onSaved(dialog: OpenCalculation, entry: WjGridCalculatedColumn): void {
    this.drop(dialog);
    const { port } = dialog;
    const list = port.list();
    if (dialog.entry) {
      port.write(list.map((other) => (other.id === entry.id ? entry : other)));
      port.announcer.announceLater(() => this.texts().changed(entry.header));
    } else {
      port.write([...list, entry]);
      port.focusHeader(entry.id);
      port.announcer.announceLater(() => this.texts().added(entry.header));
    }
  }

  /** The dialog ended; the app may have opened another by now. @internal */
  protected drop(dialog: OpenCalculation): void {
    this.opened.update((opened) => opened.filter((other) => other !== dialog));
  }

  private open(entry: WjGridCalculatedColumn | null): boolean {
    const port = this.port();
    if (!port || !this.editable() || this.opened().length > 0) {
      return false;
    }
    return port.act(() => this.opened.set([{ port, entry }]));
  }

  /** The app took the column away while it is written: there is nothing to save. */
  private dropWithoutEntry(): void {
    const ids = new Set(this.list().map(({ id }) => id));
    this.opened.update((opened) => {
      const left = opened.filter(({ entry }) => !entry || ids.has(entry.id));
      return left.length < opened.length ? left : opened;
    });
  }

  private offersItems(columnId: string): boolean {
    const port = this.port();
    if (!port || !this.editable()) {
      return false;
    }
    return columnId === port.alwaysShown() || this.list().some(({ id }) => id === columnId);
  }

  /** The columns of a pivot have none of the items: people do not see the rows (#888, D15). */
  private isOfRows(columnId: string, port: CalculatedColumnsPort): boolean {
    return [...port.appColumns(), ...this.list()].some(({ id }) => id === columnId);
  }

  private menuItems(columnId: string): readonly MenuItem[] {
    const port = this.port();
    return this.editable() && port && this.isOfRows(columnId, port)
      ? calculatedMenuItems(columnId, this.list(), port.list().length, this.texts())
      : [];
  }

  private runMenuItem(columnId: string, id: CalculatedItemId): void {
    switch (id) {
      case 'add-calculated':
        this.add();
        break;
      case 'edit-calculated':
        this.edit(columnId);
        break;
      case 'remove-calculated':
        this.remove(columnId);
        break;
    }
  }

  /** The focus goes to the header that takes the place of the column, as after "Hide column". */
  private remove(columnId: string): void {
    const port = this.port();
    const entry = this.list().find(({ id }) => id === columnId);
    if (!port || !entry || headersUsing(columnId, this.list()).length > 0) {
      return;
    }
    const index = port.shown().indexOf(columnId);
    port.write(port.list().filter(({ id }) => id !== columnId));
    const shown = port.shown();
    if (index >= 0 && shown.length > 0) {
      port.focusHeader(shown[Math.min(index, shown.length - 1)]);
    }
    port.announcer.announceLater(() => this.texts().removed(entry.header));
  }

  private bindTo(grid: object): void {
    const port = gridPortsOf(grid)?.calculatedColumns;
    this.unbind = port?.bind(this.calculated, () => this.leave()) ?? null;
    this.port.set(this.unbind && port ? port : null);
    if (!this.unbind && isDevMode()) {
      console.warn(
        port
          ? 'wj-grid-calculated-columns: a second one is bound to this grid and is ignored; bind one per grid.'
          : 'wj-grid-calculated-columns: `for` is not a wj-grid; bind it with a template reference.',
      );
    }
  }

  private leave(): void {
    this.unbind?.();
    this.unbind = null;
    this.port.set(null);
    this.opened.set([]);
  }

  private warnOfRepeatedIds(): void {
    const port = this.port();
    const repeated = port ? repeatedIds(port.appColumns(), port.list()) : [];
    const ids = repeated.map((id) => `"${id}"`).join(', ');
    if (ids && ids !== this.warnedIds) {
      console.warn(
        `wj-grid-calculated-columns: ${ids} in "calculatedColumns" is the id of a column in ` +
          '"columns", and is left out.',
      );
    }
    this.warnedIds = ids;
  }
}
