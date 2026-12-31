import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { WjGridColumnGroup } from '../../core/angular/wj-grid-column-group';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import type { GroupRow } from '../../core/logic/group-rows';
import { pivotColumnId, pivotGroupId } from '../../core/logic/pivot-ids';
import { DEFAULT_MIN_WIDTH } from '../../core/logic/resolve-column';
import type { PivotValue } from './pivot-plan';

/** The values of the column fields that the rows of a made column share, as a group of rows. */
export type PivotPath = GroupRow<unknown>;

/** What a made column shows. */
export interface PivotCellSource {
  /** `null` for all the rows of a group. */
  readonly path: PivotPath | null;
  readonly column: WjGridResolvedColumn<unknown>;
  /** What is counted: the columns of one value are parts of its totals. */
  readonly value: PivotValue;
}

/** The made columns, without the one of the labels, and their groups (#888, D5 to D9). */
export interface PivotLayout {
  readonly columns: readonly WjGridColumn<unknown>[];
  readonly columnGroups: readonly WjGridColumnGroup[];
  /** By the id of the column. */
  readonly cells: ReadonlyMap<string, PivotCellSource>;
}

/** What is shown of a pivot: of the models, or of the answer of a server (#889, D11). */
export interface PivotContent {
  /** The columns whose values are headers, the outermost first. */
  readonly columnIds: readonly string[];
  readonly values: readonly PivotValue[];
}

/** The words of the headers. */
export interface PivotNames {
  labelOf(path: PivotPath): string;
  readonly total: string;
}

/** One header: a column, or with more values a group of theirs. */
interface Place {
  readonly path: PivotPath | null;
  /** The headers around it and its own: together the whole name (D9). */
  readonly names: readonly string[];
  readonly isTotal: boolean;
}

/**
 * The columns of the paths, in the order of `roots`, each path that has others in it a group with
 * them and its total, then the totals of the rows.
 */
export function pivotLayout(
  { columnIds, values }: PivotContent,
  roots: readonly PivotPath[],
  names: PivotNames,
): PivotLayout {
  const columns: WjGridColumn<unknown>[] = [];
  const columnGroups: WjGridColumnGroup[] = [];
  const cells = new Map<string, PivotCellSource>();

  const addColumn = (value: PivotValue, path: PivotPath | null, header: ColumnHeader): void => {
    const id = idOf(path, value);
    columns.push({ ...columnOf(value), id, ...header });
    const { column } = value;
    cells.set(id, { path, column: { ...column, id }, value });
  };

  const addPlace = (place: Place): void => {
    const { path, names: around, isTotal } = place;
    const parent = isTotal ? path : (path?.parent ?? null);
    // A total stays when its group closes.
    const inGroup = parent && {
      parent: groupId(parent),
      ...(isTotal ? {} : { showWhen: 'open' as const }),
    };
    const drawn = around.at(-1);
    if (values.length === 1) {
      const header = nameOf([...around, values[0].name]);
      const { parent: columnGroup, ...when } = inGroup ?? {};
      addColumn(values[0], path, { header, shortHeader: drawn, columnGroup, ...when });
      return;
    }
    const id = `${groupId(path)}${isTotal ? '/total' : ''}`;
    columnGroups.push({ id, header: nameOf(around), shortHeader: drawn, ...inGroup });
    values.forEach((value) =>
      addColumn(value, path, {
        header: nameOf([...around, value.name]),
        shortHeader: value.name,
        columnGroup: id,
      }),
    );
  };

  const addPath = (path: PivotPath, around: readonly string[]): void => {
    const label = names.labelOf(path);
    const own = [...around, label];
    if (path.groups.length === 0) {
      addPlace({ path, names: own, isTotal: false });
      return;
    }
    columnGroups.push({
      id: groupId(path),
      header: nameOf(own),
      shortHeader: label,
      openByDefault: true,
      ...(path.parent && { parent: groupId(path.parent), showWhen: 'open' as const }),
    });
    path.groups.forEach((inner) => addPath(inner, own));
    addPlace({ path, names: [...own, names.total], isTotal: true });
  };

  roots.forEach((path) => addPath(path, []));
  if (columnIds.length > 0) {
    addPlace({ path: null, names: [names.total], isTotal: true });
  } else {
    // Nothing else is beside them: "Total" over each would say nothing.
    values.forEach((value) => addColumn(value, null, { header: value.name }));
  }
  return { columns, columnGroups, cells };
}

/** How many paths there are, of every length. */
export function countPaths(roots: readonly PivotPath[]): number {
  return roots.reduce((sum, { groups }) => sum + 1 + countPaths(groups), 0);
}

type ColumnHeader = Pick<
  WjGridColumn<unknown>,
  'header' | 'shortHeader' | 'columnGroup' | 'showWhen'
>;

/** What a made column has of its source. */
function columnOf({
  column,
}: PivotValue): Pick<
  WjGridColumn<unknown>,
  'type' | 'align' | 'minWidth' | 'sortable' | 'resizable'
> {
  const { type, width = 0, minWidth = 0, sortable, resizable } = column.source;
  return {
    type,
    align: column.align,
    // No fixed width: a total can need more room than a value, and few columns fill the grid.
    minWidth: Math.max(DEFAULT_MIN_WIDTH, width, minWidth),
    sortable,
    resizable,
  };
}

function nameOf(names: readonly string[]): string {
  return names.join(', ');
}

function pathOf(path: PivotPath | null): string {
  return path?.key.path ?? '[]';
}

function groupId(path: PivotPath | null): string {
  return pivotGroupId(pathOf(path));
}

function idOf(path: PivotPath | null, { columnId, aggregate }: PivotValue): string {
  return pivotColumnId(pathOf(path), columnId, aggregate);
}
