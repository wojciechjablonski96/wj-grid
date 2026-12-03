import { Signal, TemplateRef, computed } from '@angular/core';
import type { MenuFragment } from '../core/contracts/menu-contributor';
import type { TooltipText } from '../core/contracts/tooltip-port';
import type { ViewMetrics } from '../core/contracts/view-metrics';
import type { GroupRowItem, HeaderPlan } from '../core/logic/column-groups';
import { ActiveCell, pageRows } from '../core/logic/grid-navigation';
import { fragmentKeyOf } from '../core/logic/group-navigation';
import { descriptionOf } from '../core/logic/header-description';
import { FragmentPin, PinLayout, fragmentPin } from '../core/logic/pin-layout';
import type { WjGridResolvedColumn } from '../core/logic/resolve-column';
import type { WjGridClass } from '../core/model/wj-grid-class';
import type { WjGridAlign, WjGridColumn } from '../core/model/wj-grid-column';
import type { WjGridColumnGroup } from '../core/model/wj-grid-column-group';
import type { WjGridColumnGroupLabelContext } from '../core/model/wj-grid-column-group-label-context';
import type { WjGridSortDirection, WjGridSortKey } from '../core/model/wj-grid-sort';
import { menuFragment } from '../features/header-menu/menu-fragment';

/**
 * The least height of the header row when a column sorts or resizes, in rem: 48 px of cell at a
 * 16 px root, plus the row's 1 px bottom border, which sits inside its height.
 */
const HEADER_MIN_HEIGHT = 3.0625;

/** What a shown header binds besides its column and size. */
export interface HeaderView {
  /** Its alignment, as `justify-content`. */
  readonly justify: string;
  /** Whether it has a header menu. */
  readonly menu: boolean;
  readonly ariaSort: string | null;
  readonly describedBy: string | null;
  /** Its sort direction, or 'none', for the CSS-drawn indicator. */
  readonly sort: WjGridSortDirection | 'none';
  /** Its position among several sort keys, for the indicator; null with one key or none. */
  readonly sortPosition: number | null;
  /** The app's `headerCellClass` (#451). */
  readonly className: WjGridClass;
}

/** A header description, rendered as a hidden element that `aria-describedby` points at (#451). */
export interface HeaderDescription {
  readonly id: string;
  readonly text: string;
}

/** A group cell or a spacer of a group row, as the template binds it (#264). */
export interface GroupRowCell extends FragmentPin {
  readonly kind: 'group' | 'spacer';
  /** What the template tracks it by: a group cell's fragment key, else `-` and its column. */
  readonly key: string;
  /** The group's id and header; empty for a spacer. */
  readonly groupId: string;
  readonly header: string;
  /** Its `aria-colindex`: its first column's, from 1. */
  readonly colIndex: number;
  readonly span: number;
  /** The sum of the widths of the columns it spans, in rem (D1). */
  readonly width: number;
  /** A group cell's open state, null when collapse does not apply to it (`aria-expanded`). */
  readonly expanded: boolean | null;
  /** Whether every column it spans is being moved, outlined like a moving header (#447). */
  readonly moving: boolean;
  /** Whether a group cell spans a resizable column, so it has a resize handle (#448, D4). */
  readonly resizable: boolean;
  /** Whether a group cell has a header menu (#449, D4). */
  readonly menu: boolean;
  /** `aria-haspopup`: a group cell with a menu, unless it carries `aria-expanded` (#449, D7). */
  readonly hasPopup: 'menu' | null;
  /** `aria-describedby`: its description, then the resize and group menu hints it has; or null. */
  readonly describedBy: string | null;
  /** `aria-keyshortcuts`: Control+Enter when it resizes, then the menu keys; or null. */
  readonly keyShortcuts: string | null;
  /** The group's `headerCellClass`, on every fragment (#451); null for a spacer. */
  readonly className: WjGridClass;
  /** The group's description (#451, D4), or null. */
  readonly description: string | null;
  /** The group's `label` template and its context (#451, D9), or null. */
  readonly label: TemplateRef<WjGridColumnGroupLabelContext> | null;
  readonly labelContext: WjGridColumnGroupLabelContext | null;
}

/** A rendered row: the item, its index in the data and its offset from the top of the body. */
export interface RenderedRow<T> {
  readonly row: T;
  readonly index: number;
  /** In rem. */
  readonly offset: number;
}

/** A sorted column's direction and position among the sort keys, from 1. */
interface ColumnSort {
  readonly direction: WjGridSortDirection;
  readonly position: number;
}

