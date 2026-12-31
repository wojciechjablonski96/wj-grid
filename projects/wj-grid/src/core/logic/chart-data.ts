import type { ChartCell, ChartColumn, ChartRow, ChartSource } from './chart-cells';
import { type ChartName, distinctNames, withoutParts } from './chart-names';
import type { ChartPlan } from './chart-plan';
import { isUsableNumber } from './marked-totals';

/** How many series a chart draws; there are as many colours. */
export const MAX_SERIES = 6;

/** The numbers and the names of a chart, as the grid has them now (#891). */
export interface ChartData {
  readonly placeCount: number;
  /** Asked for one by one: of many places only the names of the drawn ones are read. */
  placeName(place: number): ChartName;
  /** Which of the places that were taken it is: it stays the same when others are gone. */
  placeIndex(place: number): number;
  /** Every series that was taken, and that the grid still has. */
  readonly series: readonly ChartSeries[];
  /** The first parts that all the names had, and that are not in them. */
  readonly shared: ChartName;
  /** How many of the rows that were taken the grid no longer has. */
  readonly goneRows: number;
  readonly goneColumns: number;
}

export interface ChartSeries {
  /** Its place among those that were taken. */
  readonly index: number;
  readonly name: ChartName;
  /** One for each place; `null` for a blank. */
  readonly numbers: readonly (number | null)[];
  /** A number is missing because of a formula that is wrong. */
  readonly hasWrong: boolean;
  /** The text of the cell at a place. */
  textAt(place: number): string;
}

/** What a plan gives now. Reads each value once. */
export function readChart(plan: ChartPlan, source: ChartSource): ChartData {
  const rows = takenRows(plan, source);
  const columns = takenColumns(plan, source);
  // The user may have removed the column with the names since.
  const nameColumnId = source.columns.find(({ id }) => id === plan.nameColumnId)?.id ?? null;
  const rowName = (at: number) => nameOfRow(rows[at], { ...plan, nameColumnId });
  const columnName = (at: number) => withoutParts(columns[at].of.names, plan.sharedColumnParts);
  const rowsArePlaces = plan.places === 'rows';
  return {
    placeCount: rowsArePlaces ? rows.length : columns.length,
    placeName: rowsArePlaces ? rowName : columnName,
    placeIndex: (place) => (rowsArePlaces ? rows : columns)[place].index,
    series: rowsArePlaces
      ? seriesOfColumns(rows, columns, columnName)
      : seriesOfRows(rows, columns, rowName),
    shared: sharedNow(plan, rows, columns),
    goneRows: plan.rowKeys.length - rows.length,
    goneColumns: plan.columnIds.length - columns.length,
  };
}

/** A series on the page, with its colour. */
export interface DrawnSeries extends ChartSeries {
  readonly color: number;
}

/**
 * The first six that were taken, or, once all of them are gone, the next six that has one left. One
 * that is gone leaves its colour free, so that no other changes its own.
 */
export function drawnSeries({ series }: ChartData): readonly DrawnSeries[] {
  const first = series.at(0)?.index ?? 0;
  const from = first - (first % MAX_SERIES);
  return series
    .filter(({ index }) => index < from + MAX_SERIES)
    .map((one) => ({ ...one, color: one.index - from }));
}

/** A row or a column that the grid still has, with its place among those that were taken. */
interface Taken<T> {
  readonly index: number;
  readonly of: T;
}

type TakenRows = readonly Taken<ChartRow>[];
type TakenColumns = readonly Taken<ChartColumn>[];

function takenRows({ rowKeys }: ChartPlan, source: ChartSource): TakenRows {
  const indexes = new Map(rowKeys.map((key, index) => [key, index]));
  return source.rowsOf(rowKeys).map((row) => ({ index: indexes.get(row.key) ?? 0, of: row }));
}

function takenColumns({ columnIds }: ChartPlan, { columns }: ChartSource): TakenColumns {
  const byId = new Map(columns.map((column) => [column.id, column]));
  return columnIds.flatMap((id, index) => {
    const column = byId.get(id);
    return column ? [{ index, of: column }] : [];
  });
}

/** Of a group its path, of a row of the app its name in the grid, or its number without one. */
function nameOfRow({ index, of: row }: Taken<ChartRow>, plan: ChartPlan): ChartName {
  if (row.names) {
    return withoutParts(row.names, plan.sharedGroupParts);
  }
  const text = plan.nameColumnId === null ? '' : row.text(plan.nameColumnId).trim();
  return [text || `${index + 1}`];
}

function seriesOfColumns(
  rows: TakenRows,
  columns: TakenColumns,
  nameAt: (at: number) => ChartName,
): readonly ChartSeries[] {
  const names = distinctNames(columns.map((_, at) => nameAt(at)));
  return columns.map(({ index, of: { id } }, at) => ({
    index,
    name: names[at],
    ...numbersOf(rows.map(({ of: row }) => row.cell(id))),
    textAt: (place) => rows[place].of.text(id),
  }));
}

function seriesOfRows(
  rows: TakenRows,
  columns: TakenColumns,
  nameAt: (at: number) => ChartName,
): readonly ChartSeries[] {
  const names = distinctNames(rows.map((_, at) => nameAt(at)));
  return rows.map(({ index, of: row }, at) => ({
    index,
    name: names[at],
    ...numbersOf(columns.map(({ of: { id } }) => row.cell(id))),
    textAt: (place) => row.text(columns[place].of.id),
  }));
}

function numbersOf(cells: readonly ChartCell[]): Pick<ChartSeries, 'numbers' | 'hasWrong'> {
  return {
    numbers: cells.map(({ value }) => drawableNumber(value)),
    hasWrong: cells.some(({ isWrong }) => isWrong),
  };
}

/** Past it a scale has no round end that is still a number; a `bigint` may be larger. */
const LARGEST = 1e300;
/** Nearer to zero than this, a scale has no steps. */
const SMALLEST = 1e-300;

function drawableNumber(value: unknown): number | null {
  if (!isUsableNumber(value)) {
    return null;
  }
  const number = Number(value);
  const size = Math.abs(number);
  if (size > LARGEST) {
    return null;
  }
  return size < SMALLEST ? 0 : number;
}

/** What {@link withoutParts} took off, as it is called now. */
function sharedNow(plan: ChartPlan, rows: TakenRows, columns: TakenColumns): ChartName {
  const groupNames = rows.find(({ of: { names } }) => names)?.of.names ?? [];
  const columnNames = columns.at(0)?.of.names ?? [];
  return [
    ...firstParts(groupNames, plan.sharedGroupParts),
    ...firstParts(columnNames, plan.sharedColumnParts),
  ];
}

function firstParts(name: ChartName, count: number): ChartName {
  return name.slice(0, Math.max(0, Math.min(count, name.length - 1)));
}
