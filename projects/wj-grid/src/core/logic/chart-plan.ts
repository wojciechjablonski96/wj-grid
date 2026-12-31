import { isBlank } from './blank';
import type { ChartCell, ChartCells, ChartColumn, ChartRow, ChartSource } from './chart-cells';
import { sharedParts } from './chart-names';
import { isUsableNumber } from './marked-totals';

/**
 * What a chart is made of. Decided once, when it takes its cells: an edit to "n/a" must not throw
 * out a column, nor a deleted row turn the chart round (#891, D5).
 */
export interface ChartPlan {
  /** The rows and the groups, in the order they are drawn in. */
  readonly rowKeys: readonly unknown[];
  /** The columns with numbers, in the order they are drawn in. */
  readonly columnIds: readonly string[];
  /** What is on the axis of the names; the other ones are the series. */
  readonly places: 'rows' | 'columns';
  /** The column with the names of the rows of the app; `null` when they are numbered. */
  readonly nameColumnId: string | null;
  /** How many parts at the front of the names of the groups are the same. */
  readonly sharedGroupParts: number;
  /** The same of the names of the columns. */
  readonly sharedColumnParts: number;
  /** Totals were left out, as what they add up is drawn. */
  readonly hasLeftOut: boolean;
}

/** The plan for cells that were just marked. */
export function planChart(cells: ChartCells, source: ChartSource): ChartPlan {
  // A group and its footer have the same key, and are drawn once.
  const markedRows = source.rowsOf([...new Set(cells.rowKeys)]);
  const rows = withoutOuterGroups(markedRows);
  const markedColumns = columnsOf(cells, source);
  const columns = withoutTotals(markedColumns);
  const contents = columns.map((column) => ({ column, content: contentOf(column, rows) }));

  const groups = rows.flatMap(({ names }) => (names ? [names] : []));
  const hasAppRows = groups.length < rows.length;
  const firstOfTexts = contents.find(({ content }) => content === 'texts')?.column;
  // Groups have names of their own, so their totals in that column can be drawn.
  const nameColumn = hasAppRows ? (rowHeaderOf(source) ?? firstOfTexts) : undefined;
  const series = contents
    .filter(({ column, content }) => content === 'numbers' && column.id !== nameColumn?.id)
    .map(({ column }) => column);

  return {
    rowKeys: rows.map(({ key }) => key),
    columnIds: series.map(({ id }) => id),
    places: rows.length >= series.length ? 'rows' : 'columns',
    nameColumnId: nameColumn?.id ?? null,
    // A row of the app may be in another group than the one that these share.
    sharedGroupParts: hasAppRows ? 0 : sharedParts(groups),
    sharedColumnParts: sharedParts(series.map(({ names }) => names)),
    hasLeftOut: rows.length < markedRows.length || columns.length < markedColumns.length,
  };
}

/** The same chart the other way round. */
export function swapChart(plan: ChartPlan): ChartPlan {
  return { ...plan, places: plan.places === 'rows' ? 'columns' : 'rows' };
}

/** Without the groups that have one of the others in them: it would count twice. */
function withoutOuterGroups(rows: readonly ChartRow[]): readonly ChartRow[] {
  const around = new Set(rows.flatMap(({ groupKeys }) => groupKeys));
  return rows.filter(({ key, names }) => names === null || !around.has(key));
}

/** The marked columns, in the order they were marked in. */
function columnsOf({ columnIds }: ChartCells, { columns }: ChartSource): readonly ChartColumn[] {
  const byId = new Map(columns.map((column) => [column.id, column]));
  return columnIds.flatMap((id) => byId.get(id) ?? []);
}

/** Without the totals that have one of the others in them. */
function withoutTotals(columns: readonly ChartColumn[]): readonly ChartColumn[] {
  return columns.filter(({ parts }) => !columns.some(({ id }) => parts.has(id)));
}

function rowHeaderOf({ columns }: ChartSource): ChartColumn | undefined {
  return columns.find(({ isRowHeader, isShown }) => isRowHeader && isShown);
}

/** `texts` are all values that are no numbers. */
type ColumnContent = 'numbers' | 'texts' | 'mixed' | 'blank';

function contentOf({ id }: ChartColumn, rows: readonly ChartRow[]): ColumnContent {
  let content: ColumnContent = 'blank';
  for (const row of rows) {
    const cell = row.cell(id);
    if (isBlankInChart(cell)) {
      continue;
    }
    const found = isUsableNumber(cell.value) ? 'numbers' : 'texts';
    if (content !== 'blank' && content !== found) {
      return 'mixed';
    }
    content = found;
  }
  return content;
}

/** Nothing to draw, though of a column with numbers: `NaN` and the infinite ones too. */
function isBlankInChart({ value, isWrong }: ChartCell): boolean {
  return isWrong || isBlank(value) || (typeof value === 'number' && !isUsableNumber(value));
}
