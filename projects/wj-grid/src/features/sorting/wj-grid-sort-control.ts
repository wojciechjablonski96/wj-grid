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
import { focusedFrom } from '../../core/logic/shadow-root';
import type { WjGridSortKey } from '../../core/model/wj-grid-sort';
import { gridPortsOf } from '../../core/services/grid-ports';

/** The value of the option for a sort, or for groups, the list does not offer. */
const OTHER = 'other';

/** One choice of the control: a column and a direction. */
interface SortOption {
  readonly key: WjGridSortKey;
  readonly value: string;
  readonly label: string;
}

/**
 * Sorts a `wj-grid` drawn as cards, which has no header to sort from (#606), and groups its rows
 * (#285). A sibling of the grid, bound with a template reference:
 *
 * ```html
 * <wj-grid-sort-control [for]="grid" />
 * <wj-grid #grid [cardBelow]="40" [rows]="members()" [columns]="columns" [(sort)]="sort" />
 * ```
 *
 * A `select` with both directions of each sortable column a card shows, and "Not sorted". It writes
 * the grid's own `sort`, as a header does: the new sort is announced and a paginator goes back to
 * the first page. A second `select` groups by one of the `groupable` columns, when there are any. It shows only while the grid draws cards; a table sorts from its headers.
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
  private readonly groupSelect = viewChild<ElementRef<HTMLSelectElement>>('groupSelect');

  /** @internal */
  protected readonly isShown = computed(() => this.port()?.isShown() ?? false);
  /** @internal */
  protected readonly texts = computed(() => this.port()?.intl.texts());

  /** Both directions of each column. @internal */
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

  /** The value of the option that stands for the grid's sort; empty for no sort. @internal */
  protected readonly selected = computed(() => {
    const [first, ...others] = this.port()?.sortKeys() ?? [];
    if (!first) {
      return '';
    }
    const value = valueOf(first);
    const isOffered =
      others.length === 0 && this.options().some((option) => option.value === value);
    return isOffered ? value : OTHER;
  });

  /**
   * A sort by several keys, or by a column not offered, in words; null for any other (D4).
   *
   * @internal
   */
  protected readonly otherSort = computed(() =>
    this.selected() === OTHER ? (this.port()?.sortSentence() ?? null) : null,
  );

  /** @internal */
  protected readonly groupColumns = computed(() => this.port()?.groupColumns() ?? []);
  /** @internal */
  protected readonly canGroup = computed(
    () => this.groupColumns().length > 0 || (this.port()?.groupedBy().length ?? 0) > 0,
  );

  /**
   * The value of the option that stands for the grid's groups; empty without any (#285, D8).
   *
   * @internal
   */
  protected readonly group = computed(() => {
    const [first, ...others] = this.port()?.groupedBy() ?? [];
    if (first === undefined) {
      return '';
    }
    return others.length === 0 ? `by:${first}` : OTHER;
  });

  /** Groups in groups, which the list does not offer, in words. @internal */
  protected readonly otherGroups = computed(() =>
    this.group() === OTHER ? (this.port()?.groupSentence() ?? null) : null,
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
      const selects = [this.select()?.nativeElement, this.groupSelect()?.nativeElement];
      const hasFocus = selects.some(
        (select) => select !== undefined && select === focusedFrom(select),
      );
      if (!this.isShown() && hasFocus) {
        this.port()?.focusGrid();
      }
    });
  }

  /** The user chose an option: the grid sorts by it alone. @internal */
  protected choose(value: string): void {
    const option = this.options().find((candidate) => candidate.value === value);
    this.port()?.sortBy(option?.key ?? null);
  }

  /** The user chose what to group by: one column, or none. @internal */
  protected chooseGroup(value: string): void {
    this.port()?.groupBy(value === '' ? null : value.slice('by:'.length));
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
