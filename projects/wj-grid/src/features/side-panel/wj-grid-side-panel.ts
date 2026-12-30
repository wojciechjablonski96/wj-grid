import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  isDevMode,
  signal,
} from '@angular/core';
import { WjGridColumnList } from '../../core/column-list/wj-grid-column-list';
import type { PanelColumns, PanelPort } from '../../core/contracts/panel-port';
import { WjGridIcon } from '../../core/icon/wj-grid-icon';
import { focusedFrom } from '../../core/logic/shadow-root';
import { gridPortsOf } from '../../core/services/grid-ports';

let nextPanelId = 0;

/**
 * The columns and the filters of a `wj-grid`, always in view (#292). A sibling of the grid, bound
 * with a template reference:
 *
 * ```html
 * <wj-grid #grid reorderColumns [rows]="members()" [columns]="columns" [(filters)]="filters" />
 * <wj-grid-side-panel [for]="grid" />
 * ```
 *
 * "Columns" is the list of the column chooser, there when columns are `hideable` or the grid has
 * `reorderColumns`. "Filters" has the `filterable` columns: each opens the grid's filter dialog.
 * It fills the width it is given, and scrolls when the app gives it a height. Place it beside the
 * grid, or in a drawer over it: the grid must be shown, not `display: none`.
 */
@Component({
  selector: 'wj-grid-side-panel',
  templateUrl: './wj-grid-side-panel.html',
  styleUrl: './wj-grid-side-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WjGridColumnList, WjGridIcon],
  host: { '(click)': 'focusPressed($event)' },
})
export class WjGridSidePanel {
  /** The grid it is about: a template reference to a `wj-grid`. */
  readonly for = input.required<object>();
  /** The name of the panel, "Columns and filters" by default: a page with two grids names each. */
  readonly label = input<string>();

  /** The grid's port; `undefined` when `for` is not a grid, and nothing is then drawn. */
  private readonly port = computed(() => gridPortsOf(this.for())?.panel);
  /** @internal */
  protected readonly texts = computed(() => this.port()?.intl.texts());
  /** @internal */
  protected readonly columns = computed(() => this.port()?.columns() ?? null);
  /** @internal */
  protected readonly filters = computed(() => this.port()?.filters() ?? []);
  /** @internal */
  protected readonly isFiltered = computed(() =>
    this.filters().some(({ words }) => words !== null),
  );
  /** @internal */
  protected readonly isEmpty = computed(
    () => this.columns() === null && this.filters().length === 0,
  );

  /** @internal */
  protected readonly id = `wj-grid-panel-${nextPanelId++}`;
  /**
   * What the grid says while focus is here: in a modal drawer its own region is silent (D11).
   *
   * @internal
   */
  protected readonly announcement = signal('');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    effect((onCleanup) => {
      const port = this.port();
      if (port) {
        onCleanup(this.speakFor(port));
      } else if (isDevMode()) {
        console.warn(
          'wj-grid-side-panel: `for` is not a wj-grid; bind it with a template reference.',
        );
      }
    });
  }

  /** @internal */
  protected resetColumns(columns: PanelColumns): void {
    if (columns.canReset()) {
      columns.reset();
    }
  }

  /** @internal */
  protected openFilter(columnId: string, event: Event): void {
    this.port()?.openFilter(columnId, event.currentTarget as HTMLElement);
  }

  /** The button goes with the filter, so focus goes to the one that opens it. @internal */
  protected removeFilter(columnId: string): void {
    this.host.querySelector<HTMLElement>(`[data-filter="${CSS.escape(columnId)}"]`)?.focus();
    this.port()?.removeFilter(columnId);
  }

  /** @internal */
  protected removeAllFilters(): void {
    this.host.querySelector<HTMLElement>('[data-filter]')?.focus();
    this.port()?.removeAllFilters();
  }

  /**
   * Safari gives a pressed button or box no focus, and what is said would be said elsewhere.
   *
   * @internal
   */
  protected focusPressed(event: Event): void {
    if (!this.hasFocus()) {
      (event.target as Element).closest<HTMLElement>('button, input')?.focus();
    }
  }

  private hasFocus(): boolean {
    return this.host.contains(focusedFrom(this.host));
  }

  private speakFor(port: PanelPort): () => void {
    this.announcement.set('');
    return port.speakThrough({
      announcement: this.announcement,
      hasFocus: () => this.hasFocus(),
    });
  }
}