/** The rows in view, plus a few: `[first, end)`. */
interface RowRange {
  readonly first: number;
  readonly end: number;
}

/** What {@link GridView} reads. */
export interface GridViewInputs<T> {
  /** The declared columns. */
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  /** The declared groups, by id (#451, D8). */
  readonly groups: Signal<ReadonlyMap<string, WjGridColumnGroup>>;
  /** The shown columns, by position. */
  readonly resolved: Signal<readonly WjGridResolvedColumn<T>[]>;
  /** The sorted rows. */
  readonly items: Signal<readonly T[]>;
  /** The rows in view, plus a few: `[first, end)`. */
  readonly range: Signal<RowRange>;
  readonly sortKeys: Signal<readonly WjGridSortKey[]>;
  readonly sortState: Signal<ReadonlyMap<string, ColumnSort>>;
  readonly active: Signal<ActiveCell | null>;
  readonly hasMenu: (column: WjGridColumn<T>) => boolean;
  /** Whether a group fragment has a header menu (#449). */
  readonly hasGroupMenu: (fragment: MenuFragment<T>) => boolean;
  /** The row height in rem. */
  readonly rowHeight: Signal<number>;
  readonly rootFontSize: Signal<number>;
  /** The height of the box that scrolls, in px. */
  readonly viewportHeight: Signal<number>;
  /** Per-grid id prefix for the descriptions of headers. */
  readonly gridId: string;
  /** The group rows over the shown columns (#264). */
  readonly headerPlan: Signal<HeaderPlan>;
  readonly pinLayout: Signal<PinLayout>;
  /** The width of each shown column, in rem, by position. */
  readonly solvedWidths: Signal<readonly number[]>;
  /** The shown ids of the unit being moved; empty outside a move (#447). */
  readonly movingIds: Signal<ReadonlySet<string>>;
}

/** A header cell is a flex row (text and sort indicator): its alignment as `justify-content`. */
function justifyOf(align: WjGridAlign): string {
  if (align === 'center') {
    return 'center';
  }
  return align === 'end' ? 'flex-end' : 'flex-start';
}

/**
 * `aria-sort` of a header: only the primary sort key's has one (WAI-ARIA: one header at a time).
 */
function ariaSortOf(
  sortable: boolean | undefined,
  state: ColumnSort | undefined,
): 'ascending' | 'descending' | null {
  if (!sortable || state?.position !== 1) {
    return null;
  }
  return state.direction === 'asc' ? 'ascending' : 'descending';
}

/**
 * The rows of `range`, plus the active data row when it is outside them, in data order.
 * `activeIndex` is the active row's index in `items`, negative on the header row.
 */
function renderedRows<T>(
  items: readonly T[],
  range: RowRange,
  activeIndex: number,
  rowHeight: number,
): RenderedRow<T>[] {
  const entry = (index: number): RenderedRow<T> => ({
    row: items[index],
    index,
    offset: index * rowHeight,
  });
  const isDataRow = activeIndex >= 0 && activeIndex < items.length;
  const rows: RenderedRow<T>[] = [];
  if (isDataRow && activeIndex < range.first) {
    rows.push(entry(activeIndex));
  }
  for (let index = range.first; index < range.end; index++) {
    rows.push(entry(index));
  }
  if (isDataRow && activeIndex >= range.end) {
    rows.push(entry(activeIndex));
  }
  return rows;
}

/** What one group row cell is built from, besides the item itself. */
interface GroupRowContext<T> {
  readonly columns: readonly WjGridResolvedColumn<T>[];
  readonly widths: readonly number[];
  readonly pins: PinLayout;
  readonly movingIds: ReadonlySet<string>;
  /** The fragment keys of the group cells with a menu. */
  readonly menus: ReadonlySet<string>;
  readonly groups: ReadonlyMap<string, WjGridColumnGroup>;
  readonly gridId: string;
}

/** The id of the hidden element that holds a column's or a group's description (D7). */
function descriptionId(gridId: string, kind: 'column' | 'group', id: string): string {
  return `${gridId}-description-${kind}-${id}`;
}

