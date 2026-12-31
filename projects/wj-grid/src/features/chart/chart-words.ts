import type { WjGridChartTexts } from '../../core/i18n/chart-texts';
import { type ChartData, drawnSeries } from '../../core/logic/chart-data';
import { inWords } from '../../core/logic/chart-names';
import { whyNoPie } from '../../core/logic/chart-pie';
import type { ChartPlan } from '../../core/logic/chart-plan';

/* What a chart says in words (#891, D11, D16 and D17). */

const MOST_TABLE_PLACES = 1000;
/** Swapped, each row of the grid is a series: a table of all would stop the page. */
const MOST_TABLE_SERIES = 100;

/** How much of the data is on the page. */
export interface ShownParts {
  readonly places: number;
  readonly series: number;
}

export interface ChartTable {
  readonly headers: readonly string[];
  readonly rows: readonly ChartTableRow[];
}

export interface ChartTableRow {
  readonly place: number;
  readonly name: string;
  readonly texts: readonly string[];
}

/** Whether there is a number to draw. */
export function hasNumbers(data: ChartData | null): data is ChartData {
  return !!data && data.placeCount > 0 && data.series.length > 0;
}

/** Why the data has no pie; `null` when it has one. */
export function noPieInWords(data: ChartData, { noPie }: WjGridChartTexts): string | null {
  const reason = whyNoPie(data);
  if (reason === 'series') {
    return noPie.series(data.series.length);
  }
  return reason && noPie[reason];
}

/** The first `places` that are drawn in words, for those who do not see them. */
export function labelOf(
  data: ChartData,
  places: number,
  kind: string,
  texts: WjGridChartTexts,
): string {
  const label = texts.drawingInWords({
    kind,
    series: drawnSeries(data).map(({ name }) => inWords(name)),
    count: places,
    first: inWords(data.placeName(0)),
    last: inWords(data.placeName(places - 1)),
  });
  return data.shared.length > 0 ? `${inWords(data.shared)}. ${label}` : label;
}

/** What is not on the page, and why; `null` when there is no room for a drawing. */
export function sentencesOf(
  data: ChartData,
  shown: ShownParts | null,
  taken: Pick<ChartPlan, 'rowKeys' | 'columnIds' | 'hasLeftOut'>,
  texts: WjGridChartTexts,
): string[] {
  const { placeCount, series, goneRows, goneColumns } = data;
  const sentences = [
    !!shown && shown.series < series.length && texts.seriesShown(shown.series, series.length),
    !!shown && shown.places < placeCount && texts.placesShown(shown.places, placeCount),
    taken.hasLeftOut && texts.totalsLeftOut,
    goneRows > 0 && texts.goneRows(goneRows, taken.rowKeys.length),
    goneColumns > 0 && texts.goneColumns(goneColumns, taken.columnIds.length),
  ];
  return sentences.filter((sentence) => sentence !== false);
}

export function shownInTable({ placeCount, series }: ChartData): ShownParts {
  return {
    places: Math.min(placeCount, MOST_TABLE_PLACES),
    series: Math.min(series.length, MOST_TABLE_SERIES),
  };
}

export function tableOf(data: ChartData): ChartTable {
  const shown = shownInTable(data);
  const series = data.series.slice(0, shown.series);
  return {
    headers: series.map(({ name }) => inWords(name)),
    rows: Array.from({ length: shown.places }, (_, place) => ({
      place,
      name: inWords(data.placeName(place)),
      texts: series.map((one) => one.textAt(place)),
    })),
  };
}
