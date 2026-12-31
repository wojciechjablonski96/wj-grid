import { isControlColumn } from '../core/logic/control-columns';
import { Signal, TemplateRef, computed } from '@angular/core';
import type { DataItem } from '../core/logic/group-rows';
import type { MenuFragment } from '../core/contracts/menu-contributor';
import type { TooltipText } from '../core/contracts/tooltip-port';
import type { ViewMetrics } from '../core/contracts/view-metrics';
import type { GroupRowItem, HeaderPlan } from '../core/logic/column-groups';
import { type ActiveCell, rowOfFocus } from '../core/logic/grid-navigation';
import { domIdPart } from '../core/logic/dom-id';
import { closesWithGroup } from '../core/logic/group-collapse';
import { fragmentKeyOf } from '../core/logic/group-navigation';
import { descriptionOf } from '../core/logic/header-description';
import type { IconName } from '../core/logic/icon-paths';
import { FragmentPin, PinLayout, fragmentPin } from '../core/logic/pin-layout';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import { type RowCounts, placeOf, rowOf, sectionPageTarget } from '../core/logic/row-sections';
import type { WjGridTexts } from '../core/i18n/wj-grid-texts';
import type { WjGridLayout } from '../core/model/wj-grid-layout';
import type { WjGridClass } from '../core/model/wj-grid-class';
import type { WjGridAlign } from '../core/model/wj-grid-column-base';
import type { WjGridColumn } from '../core/angular/wj-grid-column';
import type { WjGridColumnGroup } from '../core/angular/wj-grid-column-group';
import type { WjGridColumnGroupLabelContext } from '../core/angular/wj-grid-column-group-label-context';
import type { WjGridSortDirection, WjGridSortKey } from '../core/model/wj-grid-sort';
import { menuFragment } from '../features/menu/menu-fragment';
import type { RowLayout } from './row-layout';

/**
 * The least height of the header row when a column sorts or resizes, in rem: 48 px of cell at a
 * 16 px root, plus the row's 1 px bottom border, which sits inside its height.
 */
const HEADER_MIN_HEIGHT = 3.0625;

/**
 * The least height of the filter row, in rem, the same in each density (#859, D2): its fields of
 * 2 rem, the padding around them and the row's 1 px bottom border. More with a finger, as measured.
 */
export const FILTER_ROW_HEIGHT = 2.5625;

/** The sign of a header that sorts: one not sorted has a shape of its own (#856, D3). */
const SORT_ICONS: Record<HeaderView['sort'], IconName> = {
  none: 'unsorted',
  asc: 'arrow-up',
  desc: 'arrow-down',
};

/** What the body shows: the rows, or the error, loading or empty state in their place. */
export type BodyState = 'empty' | 'error' | 'rows' | 'loading';

