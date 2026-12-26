import { type Signal, computed } from '@angular/core';
import type { BodyColumn } from '../core/logic/body-columns';
import {
  type ColumnSpan,
  NO_SPANS,
  spanOver,
  spannedColumns,
  spansIn,
  widthOf,
} from '../core/logic/column-spans';
import { type DataItem, isAppRow } from '../core/logic/group-rows';
import { type PinLayout, fragmentPin } from '../core/logic/pin-layout';
import type { WjGridResolvedColumn } from '../core/logic/resolve-column';
import { type RowCounts, type RowSection, placeOf } from '../core/logic/row-sections';
import type { ColumnLayout } from './column-layout';

/** What {@link ColumnSpans} reads. */
export interface ColumnSpansInputs<T> {
  /** Cards have no columns to cover. */
  readonly isTable: Signal<boolean>;
  readonly resolved: Signal<readonly WjGridResolvedColumn<T>[]>;
  readonly solvedWidths: Signal<readonly number[]>;
  readonly pinLayout: Signal<PinLayout>;
  readonly layout: Signal<ReadonlyMap<string, ColumnLayout>>;
  /** The place of the column whose data cells name the row or hold a button; -1 without one. */
  readonly labelColumn: Signal<number>;
  /** What a row without spans renders. */
  readonly drawn: Signal<readonly BodyColumn[]>;
  readonly counts: Signal<RowCounts>;
  readonly itemsOf: (section: RowSection) => readonly DataItem<T>[];
}

const NONE_COVERED: ReadonlySet<string> = new Set();

/**
 * The cells that cover the columns after them (#288, D4 to D6). The app is asked for each row that is
 * drawn, read or written, and nothing is kept; without a column that spans nobody is asked.
 */
export class ColumnSpans<T> {
  private readonly spanning = computed<readonly number[]>(() => {
    if (!this.inputs.isTable()) {
      return [];
    }
    return this.inputs
      .resolved()
      .flatMap(({ source }, place) => (source.spanColumns && !source.rowSelector ? [place] : []));
  });

  private readonly spanningInData = computed(() =>
    this.spanning().filter((place) => place !== this.inputs.labelColumn()),
  );

  private readonly ids = computed(() => this.inputs.resolved().map((column) => column.id));

  constructor(private readonly inputs: ColumnSpansInputs<T>) {}

  /** The cells of a row of the app that cover others. */
  of(row: T, section: RowSection): readonly ColumnSpan[] {
    const spanning = section === 'data' ? this.spanningInData() : this.spanning();
    if (spanning.length === 0) {
      return NO_SPANS;
    }
    const { side } = this.inputs.pinLayout();
    const sideOf = (column: number) => side.get(this.ids()[column]);
    return spansIn(row, this.inputs.resolved(), { spanning, sideOf });
  }

  /** What the cell at a place stands for; `row` is the logical row. */
  at(row: number, column: number): ColumnSpan {
    if (this.spanning().length === 0) {
      return { first: column, last: column };
    }
    const place = placeOf(row, this.inputs.counts());
    const item =
      place.section === 'header' ? undefined : this.inputs.itemsOf(place.section)[place.index];
    const isRowOfApp = place.section !== 'header' && item !== undefined && isAppRow(item);
    return spanOver(isRowOfApp ? this.of(item, place.section) : NO_SPANS, column);
  }

  /** The ids of the columns whose cells are under another one in a data row. */
  coveredIn(row: T): ReadonlySet<string> {
    const spans = this.of(row, 'data');
    if (spans.length === 0) {
      return NONE_COVERED;
    }
    return new Set(spans.flatMap(({ first, last }) => this.ids().slice(first + 1, last + 1)));
  }

  /** Whether the cells of a column stand for the same columns in two data rows. */
  isSameIn(row: T, other: T, columnId: string): boolean {
    if (this.spanningInData().length === 0) {
      return true;
    }
    const column = this.ids().indexOf(columnId);
    const one = spanOver(this.of(row, 'data'), column);
    const two = spanOver(this.of(other, 'data'), column);
    return one.first === two.first && one.last === two.last;
  }

  /** What a row with these spans renders. */
  drawn(spans: readonly ColumnSpan[]): readonly BodyColumn[] {
    const drawn = this.inputs.drawn();
    return spans.length === 0
      ? drawn
      : spannedColumns(this.ids(), this.inputs.solvedWidths(), drawn, spans);
  }

  /** How many columns a cell stands for, when more than its own; for `aria-colspan`. */
  countOf({ first, last }: ColumnSpan): number | null {
    return last > first ? last - first + 1 : null;
  }

  /** How wide a cell is and where it sticks: over several columns, as a header over them. */
  layoutOf(span: ColumnSpan): ColumnLayout {
    const ids = this.ids();
    if (span.first === span.last) {
      return this.inputs.layout().get(ids[span.first])!;
    }
    return {
      flex: `0 0 ${widthOf(span, this.inputs.solvedWidths())}rem`,
      minWidth: null,
      maxWidth: null,
      ...fragmentPin(ids[span.first], ids[span.last], this.inputs.pinLayout()),
    };
  }
}