function groupRowCell<T>(item: GroupRowItem, context: GroupRowContext<T>): GroupRowCell {
  const { columns, widths } = context;
  const last = item.firstColumn + item.span - 1;
  const spanned = columns.slice(item.firstColumn, last + 1);
  const group = item.kind === 'group' ? item : null;
  const resizable = group !== null && spanned.some((column) => column.source.resizable);
  const menu = group !== null && context.menus.has(group.key);
  const declared = group ? context.groups.get(group.groupId) : undefined;
  const description = declared ? descriptionOf(declared) : null;
  return {
    kind: item.kind,
    key: group ? group.key : `-${item.firstColumn}`,
    groupId: group?.groupId ?? '',
    header: group?.header ?? '',
    expanded: group?.expanded ?? null,
    moving: group !== null && spanned.every((column) => context.movingIds.has(column.id)),
    resizable,
    menu,
    hasPopup: menu && group?.expanded === null ? 'menu' : null,
    describedBy: joinOrNull([
      description && group ? descriptionId(context.gridId, 'group', group.groupId) : null,
      resizable ? `${context.gridId}-resize-hint` : null,
      menu ? `${context.gridId}-group-menu-hint` : null,
    ]),
    keyShortcuts: joinOrNull([
      resizable ? 'Control+Enter' : null,
      menu ? 'Alt+ArrowDown Shift+F10' : null,
    ]),
    className: declared?.headerCellClass ?? null,
    description,
    ...labelOf(declared, group?.expanded ?? null),
    colIndex: item.firstColumn + 1,
    span: item.span,
    width: widths.slice(item.firstColumn, last + 1).reduce((sum, width) => sum + width, 0),
    ...fragmentPin(columns[item.firstColumn].id, columns[last].id, context.pins),
  };
}

/** A group cell's `label` template and its context (D9), or none. */
function labelOf(
  declared: WjGridColumnGroup | undefined,
  open: boolean | null,
): Pick<GroupRowCell, 'label' | 'labelContext'> {
  if (!declared?.label) {
    return { label: null, labelContext: null };
  }
  return {
    label: declared.label,
    labelContext: { $implicit: declared.header, group: declared, open },
  };
}

/** The non-null parts joined by spaces, or null when there are none. */
function joinOrNull(parts: readonly (string | null)[]): string | null {
  const present = parts.filter((part) => part !== null);
  return present.length > 0 ? present.join(' ') : null;
}

/**
 * What the template renders besides the models (ADR-0007): the rows in the DOM, what each header
 * binds, and the header row's height. Built last, as it reads the header menu.
 */
export class GridView<T> implements ViewMetrics {
  /** A header has a menu; hidden columns count, as for sorting and resizing. */
  readonly anyMenu = computed(() =>
    this.inputs.columns().some((column) => this.inputs.hasMenu(column)),
  );

  /**
   * A column shows only when its group is open or closed (#264, PR 2), so a group cell may carry
   * a toggle. Declared columns count, so the height stays when the user hides one.
   */
  readonly anyCollapsible = computed(() =>
    this.inputs.columns().some((column) => (column.showWhen ?? 'always') !== 'always'),
  );

  /** The fragment keys of the group cells that have a menu (#449, D4). */
  readonly groupMenus = computed(() => {
    const resolved = this.inputs.resolved();
    const keys = this.inputs
      .headerPlan()
      .groupRows.flat()
      .filter((item) => item.kind === 'group')
      .filter((cell) => this.inputs.hasGroupMenu(menuFragment(cell, resolved)))
      .map((cell) => cell.key);
    return new Set(keys);
  });

  /** A group cell has a menu, so the group menu hint is rendered. */
  readonly anyGroupMenu = computed(() => this.groupMenus().size > 0);

  /**
   * The header row's height in rem: the row height, and at least 48 px when a header or a group
   * cell has a menu (a column sorts, resizes or hides, or the column chooser is available) or a
   * group cell may have a toggle.
   */
  readonly headerHeight = computed(() =>
    this.anyMenu() || this.anyGroupMenu() || this.anyCollapsible()
      ? Math.max(this.inputs.rowHeight(), HEADER_MIN_HEIGHT)
      : this.inputs.rowHeight(),
  );

  /** The number of header rows: the group rows, then the leaf header row. */
  readonly headerRowCount = computed(() => this.inputs.headerPlan().rowCount);

  /** The group rows, from the top, each cell with its width and where it sticks. */
  readonly groupRows = computed(() => {
    const context: GroupRowContext<T> = {
      columns: this.inputs.resolved(),
      widths: this.inputs.solvedWidths(),
      pins: this.inputs.pinLayout(),
      movingIds: this.inputs.movingIds(),
      menus: this.groupMenus(),
      groups: this.inputs.groups(),
      gridId: this.inputs.gridId,
    };
    return this.inputs
      .headerPlan()
      .groupRows.map((row) => row.map((item) => groupRowCell(item, context)));
  });

  /** The fragment key of the active group cell, the one Tab stop of the group rows; else null. */
  readonly activeFragmentKey = computed(() => {
    const active = this.inputs.active();
    if (active?.kind !== 'group') {
      return null;
    }
    const ids = this.inputs.resolved().map((column) => column.id);
    return fragmentKeyOf(active, this.inputs.headerPlan(), ids);
  });

