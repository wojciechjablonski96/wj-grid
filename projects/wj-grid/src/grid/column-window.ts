import { Signal, computed } from '@angular/core';
import { BodyColumn, bodyColumns, sameBodyColumns } from '../core/logic/body-columns';
import { columnRange } from '../core/logic/column-range';
import { type ActiveCell, rowOfFocus } from '../core/logic/grid-navigation';
import type { PinLayout } from '../core/logic/pin-layout';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import type { VisibleRange } from '../core/logic/visible-range';

/**
 * The distance a data row renders past each side of the band, in rem (#267, D3): the smallest
 * that leaves no uncovered frame at 50 px per frame.
 */
export const OVERSCAN_REM = 12;

/** What {@link ColumnWindow} reads. Widths and distances are in rem. */
export interface ColumnWindowInputs<T> {
  /** The shown columns, in display order. */
  readonly resolved: Signal<readonly WjGridResolvedColumn<T>[]>;
  /** Each shown column's width, by position. */
  readonly solvedWidths: Signal<readonly number[]>;
  readonly pinLayout: Signal<PinLayout>;
  /** The width the columns share; not finite until the grid is measured. */
  readonly contentWidthRem: Signal<number>;
  /** The distance scrolled from the start (D7). */
  readonly scroll: Signal<number>;
  readonly active: Signal<ActiveCell | null>;
  /** The ids of the columns a fit may measure (D4). */
  readonly fitSubject: Signal<readonly string[]>;
  /** The id of the column with the labels of group rows, `null` without any (#285, D5). */
  readonly labelColumn: Signal<string | null>;
  /** The ids of the columns seen away from their place, under a mouse or on the way from it (#947). */
  readonly liftedIds: Signal<ReadonlySet<string>>;
}

/** The stuck columns at each end and the width left between them. */
interface ScrollingRun {
  readonly stuckStart: number;
  readonly stuckEnd: number;
  readonly band: number;
}

/**
 * What a data row renders (#267): the scrolling columns that meet the band, the kept columns
 * (D4), and gaps for the rest (D5). Header rows render every shown column (D1).
 */
export class ColumnWindow<T> {
  private readonly run = computed<ScrollingRun>(
    () => {
      const pins = this.inputs.pinLayout();
      const sides = this.inputs.resolved().map((column) => pins.side.get(column.id));
      return {
        stuckStart: sides.filter((pin) => pin === 'start').length,
        stuckEnd: sides.filter((pin) => pin === 'end').length,
        band: this.inputs.contentWidthRem() - pins.start - pins.end,
      };
    },
    { equal: sameRun },
  );

  private readonly range = computed<VisibleRange>(
    () => {
      const widths = this.inputs.solvedWidths();
      if (!Number.isFinite(this.inputs.contentWidthRem())) {
        return { first: 0, end: widths.length };
      }
      return columnRange({
        ...this.run(),
        widths,
        scroll: this.inputs.scroll(),
        overscan: OVERSCAN_REM,
      });
    },
    { equal: (a, b) => a.first === b.first && a.end === b.end },
  );

  private readonly kept = computed<ReadonlySet<string>>(
    () => {
      const side = this.inputs.pinLayout().side;
      const active = this.inputs.active();
      const ids = new Set([...this.inputs.fitSubject(), ...this.inputs.liftedIds()]);
      const activeColumn = rowOfFocus(active)?.columnId;
      if (activeColumn !== undefined) {
        ids.add(activeColumn);
      }
      const labelColumn = this.inputs.labelColumn();
      if (labelColumn !== null) {
        ids.add(labelColumn);
      }
      for (const column of this.inputs.resolved()) {
        if (side.has(column.id) || column.rowHeader || column.source.wrap) {
          ids.add(column.id);
        }
      }
      return ids;
    },
    { equal: sameSet },
  );

  /** What a data row renders, compared with `sameBodyColumns`. */
  readonly columns: Signal<readonly BodyColumn[]> = computed(
    () =>
      bodyColumns(
        this.inputs.resolved().map((column) => column.id),
        this.inputs.solvedWidths(),
        this.range(),
        this.kept(),
      ),
    { equal: sameBodyColumns },
  );

  constructor(private readonly inputs: ColumnWindowInputs<T>) {}
}

function sameRun(a: ScrollingRun, b: ScrollingRun): boolean {
  return a.stuckStart === b.stuckStart && a.stuckEnd === b.stuckEnd && a.band === b.band;
}

function sameSet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  return a.size === b.size && [...a].every((id) => b.has(id));
}
