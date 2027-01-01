import { EN_NUMBER, IT_NUMBER } from './locale-formats';
import type { WjGridChartType } from '../model/wj-grid-chart-type';

/** The words of a chart of the marked cells (#891). */
export interface WjGridChartTexts {
  /** The item in the menu of the cells that shows them in the chart. */
  readonly chartOfCells: string;
  /** The title, unless the chart has a `label`. */
  readonly title: string;
  /** The label of the list of the kinds. */
  readonly kind: string;
  /** The kinds, in that list. */
  readonly kinds: Readonly<Record<WjGridChartType, string>>;
  /** The button that draws the columns of the grid along the axis in place of its rows, or back. */
  readonly swap: string;
  /** The button that shows the values in place of the drawing. */
  readonly table: string;
  /** The button that saves the drawing, with its title and its legend. */
  readonly save: string;
  /** The browser made no file of it. */
  readonly pictureFailed: string;
  /** The name of the button that closes the chart. */
  readonly close: string;
  /** In place of the chart, when no marked cell has a number. */
  readonly empty: string;
  /** In place of a pie that cannot be drawn. */
  readonly noPie: {
    readonly series: (count: number) => string;
    /** A formula has no value. */
    readonly wrong: string;
    readonly negative: string;
    /** No number is over zero. */
    readonly nothing: string;
  };
  /** The parts of a pie that are put together, when they are more than the colours. */
  readonly other: string;
  /** There are more series than colours: "6 of 9 series are shown." */
  readonly seriesShown: (shown: number, count: number) => string;
  /** There is no room for all: "The first 40 of 300 are shown." */
  readonly placesShown: (shown: number, count: number) => string;
  /** The totals of cells that are marked too are not drawn. */
  readonly totalsLeftOut: string;
  /** Rows were deleted or filtered out since. */
  readonly goneRows: (gone: number, count: number) => string;
  /** Columns were removed since. */
  readonly goneColumns: (gone: number, count: number) => string;
  /** The drawing in words, for assistive technology. */
  readonly drawingInWords: (drawing: {
    readonly kind: string;
    readonly series: readonly string[];
    readonly count: number;
    readonly first: string;
    readonly last: string;
  }) => string;
  /** The name of the box of a drawing that scrolls. */
  readonly drawing: string;
  /** The name of the table. */
  readonly values: string;
  /** The header of its first column. */
  readonly name: string;
}

/** The words of a chart in English. */
export const WJ_GRID_CHART_EN: WjGridChartTexts = {
  chartOfCells: 'Chart of these cells',
  title: 'Chart of the marked cells',
  kind: 'Kind',
  kinds: { columns: 'Columns', bars: 'Bars', lines: 'Lines', pie: 'Pie' },
  swap: 'Swap rows and columns',
  table: 'Table',
  save: 'Save as picture',
  pictureFailed: 'The picture could not be made.',
  close: 'Close',
  empty: 'Mark cells with numbers to see them here.',
  noPie: {
    series: (count) => `A pie shows one series, and there are ${EN_NUMBER.format(count)}.`,
    wrong: 'A pie needs every value, and a formula is wrong.',
    negative: 'A pie cannot show negative numbers.',
    nothing: 'A pie needs a number over zero.',
  },
  other: 'Other',
  seriesShown: (shown, count) =>
    `${EN_NUMBER.format(shown)} of ${EN_NUMBER.format(count)} series are shown.`,
  placesShown: (shown, count) =>
    shown === 1
      ? `Only the first of ${EN_NUMBER.format(count)} is shown.`
      : `The first ${EN_NUMBER.format(shown)} of ${EN_NUMBER.format(count)} are shown.`,
  totalsLeftOut: 'Totals are left out, as their parts are here.',
  goneRows: (gone, count) =>
    `${EN_NUMBER.format(gone)} of ${EN_NUMBER.format(count)} rows ${gone === 1 ? 'is' : 'are'} not in the grid now.`,
  goneColumns: (gone, count) =>
    `${EN_NUMBER.format(gone)} of ${EN_NUMBER.format(count)} columns ${gone === 1 ? 'is' : 'are'} not in the grid now.`,
  drawingInWords: ({ kind, series, count, first, last }) => {
    const places =
      count === 1
        ? `1 place, ${first}`
        : `${EN_NUMBER.format(count)} places, from ${first} to ${last}`;
    return `${kind}: ${series.join(', ')}. ${places}. The table has the values.`;
  },
  drawing: 'Drawing',
  values: 'Values of the chart',
  name: 'Name',
};

/** The words of a chart in Italian. */
export const WJ_GRID_CHART_IT: WjGridChartTexts = {
  chartOfCells: 'Grafico di queste celle',
  title: 'Grafico delle celle evidenziate',
  kind: 'Tipo',
  kinds: { columns: 'Colonne', bars: 'Barre', lines: 'Linee', pie: 'Torta' },
  swap: 'Scambia righe e colonne',
  table: 'Tabella',
  save: 'Salva come immagine',
  pictureFailed: "Non è stato possibile creare l'immagine.",
  close: 'Chiudi',
  empty: 'Evidenzia celle con numeri per vederle qui.',
  noPie: {
    series: (count) => `Una torta mostra una sola serie, e qui sono ${IT_NUMBER.format(count)}.`,
    wrong: 'A una torta servono tutti i valori, e una formula è errata.',
    negative: 'Una torta non può mostrare numeri negativi.',
    nothing: 'A una torta serve un numero maggiore di zero.',
  },
  other: 'Altro',
  seriesShown: (shown, count) =>
    `Sono mostrate ${IT_NUMBER.format(shown)} serie su ${IT_NUMBER.format(count)}.`,
  placesShown: (shown, count) =>
    shown === 1
      ? `È mostrato solo il primo di ${IT_NUMBER.format(count)}.`
      : `Sono mostrati i primi ${IT_NUMBER.format(shown)} di ${IT_NUMBER.format(count)}.`,
  totalsLeftOut: 'I totali sono esclusi, perché ci sono le loro parti.',
  goneRows: (gone, count) =>
    gone === 1
      ? `1 riga su ${IT_NUMBER.format(count)} ora non è nella griglia.`
      : `${IT_NUMBER.format(gone)} righe su ${IT_NUMBER.format(count)} ora non sono nella griglia.`,
  goneColumns: (gone, count) =>
    gone === 1
      ? `1 colonna su ${IT_NUMBER.format(count)} ora non è nella griglia.`
      : `${IT_NUMBER.format(gone)} colonne su ${IT_NUMBER.format(count)} ora non sono nella griglia.`,
  drawingInWords: ({ kind, series, count, first, last }) => {
    const places =
      count === 1
        ? `1 posizione, ${first}`
        : `${IT_NUMBER.format(count)} posizioni, da ${first} a ${last}`;
    return `${kind}: ${series.join(', ')}. ${places}. I valori sono nella tabella.`;
  },
  drawing: 'Disegno',
  values: 'Valori del grafico',
  name: 'Nome',
};