  /** The height of all the header rows in rem: what stays at the top while the body scrolls. */
  readonly headerBlockHeight = computed(() => this.headerRowCount() * this.headerHeight());

  /**
   * The rows to render, in data order: the rows in view, plus the active row when it is outside
   * them, so the element that holds focus is never destroyed by scrolling.
   */
  readonly rendered = computed(() => {
    // Row 0 is the header row: data row n is item n - 1. A group cell is in the header too.
    const active = this.inputs.active();
    const activeIndex = (active?.kind === 'cell' ? active.row : 0) - 1;
    return renderedRows(
      this.inputs.items(),
      this.inputs.range(),
      activeIndex,
      this.inputs.rowHeight(),
    );
  });

  /**
   * What each shown header binds besides its column, computed once per change rather than once
   * per binding: whether it has a menu, its alignment, its sort indicator, `aria-sort` and
   * `aria-describedby`.
   */
  readonly headers = computed(() => {
    const sort = this.inputs.sortState();
    const severalKeys = this.inputs.sortKeys().length > 1;
    return new Map<string, HeaderView>(
      this.inputs
        .resolved()
        .map((column) => [column.id, this.headerView(column, sort.get(column.id), severalKeys)]),
    );
  });

  /**
   * The descriptions of the shown columns and drawn groups (#451, D7): one hidden element each,
   * shared by every fragment of a group.
   */
  readonly descriptions = computed(() => {
    const gridId = this.inputs.gridId;
    const result: HeaderDescription[] = [];
    for (const column of this.inputs.resolved()) {
      const text = descriptionOf(column.source);
      if (text) {
        result.push({ id: descriptionId(gridId, 'column', column.id), text });
      }
    }
    const groupIds = new Set<string>();
    for (const cell of this.groupRows().flat()) {
      if (cell.description && !groupIds.has(cell.groupId)) {
        groupIds.add(cell.groupId);
        result.push({ id: descriptionId(gridId, 'group', cell.groupId), text: cell.description });
      }
    }
    return result;
  });

  constructor(private readonly inputs: GridViewInputs<T>) {}

  /**
   * What the tooltip of a header or a group cell says, from the model (#451, D6); null for a
   * data cell.
   */
  tooltipTextOf(cell: HTMLElement): TooltipText | null {
    const fragmentKey = cell.dataset['wjGridGroup'];
    if (fragmentKey !== undefined) {
      const group = this.groupRows()
        .flat()
        .find((item) => item.key === fragmentKey);
      return group ? { header: group.header, description: group.description } : null;
    }
    if (cell.dataset['row'] !== '0') {
      return null;
    }
    const column = this.inputs.resolved()[Number(cell.dataset['col'])];
    return column ? { header: column.header, description: descriptionOf(column.source) } : null;
  }

  private headerView(
    column: WjGridResolvedColumn<T>,
    sort: ColumnSort | undefined,
    severalKeys: boolean,
  ): HeaderView {
    const menu = this.inputs.hasMenu(column.source);
    return {
      menu,
      justify: justifyOf(column.align),
      ariaSort: ariaSortOf(column.source.sortable, sort),
      describedBy: this.describedBy(column, sort, menu),
      sort: sort?.direction ?? 'none',
      sortPosition: severalKeys ? (sort?.position ?? null) : null,
      className: column.source.headerCellClass ?? null,
    };
  }

  /** The shared hints a header has, and the sort position of a secondary key. */
  private describedBy(
    column: WjGridResolvedColumn<T>,
    sort: ColumnSort | undefined,
    menu: boolean,
  ): string | null {
    const gridId = this.inputs.gridId;
    const ids = [
      descriptionOf(column.source) ? descriptionId(gridId, 'column', column.id) : null,
      column.source.sortable ? `${gridId}-sort-hint` : null,
      column.source.resizable ? `${gridId}-resize-hint` : null,
      menu ? `${gridId}-menu-hint` : null,
      (sort?.position ?? 0) > 1 ? `${gridId}-sort-${column.id}` : null,
    ].filter((id) => id !== null);
    return ids.length > 0 ? ids.join(' ') : null;
  }

  /** The rows in one page, for PageUp and PageDown. */
  pageRows(): number {
    const rem = this.inputs.rootFontSize();
    return pageRows(
      this.inputs.viewportHeight(),
      this.headerBlockHeight() * rem,
      this.inputs.rowHeight() * rem,
    );
  }
}
