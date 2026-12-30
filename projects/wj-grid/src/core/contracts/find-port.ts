import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { RowSection } from '../logic/row-sections';
import type { GridAnnouncer } from '../services/grid-announcer';

/** A row to look in. A pinned one may have the key of a data row. */
export interface FindRow {
  readonly section: RowSection;
  readonly key: unknown;
  readonly row: unknown;
}

/** A column to look in. */
export interface FindColumn {
  readonly id: string;
  readonly header: string;
  /** Its text is the name of the row. */
  readonly namesRow: boolean;
  /** Where the app has it among its columns, wherever it is shown. */
  readonly place: number;
  text(row: unknown): string;
}

/** A value on the screen: a cell, a line of a card, or a card. */
export interface DrawnValue {
  /** The place of its row in {@link FindPort.rows}. */
  readonly row: number;
  /** `null` for a whole card. */
  readonly columnId: string | null;
  /** Looks for it in the DOM, so it is for matches only; `null` while the cell is being edited. */
  element(): HTMLElement | null;
}

/** What a grid gives `wj-grid-find` next to it (#882, D16). */
export interface FindPort {
  /**
   * Takes the one place there is, until the function it returns is called; `null` when it is taken.
   * `onGone` runs when the grid is destroyed before that.
   */
  bind(onGone: () => void): (() => void) | null;
  /** Every row, in the order they have on the screen, as if all were open and on one page (D3). */
  readonly rows: Signal<readonly FindRow[]>;
  /** Those shown, or those of a card, in that order. */
  readonly columns: Signal<readonly FindColumn[]>;
  /** A card is one match, as the app draws it (D4). */
  readonly isCardWhole: Signal<boolean>;
  /** Whether some rows are not here: on a server, or under a row of a tree still to load. */
  readonly hasMoreRows: Signal<boolean>;
  /** Whether the browser paints on the text of a cell: Safari does not where none is selected (D10). */
  readonly canPaintText: Signal<boolean>;
  /** Which cells of a row are not there: under one that spans columns, or in a full-width row. */
  coverOf(row: FindRow): (columnId: string) => boolean;
  /** The place in {@link rows} of the first one in view; their number with none after it (D6). */
  firstInView(): number;
  /** The values drawn now. */
  drawn(): readonly DrawnValue[];
  /** Goes to a cell, or to a card without a column (D7); `false` when it is not there. */
  show(row: FindRow, columnId: string | null): boolean;
  nameOf(row: FindRow): string;
  readonly host: HTMLElement;
  readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
  readonly announcer: Pick<GridAnnouncer, 'announce' | 'announceLater'>;
}