/** What a shown header binds besides its column and size. */
export interface HeaderView {
  /** Its alignment, as `justify-content`. */
  readonly justify: string;
  /** Whether it has a header menu. */
  readonly menu: boolean;
  readonly ariaSort: string | null;
  readonly describedBy: string | null;
  /** Its sort direction, or 'none'. */
  readonly sort: WjGridSortDirection | 'none';
  /** The sign of that direction (#856, D2). */
  readonly sortIcon: IconName;
  /** Its position among several sort keys, for the indicator; null with one key or none. */
  readonly sortPosition: number | null;
  /** The app's `headerCellClass` (#451). */
  readonly className: WjGridClass;
  /** The column has a filter that takes effect: a funnel next to its text (#273, D4). */
  readonly filtered: boolean;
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
  /** What is drawn in place of the header (#888, D9), or null: a label template comes first. */
  readonly shortHeader: string | null;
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

/**
 * A rendered row: the item, its index in the data, its logical row, its offset from the top of
 * the body and how it is placed (#268, D5). Rows of one height sit each at its offset; rows of given heights sit
 * one after another in the body, except the active row out of view, which sits at its offset.
 */
export interface RenderedRow<T> {
  /** A row of the app, or a group (#285). */
  readonly row: DataItem<T>;
  readonly index: number;
  /** Its logical row: `rowOf('data', index)`, below the header and the top rows (#270). */
  readonly logicalRow: number;
  /** In rem. */
  readonly offset: number;
  /** `translateY` of its offset when placed there, null in the flow of the body. */
  readonly transform: string | null;
  /** Its height in rem for rows of given heights, else null: CSS or the content sets it. */
  readonly height: number | null;
  /**
   * Its least height in rem for rows sized by their content, else null: never the measured
   * height, so the row shrinks again when its content takes less room (#268, D6).
   */
  readonly minHeight: number | null;
  /** The active row out of the rows in view, placed at its offset outside the flow. */
  readonly detached: boolean;
  /** `translateY` of its open detail when the row is detached, else null: it follows it (#287). */
  readonly detailTransform: string | null;
}

/** A sorted column's direction and position among the sort keys, from 1. */
interface ColumnSort {
  readonly direction: WjGridSortDirection;
  readonly position: number;
}

/** Where the rows sit, as {@link GridView} reads it. */
type RowPlacement<T> = Pick<
  RowLayout<T>,
  'mode' | 'range' | 'total' | 'offsetOf' | 'heightOf' | 'minHeightOf' | 'pageTarget'
>;

/** What {@link GridView} reads. */
export interface GridViewInputs<T> {
  /** What copies of group rows cover of the data rows, in rem (#285, D14). */
  readonly stuckGroups: Signal<number>;
  /** Whether the filter row is drawn (#273). */
  readonly filterRow: Signal<boolean>;
  /** The declared columns. */
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  /** The declared groups, by id (#451, D8). */
  readonly groups: Signal<ReadonlyMap<string, WjGridColumnGroup>>;
  /** The shown columns, by position. */
  readonly resolved: Signal<readonly WjGridResolvedColumn<T>[]>;
  /** The rows in displayed order, group rows among them (#285). */
  readonly items: Signal<readonly DataItem<T>[]>;
  /** The number of rows of each section below the header (#270). */
  readonly counts: Signal<RowCounts>;
  /** Where the rows sit and which are in view (#268). */
  readonly rowLayout: RowPlacement<T>;
  readonly sortKeys: Signal<readonly WjGridSortKey[]>;
  readonly sortState: Signal<ReadonlyMap<string, ColumnSort>>;
  /** The filters that take effect in words, by column id (#273). */
  readonly filterWords: Signal<ReadonlyMap<string, string>>;
  readonly texts: Signal<Pick<WjGridTexts, 'filtered'>>;
  readonly active: Signal<ActiveCell | null>;
  readonly hasMenu: (column: WjGridColumn<T>) => boolean;
  /** Whether a group fragment has a header menu (#449). */
  readonly hasGroupMenu: (fragment: MenuFragment<T>) => boolean;
  /** A table, or cards, which have no header rows (#328). */
  readonly layout: Signal<WjGridLayout>;
  /** The height of a table row of the density, in rem: the header rows' too, at least. */
  readonly baseRowHeight: Signal<number>;
  /** The base height of a row in this layout, in rem: the density's, or a card's least one. */
  readonly rowBase: Signal<number>;
  /** The height of the box that scrolls, in rem. */
  readonly viewportHeight: Signal<number>;
  /** The measured height of the header rows in rem, 0 until measured: labels wrap (#268, D10). */
  readonly measuredHeaderBlock: Signal<number>;
  /** The measured height of the top rows in rem, 0 until measured: rows wrap (#270, § 6). */
  readonly measuredTopRows: Signal<number>;
  /** The measured height of the bottom rows in rem, 0 until measured. */
  readonly measuredBottomRows: Signal<number>;
  /** What the body shows: pinned rows are drawn with the data rows only. */
  readonly state: Signal<BodyState>;
  /**
   * The height of the grid shown in the page in rem, read when a Page key is pressed; null while
   * the grid scrolls its own rows. Set when the grid grows with its rows (#268, D9).
   */
  readonly shownHeight?: () => number | null;
  /** The grid grows with its rows, so nothing in it sticks (#268, D9; #270, D11). */
  readonly growWithRows: Signal<boolean>;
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
 * The rows of the layout's range, plus the active data row when it is outside them, in data
 * order. `activeIndex` is the active row's index in `items`, negative off the data rows.
 */
function renderedRows<T>(
  items: readonly DataItem<T>[],
  layout: RowPlacement<T>,
  activeIndex: number,
  counts: RowCounts,
): RenderedRow<T>[] {
  const mode = layout.mode();
  const fixed = mode === 'fixed';
  const entry = (index: number, detached: boolean): RenderedRow<T> => {
    const offset = layout.offsetOf(index);
    return {
      row: items[index],
      index,
      logicalRow: rowOf('data', index, counts),
      offset,
      transform: fixed || detached ? `translateY(${offset}rem)` : null,
      height: mode === 'given' ? layout.heightOf(index) : null,
      minHeight: mode === 'content' ? layout.minHeightOf(index) : null,
      detached,
      detailTransform: detached ? `translateY(${offset + layout.heightOf(index)}rem)` : null,
    };
  };
  const range = layout.range();
  const isDataRow = activeIndex >= 0 && activeIndex < items.length;
  const rows: RenderedRow<T>[] = [];
  if (isDataRow && activeIndex < range.first) {
    rows.push(entry(activeIndex, true));
  }
  for (let index = range.first; index < range.end; index++) {
    rows.push(entry(index, false));
  }
  if (isDataRow && activeIndex >= range.end) {
    rows.push(entry(activeIndex, true));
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

/** The id of the hidden element with a column's or a group's description (D7), or a filter. */
function descriptionId(gridId: string, kind: 'column' | 'group' | 'filter', id: string): string {
  return `${gridId}-description-${kind}-${domIdPart(id)}`;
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

/** What a group cell draws in place of its header (D9; #888, D9): its template, else its short text. */
function labelOf(
  declared: WjGridColumnGroup | undefined,
  open: boolean | null,
): Pick<GroupRowCell, 'label' | 'labelContext' | 'shortHeader'> {
  if (!declared?.label) {
    return { label: null, labelContext: null, shortHeader: declared?.shortHeader ?? null };
  }
  return {
    label: declared.label,
    labelContext: { $implicit: declared.header, group: declared, isOpen: open },
    shortHeader: null,
  };
}

/** The non-null parts joined by spaces, or null when there are none. */
function joinOrNull(parts: readonly (string | null)[]): string | null {
  const present = parts.filter((part) => part !== null);
  return present.length > 0 ? present.join(' ') : null;
}

/** The header is drawn, with a short text in place of its own. */
function isShortened<T>(column: WjGridColumn<T>): boolean {
  return column.shortHeader !== undefined && !isControlColumn(column);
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
   * A column or a group shows only when the group it is in is open or closed (#264, PR 2; #888),
   * so a group cell may carry a toggle. Declared columns count, so the height stays when the user
   * hides one.
   */
  readonly anyCollapsible = computed(
    () =>
      this.inputs.columns().some(closesWithGroup) ||
      [...this.inputs.groups().values()].some(
        (group) => group.parent !== undefined && closesWithGroup(group),
      ),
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
      ? Math.max(this.inputs.baseRowHeight(), HEADER_MIN_HEIGHT)
      : this.inputs.baseRowHeight(),
  );

  /** The number of header rows: the group rows, then the leaf header row; none over cards. */
  readonly headerRowCount = computed(() =>
    this.inputs.layout() === 'cards' ? 0 : this.inputs.headerPlan().rowCount,
  );

  /** The header rows and the filter row (#273): what `aria-rowindex` counts before the body. */
  readonly rowsAboveBody = computed(
    () => this.headerRowCount() + (this.inputs.filterRow() ? 1 : 0),
  );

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

  /**
   * The height of the header rows and of the filter row in rem: what stays at the top while the
   * body scrolls. At least the least height of each; more when a label wraps, as measured (#268,
   * D10). None over cards, whatever the header measured before.
   */
  readonly headerBlockHeight = computed(() => {
    const least =
      this.headerRowCount() * this.headerHeight() +
      (this.inputs.filterRow() ? FILTER_ROW_HEIGHT : 0);
    return least === 0 ? 0 : Math.max(least, this.inputs.measuredHeaderBlock());
  });

  /**
   * The height of the top rows in rem, 0 when none are drawn: one row of the density each, more
   * as measured (#270, § 6).
   */
  readonly topRowsHeight = computed(() =>
    this.pinnedHeight(this.inputs.counts().top, this.inputs.measuredTopRows()),
  );

  /** The height of the bottom rows in rem, 0 when none are drawn. */
  readonly bottomRowsHeight = computed(() =>
    this.pinnedHeight(this.inputs.counts().bottom, this.inputs.measuredBottomRows()),
  );

  /** The height of the top block in rem, whether it sticks or not: the header and the top rows. */
  private readonly fullTopBlock = computed(() => this.headerBlockHeight() + this.topRowsHeight());

  /**
   * The top block scrolls away with the data instead of sticking: it leaves less than one row of
   * the density in the box that scrolls (#605, D1). As `bottomUnstuck`, which gives way first.
   */
  readonly topUnstuck = computed(() => {
    const viewport = this.inputs.viewportHeight();
    const block = this.fullTopBlock();
    const needed = block + this.inputs.rowBase();
    return !this.inputs.growWithRows() && viewport > 0 && block > 0 && needed > viewport;
  });

  /** What stays at the top while the data rows scroll, in rem: the top block, if it sticks. */
  readonly topBlockHeight = computed(() => (this.topUnstuck() ? 0 : this.fullTopBlock()));

  /** How much further down the data start, in rem, for a top block that does not cover them. */
  readonly bodyStart = computed(() => (this.topUnstuck() ? this.fullTopBlock() : 0));

  /**
   * The bottom rows follow the data instead of sticking: the header block, the top rows, the
   * bottom rows and one row of the density do not fit the box that scrolls (#270, D11). False
   * before the box is measured, and when the grid grows with its rows. A block's height does not
   * depend on whether it sticks, so this cannot flip back and forth.
   */
  readonly bottomUnstuck = computed(() => {
    const viewport = this.inputs.viewportHeight();
    const bottom = this.bottomRowsHeight();
    const needed = this.fullTopBlock() + bottom + this.inputs.rowBase();
    return !this.inputs.growWithRows() && viewport > 0 && bottom > 0 && needed > viewport;
  });

  /** What stays at the bottom while the data rows scroll, in rem: the bottom rows, if they stick. */
  readonly bottomBlockHeight = computed(() => (this.bottomUnstuck() ? 0 : this.bottomRowsHeight()));

  /**
   * The rows to render, in data order: the rows in view, plus the active row when it is outside
   * them, so the element that holds focus is never destroyed by scrolling.
   */
  readonly rendered = computed(() => {
    // Only an active data row needs keeping: the header, a group cell and the pinned rows are
    // rendered outside the data rows.
    const place = rowOfFocus(this.inputs.active())?.place;
    const activeIndex = place?.section === 'data' ? place.index : -1;
    return renderedRows(
      this.inputs.items(),
      this.inputs.rowLayout,
      activeIndex,
      this.inputs.counts(),
    );
  });

  /**
   * The height of the data rows in view, in rem: the box that scrolls, less the blocks that stay
   * above and below them (#270, § 6).
   */
  readonly bodyInView = computed(
    () => this.inputs.viewportHeight() - this.topBlockHeight() - this.bottomBlockHeight(),
  );

  /**
   * The space above the first row in view, in rem, for rows of given heights, which sit one
   * after another below it (D5); null for rows of one height, each placed at its offset.
   */
  readonly bodyPadding = computed(() => {
    const layout = this.inputs.rowLayout;
    return layout.mode() === 'fixed' ? null : layout.offsetOf(layout.range().first);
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
   * The descriptions of the shown columns and drawn groups (#451, D7), and the filters of the
   * shown columns (#273, D4): one hidden element each, shared by every fragment of a group.
   */
  readonly descriptions = computed(() => {
    const gridId = this.inputs.gridId;
    const result: HeaderDescription[] = [];
    for (const column of this.inputs.resolved()) {
      const text = descriptionOf(column.source);
      if (text) {
        result.push({ id: descriptionId(gridId, 'column', column.id), text });
      }
      const filter = this.filterTextOf(column.id);
      if (filter) {
        result.push({ id: descriptionId(gridId, 'filter', column.id), text: filter });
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
      return group
        ? {
            header: group.header,
            description: group.description,
            isShortened: group.shortHeader !== null,
          }
        : null;
    }
    if (cell.dataset['row'] !== '0') {
      return null;
    }
    const column = this.inputs.resolved()[Number(cell.dataset['col'])];
    return column
      ? {
          header: column.header,
          description: descriptionOf(column.source),
          filter: this.filterTextOf(column.id),
          isShortened: isShortened(column.source),
        }
      : null;
  }

  /** What a filtered header says besides its name: "Filtered: …"; null without a filter. */
  private filterTextOf(columnId: string): string | null {
    const words = this.inputs.filterWords().get(columnId);
    return words === undefined ? null : this.inputs.texts().filtered(words);
  }

  /** The height of `count` pinned rows: at least one row of the density each, as measured. */
  private pinnedHeight(count: number, measured: number): number {
    if (this.inputs.state() !== 'rows' || count === 0) {
      return 0;
    }
    return Math.max(count * this.inputs.rowBase(), measured);
  }

  private headerView(
    column: WjGridResolvedColumn<T>,
    sort: ColumnSort | undefined,
    severalKeys: boolean,
  ): HeaderView {
    const menu = this.inputs.hasMenu(column.source);
    const direction = sort?.direction ?? 'none';
    return {
      menu,
      justify: justifyOf(column.align),
      ariaSort: ariaSortOf(column.source.sortable, sort),
      describedBy: this.describedBy(column, sort, menu),
      sort: direction,
      sortIcon: SORT_ICONS[direction],
      sortPosition: severalKeys ? (sort?.position ?? null) : null,
      className: column.source.headerCellClass ?? null,
      filtered: this.inputs.filterWords().has(column.id),
    };
  }

  /** The header's description and filter, the shared hints it has, and the sort position of a secondary key. */
  private describedBy(
    column: WjGridResolvedColumn<T>,
    sort: ColumnSort | undefined,
    menu: boolean,
  ): string | null {
    const gridId = this.inputs.gridId;
    const ids = [
      descriptionOf(column.source) ? descriptionId(gridId, 'column', column.id) : null,
      this.inputs.filterWords().has(column.id) ? descriptionId(gridId, 'filter', column.id) : null,
      column.source.sortable ? `${gridId}-sort-hint` : null,
      column.source.resizable ? `${gridId}-resize-hint` : null,
      menu ? `${gridId}-menu-hint` : null,
      (sort?.position ?? 0) > 1 ? `${gridId}-sort-${domIdPart(column.id)}` : null,
    ].filter((id) => id !== null);
    return ids.length > 0 ? ids.join(' ') : null;
  }

  /**
   * The logical row PageUp or PageDown lands on from `row` (#268, D11; #270, D6): a page is the
   * data rows in view, less one row of the density, so the row moved from stays in view, and at
   * least one row. When the page scrolls, it is the part of the grid shown in the page instead,
   * header included, as the header scrolls away with the rows (D9).
   */
  pageTarget(row: number, direction: 1 | -1): number {
    const base = this.inputs.rowBase();
    const view = this.inputs.shownHeight?.() ?? this.bodyInView() - this.inputs.stuckGroups();
    const page = Math.max(view - base, base);
    const layout = this.inputs.rowLayout;
    return sectionPageTarget(row, direction, this.inputs.counts(), (position, towards) =>
      layout.pageTarget(position, towards, page),
    );
  }

  /**
   * Whether logical row `row` stays in view while the data rows scroll (#270, D9): the header
   * rows and the top rows, and the bottom rows, unless they scroll with the data (D11, #605).
   * Nothing sticks when the grid grows with its rows.
   */
  inStuckRow(row: number): boolean {
    if (this.inputs.growWithRows()) {
      return false;
    }
    switch (placeOf(row, this.inputs.counts()).section) {
      case 'header':
      case 'top':
        return !this.topUnstuck();
      case 'bottom':
        return !this.bottomUnstuck();
      case 'data':
        return false;
    }
  }
}
