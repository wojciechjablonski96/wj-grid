import { type ChartData, drawnSeries } from './chart-data';
import { markerPath } from './chart-markers';
import { type ChartName, inWords } from './chart-names';
import { percentLabels, piePartsOf } from './chart-pie';
import type { ChartColor } from './chart-shapes';

/* The legend of a chart, for the page and for a picture alike (#891, D13). */

/** The box of a mark of the legend, in the lengths of its path. */
export const LEGEND_MARK_SIZE = 12;

const SQUARE = 'M2 0H10Q12 0 12 2V10Q12 12 10 12H2Q0 12 0 10V2Q0 0 2 0Z';
const MARKER_RADIUS = 4.5;

export interface ChartLegendItem {
  readonly color: ChartColor;
  /** A path in a box of {@link LEGEND_MARK_SIZE}. */
  readonly mark: string;
  readonly words: string;
  /** Empty while no place is pointed at. */
  readonly value: string;
}

/** What all of the legend is of, in two parts to write one after the other. */
export interface ChartHeading {
  /** The names that are shared, with what parts them from `own`. */
  readonly shared: string;
  /** The place that is pointed at, or the series of a pie. */
  readonly own: string;
}

export interface ChartLegend {
  readonly heading: ChartHeading;
  readonly items: readonly ChartLegendItem[];
}

export interface SeriesLook {
  /** The place that is pointed at. */
  readonly place: number | null;
  /** Lines have a marker of its own shape for each series. */
  readonly hasMarkers: boolean;
}

export function legendOfSeries(data: ChartData, { place, hasMarkers }: SeriesLook): ChartLegend {
  const name = place === null ? [] : data.placeName(place);
  return {
    heading: headingOf(data, name),
    items: drawnSeries(data).map((series) => ({
      color: series.color,
      mark: hasMarkers ? markerOf(series.color) : SQUARE,
      words: inWords(series.name),
      value: place === null ? '' : series.textAt(place),
    })),
  };
}

/** The parts of the one series, each with the text of its cell and its percentage. */
export function legendOfPie(
  data: ChartData,
  { other, locale }: { readonly other: string; readonly locale: string },
): ChartLegend {
  const [series] = data.series;
  const parts = piePartsOf(data);
  const percents = percentLabels(parts, locale);
  // The others together have no cell with their sum.
  const sum = new Intl.NumberFormat(locale);
  return {
    heading: headingOf(data, series.name),
    items: parts.map(({ name, place, value, color }, index) => {
      const text = place === null ? sum.format(value) : series.textAt(place);
      return {
        color,
        mark: SQUARE,
        words: place === null ? other : inWords(name),
        value: `${text} (${percents[index]})`,
      };
    }),
  };
}

function headingOf({ shared }: ChartData, own: ChartName): ChartHeading {
  const hasBoth = shared.length > 0 && own.length > 0;
  return { shared: inWords(shared) + (hasBoth ? ', ' : ''), own: inWords(own) };
}

function markerOf(shape: number): string {
  return markerPath(shape, LEGEND_MARK_SIZE / 2, LEGEND_MARK_SIZE / 2, MARKER_RADIUS);
}
