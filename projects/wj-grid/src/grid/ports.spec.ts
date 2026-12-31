import type { WritableSignal } from '@angular/core';
import type { CollapsingPort } from '../core/contracts/collapsing-port';
import type { ColumnChooserPort } from '../core/contracts/column-chooser-port';
import type { ColumnDragPort } from '../core/contracts/column-drag-port';
import type { FindPort } from '../core/contracts/find-port';
import type { FocusCommands } from '../core/contracts/focus-commands';
import type { FocusPort } from '../core/contracts/focus-port';
import type { HeaderMenuPort } from '../core/contracts/header-menu-port';
import type { BoundPager, PagerPort } from '../core/contracts/pager-port';
import type { MoveModePort } from '../core/contracts/move-mode-port';
import type { CalculatedColumnsPort } from '../core/contracts/calculated-columns-port';
import type { ChartPort } from '../core/contracts/chart-port';
import type { NotesPort } from '../core/contracts/notes-port';
import type { PinningPort } from '../core/contracts/pinning-port';
import type { PivotPort } from '../core/contracts/pivot-port';
import type { QuickFilterPort, QuickFilteringPort } from '../core/contracts/quick-filter-port';
import type { ResizingPort } from '../core/contracts/resizing-port';
import type { RowSelectionPort } from '../core/contracts/row-selection-port';
import type { SortControlPort } from '../core/contracts/sort-control-port';
import type { SortingPort } from '../core/contracts/sorting-port';
import type { TooltipPort } from '../core/contracts/tooltip-port';

/**
 * `P` with every writable signal turned into `never`, at any depth: `P` extends it only when no
 * member is a `WritableSignal` (a `ModelSignal` is one too).
 */
type NoWritable<P> = {
  [K in keyof P]: P[K] extends WritableSignal<unknown>
    ? never
    : P[K] extends (...args: never[]) => unknown
      ? P[K]
      : P[K] extends object
        ? NoWritable<P[K]>
        : P[K];
};

describe('ports (ADR-0007: only the owner writes its state)', () => {
  it('NoWritable rejects a port with a writable signal, at any depth', () => {
    interface Leaky {
      readonly inner: { readonly count: WritableSignal<number> };
    }

    expectTypeOf<Leaky>().not.toExtend<NoWritable<Leaky>>();
  });

  it('QuickFilterPort and QuickFilteringPort hold no writable signal', () => {
    expectTypeOf<QuickFilterPort>().toExtend<NoWritable<QuickFilterPort>>();
    expectTypeOf<QuickFilteringPort>().toExtend<NoWritable<QuickFilteringPort>>();
  });

  it('RowSelectionPort holds no writable signal', () => {
    expectTypeOf<RowSelectionPort>().toExtend<NoWritable<RowSelectionPort>>();
  });

  it('TooltipPort holds no writable signal', () => {
    expectTypeOf<TooltipPort<unknown>>().toExtend<NoWritable<TooltipPort<unknown>>>();
  });

  it('FocusPort holds no writable signal', () => {
    expectTypeOf<FocusPort<unknown>>().toExtend<NoWritable<FocusPort<unknown>>>();
  });

  it('FocusCommands holds no writable signal, and gives the chooser its focus target', () => {
    expectTypeOf<FocusCommands>().toExtend<NoWritable<FocusCommands>>();
    expectTypeOf<ColumnChooserPort<unknown>['focus']>().toHaveProperty('focusTarget');
  });

  it('SortingPort holds no writable signal', () => {
    expectTypeOf<SortingPort<unknown>>().toExtend<NoWritable<SortingPort<unknown>>>();
  });

  it('CollapsingPort holds no writable signal', () => {
    expectTypeOf<CollapsingPort<unknown>>().toExtend<NoWritable<CollapsingPort<unknown>>>();
  });

  it('ResizingPort holds no writable signal', () => {
    expectTypeOf<ResizingPort<unknown>>().toExtend<NoWritable<ResizingPort<unknown>>>();
  });

  it('MoveModePort holds no writable signal', () => {
    expectTypeOf<MoveModePort<unknown>>().toExtend<NoWritable<MoveModePort<unknown>>>();
  });

  it('ColumnDragPort holds no writable signal', () => {
    expectTypeOf<ColumnDragPort<unknown>>().toExtend<NoWritable<ColumnDragPort<unknown>>>();
  });

  it('PinningPort holds no writable signal', () => {
    expectTypeOf<PinningPort<unknown>>().toExtend<NoWritable<PinningPort<unknown>>>();
  });

  it('ColumnChooserPort holds no writable signal', () => {
    expectTypeOf<ColumnChooserPort<unknown>>().toExtend<NoWritable<ColumnChooserPort<unknown>>>();
  });

  it('HeaderMenuPort holds no writable signal', () => {
    expectTypeOf<HeaderMenuPort<unknown>>().toExtend<NoWritable<HeaderMenuPort<unknown>>>();
  });

  it('SortControlPort holds no writable signal', () => {
    expectTypeOf<SortControlPort>().toExtend<NoWritable<SortControlPort>>();
  });

  it('CalculatedColumnsPort holds no writable signal', () => {
    expectTypeOf<CalculatedColumnsPort>().toExtend<NoWritable<CalculatedColumnsPort>>();
  });

  it('ChartPort holds no writable signal', () => {
    expectTypeOf<ChartPort>().toExtend<NoWritable<ChartPort>>();
  });

  it('NotesPort holds no writable signal', () => {
    expectTypeOf<NotesPort>().toExtend<NoWritable<NotesPort>>();
  });

  it('FindPort holds no writable signal', () => {
    expectTypeOf<FindPort>().toExtend<NoWritable<FindPort>>();
  });

  it('PivotPort holds no writable signal', () => {
    expectTypeOf<PivotPort>().toExtend<NoWritable<PivotPort>>();
  });

  it('PagerPort and BoundPager hold no writable signal', () => {
    expectTypeOf<PagerPort>().toExtend<NoWritable<PagerPort>>();
    expectTypeOf<BoundPager>().toExtend<NoWritable<BoundPager>>();
  });
});
