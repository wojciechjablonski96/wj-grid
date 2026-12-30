import { isControlColumn } from '../core/logic/control-columns';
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
import { GroupGap } from '../core/logic/group-gap';
import { type DataItem, isAppRow } from '../core/logic/group-rows';
import { type PinLayout, fragmentPin } from '../core/logic/pin-layout';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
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
  /** Whether a data row is one cell over all columns (D10). */
  readonly isFullWidth: (row: T) => boolean;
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
      .flatMap(({ source }, place) =>
        source.spanColumns && !isControlColumn(source) ? [place] : [],
      );
  });

  private readonly spanningInData = computed(() =>
    this.spanning().filter((place) => place !== this.inputs.labelColumn()),
  );

  private readonly ids = computed(() => this.inputs.resolved().map((column) => column.id));

  private readonly allIds = computed<ReadonlySet<string>>(() => new Set(this.ids()));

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
    const place = placeOf(row, this.inputs.counts());
    if (place.section === 'header' || !this.inputs.isTable()) {
      return { first: column, last: column };
    }
    const item = this.inputs.itemsOf(place.section)[place.index];
    if (item instanceof GroupGap) {
      return { first: 0, last: this.ids().length - 1 };
    }
    if (item === undefined || !isAppRow(item)) {
      return { first: column, last: column };
    }
    if (place.section === 'data' && this.inputs.isFullWidth(item)) {
      return { first: 0, last: this.ids().length - 1 };
    }
    return spanOver(this.of(item, place.section), column);
  }

  /** The ids of the columns without a cell of their own in a row: under another one, or all. */
  coveredIn(row: T, section: RowSection = 'data'): ReadonlySet<string> {
    if (section === 'data' && this.inputs.isFullWidth(row)) {
      return this.allIds();
    }
    const spans = this.of(row, section);
    if (spans.length === 0) {
      return NONE_COVERED;
    }
    return new Set(spans.flatMap(({ first, last }) => this.ids().slice(first + 1, last + 1)));
  }

  /** Whether the cells of a column stand for the same columns in two data rows. */
  isSameIn(row: T, other: T, columnId: string): boolean {
    if (this.inputs.isFullWidth(row) || this.inputs.isFullWidth(other)) {
      return false;
    }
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
