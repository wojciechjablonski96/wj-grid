import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  input,
  isDevMode,
  viewChild,
} from '@angular/core';
import type { WjGridSortKey } from '../../core/model/wj-grid-sort';
import { gridPortsOf } from '../../core/services/grid-ports';

/** The value of the option for a sort the list does not offer. */
const OTHER_SORT = 'other';

/** One choice of the control: a column and a direction. */
interface SortOption {
  readonly key: WjGridSortKey;
  readonly value: string;
  readonly label: string;
}

/**
 * Sorts a `wj-grid` drawn as cards, which has no header to sort from (#606). A sibling of the
 * grid, bound with a template reference:
 *
 * ```html
 * <wj-grid-sort-control [for]="grid" />
 * <wj-grid #grid [cardBelow]="40" [rows]="members()" [columns]="columns" [(sort)]="sort" />
 * ```
 *
 * A `select` with both directions of each sortable column a card shows, and "Not sorted". It writes
 * the grid's own `sort`, as a header does: the new sort is announced and a paginator goes back to
 * the first page. It shows only while the grid draws cards; a table sorts from its headers.
 */
@Component({
  selector: 'wj-grid-sort-control',
  templateUrl: './wj-grid-sort-control.html',
  styleUrl: './wj-grid-sort-control.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Inline, so no `display` rule of the app shows the control over a table (D6).
  host: { '[style.display]': "isShown() ? null : 'none'" },
})
export class WjGridSortControl {
  /** The grid to sort: a template reference to a `wj-grid`. */
  readonly for = input.required<object>();

  /** The grid's port; `undefined` when `for` is not a grid, and the control is then hidden. */
  private readonly port = computed(() => gridPortsOf(this.for())?.sort);
  private readonly select = viewChild<ElementRef<HTMLSelectElement>>('select');

  protected readonly isShown = computed(() => this.port()?.isShown() ?? false);
  protected readonly texts = computed(() => this.port()?.intl.texts());

  /** Both directions of each column. */
  protected readonly options = computed<readonly SortOption[]>(() => {
    const port = this.port();
    if (!port) {
      return [];
    }
    const texts = port.intl.texts();
    return port
      .columns()
      .flatMap(({ id, header }) => [
        sortOption(id, 'asc', texts.sortOption(header, texts.sortAscending)),
        sortOption(id, 'desc', texts.sortOption(header, texts.sortDescending)),
      ]);
  });

  /** The value of the option that stands for the grid's sort; empty for no sort. */
  protected readonly selected = computed(() => {
    const [first, ...others] = this.port()?.sortKeys() ?? [];
    if (!first) {
      return '';
    }
    const value = valueOf(first);
    const isOffered =
      others.length === 0 && this.options().some((option) => option.value === value);
    return isOffered ? value : OTHER_SORT;
  });

  /** A sort by several keys, or by a column not offered, in words; null for any other (D4). */
  protected readonly otherSort = computed(() =>
    this.selected() === OTHER_SORT ? (this.port()?.sortSentence() ?? null) : null,
  );

  constructor() {
    effect(() => {
      if (isDevMode() && !this.port()) {
        console.warn(
          'wj-grid-sort-control: `for` is not a wj-grid; bind it with a template reference.',
        );
      }
    });

    // After the render, so the table that takes the place of the cards has its cells (D6).
    afterRenderEffect(() => {
      const select = this.select()?.nativeElement;
      const hasFocus = select !== undefined && select === select.ownerDocument.activeElement;
      if (!this.isShown() && hasFocus) {
        this.port()?.focusGrid();
      }
    });
  }

  /** The user chose an option: the grid sorts by it alone. */
  protected choose(value: string): void {
    const option = this.options().find((candidate) => candidate.value === value);
    this.port()?.sortBy(option?.key ?? null);
  }
}

function valueOf({ columnId, direction }: WjGridSortKey): string {
  return `${direction}:${columnId}`;
}

function sortOption(
  columnId: string,
  direction: WjGridSortKey['direction'],
  label: string,
): SortOption {
  const key = { columnId, direction };
  return { key, value: valueOf(key), label };
}
