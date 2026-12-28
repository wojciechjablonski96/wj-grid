import { Injector, WritableSignal } from '@angular/core';
import type { WjGridLayout } from '@wojciechjablonski/grid-angular';

import { GridMeasure, afterPaint, collectGarbage } from './grid-measure';

/** What a switch sample drives: the page's layout and its grid element. */
export interface SwitchTarget {
  readonly cards: WritableSignal<boolean>;
  readonly grid: () => HTMLElement;
}

/** The layout on screen: only a table has column headers. */
function shownLayout(grid: HTMLElement): WjGridLayout {
  return grid.querySelector('[role=columnheader]') ? 'table' : 'cards';
}

/**
 * One sample of a switch to layout `to`, halfway down the rows (PR 3 of
 * docs/designs/wj-grid-328-card-layout.md): ms from the write to the settled end point.
 */
export async function sampleSwitch(
  target: SwitchTarget,
  to: WjGridLayout,
  measure: GridMeasure,
  injector: Injector,
): Promise<number> {
  const show = (layout: WjGridLayout) => () => target.cards.set(layout === 'cards');
  const grid = target.grid();
  await measure.timeToRender(show(to === 'cards' ? 'table' : 'cards'), injector);
  // On its own, once the other layout has settled: a switch sets the scroll itself.
  await measure.timeToRender(() => {
    grid.scrollTop = (grid.scrollHeight - grid.clientHeight) / 2;
  }, injector);
  const isScrolled = grid.scrollTop > 0;
  collectGarbage();
  await afterPaint();
  const time = await measure.timeToRender(show(to), injector);
  if (!isScrolled || shownLayout(grid) !== to || measure.dataCellCount(grid) === 0) {
    throw new Error('wjGridBench: no work measured');
  }
  return time;
}
