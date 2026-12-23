import { Injector, Signal, WritableSignal, afterNextRender } from '@angular/core';
import type { FocusCommands } from '../core/contracts/focus-commands';
import type { GestureCommands } from '../core/contracts/gesture-commands';
import { anchorOf } from '../core/logic/row-anchor';
import { type RowOffsets, rowAt } from '../core/logic/row-offsets';
import { type RowCounts, rowOf } from '../core/logic/row-sections';
import type { WjGridLayout } from '../core/model/wj-grid-card';
import type { RowLayout } from './row-layout';
import type { RowMeasure } from './row-measure';
import { type Span, clientSpan, scrolledSpan, scrollingAncestor } from './shown-height';

/** The data rows as one render drew them. */
export interface ShownRows {
  readonly layout: WjGridLayout;
  /** Where each row was, in rem. */
  readonly offsets: RowOffsets;
  readonly keys: readonly unknown[];
  /** The root font size the offsets were drawn with, in px. */
  readonly rem: number;
  /** The client height of the grid, in px: a resize that switches the layout may change it too. */
  readonly viewportHeight: number;
}

/** What {@link LayoutSwitch} reads and calls. */
export interface LayoutSwitchInputs {
  /** The box that scrolls, unless the grid grows with its rows. */
  readonly host: HTMLElement;
  readonly injector: Injector;
  readonly rowLayout: Pick<RowLayout<unknown>, 'mode' | 'offsetOf' | 'minHeightOf' | 'epoch'>;
  readonly rowMeasure: Pick<RowMeasure, 'keyOf' | 'holdAnchor'>;
  readonly counts: Signal<RowCounts>;
  readonly rootFontSize: Signal<number>;
  readonly growWithRows: () => boolean;
  /** The scroll position the next render draws the rows for, in px. */
  readonly scrollTop: WritableSignal<number>;
  readonly gestures: Pick<GestureCommands, 'endGesture'>;
  readonly headerMenu: { closeMenu(): void };
  readonly focus: Pick<FocusCommands, 'activate'>;
  /** Reads the scroll position again, after the switch moved it. */
  readonly scrolled: () => void;
}

/** The data row a switch keeps in place, as the old layout showed it. */
interface Anchor {
  readonly key: unknown;
  /** Its place in the new rows. */
  readonly index: number;
  /** The top of the area the user reads rows in, in px of the viewport. */
  readonly line: number;
  /** How far the row's top is below the line, in px; 0 when it is partly scrolled past it. */
  readonly distance: number;
}

/**
 * Keeps the user's place when the grid turns from a table into cards or back (#328, D12). The
 * component calls `rowsChange()` from an effect, before the render: what belongs to the header
 * ends, and the row in view is recorded. After the render the scroll is restored.
 * It moves no DOM focus: `GridFocus.sync` does, in the render between the two.
 *
 * Where a row was comes from the offsets, not from its box: a grid made wider or narrower has
 * already reflowed its old cards by now, and the user has not seen them move.
 */
export class LayoutSwitch {
  /** The rows in the DOM; null until the first ones are known. */
  private shown: ShownRows | null = null;

  constructor(private readonly inputs: LayoutSwitchInputs) {}

  /** The render that follows draws `next`, in the same layout or in the other one. */
  rowsChange(next: ShownRows): void {
    const old = this.shown;
    this.shown = next;
    if (old === null || old.layout === next.layout) {
      return;
    }
    // Before the anchor is recorded: a menu that closes gives focus back to its header.
    this.inputs.gestures.endGesture('cancel');
    this.inputs.headerMenu.closeMenu();
    const anchor = this.findAnchor(old, next.keys);
    if (anchor === null) {
      return;
    }
    if (isInHeader(this.tabStop())) {
      this.activate(anchor);
    }
    if (next.layout === 'table') {
      this.afterRender(() => this.revealFocusSideways());
    }
    if (this.inputs.growWithRows()) {
      this.afterRender(() => this.restorePageScroll(anchor));
    } else {
      this.holdInGrid(anchor);
    }
  }

  /** The header goes away: the row in view is the active one, so focus lands where the user is. */
  private activate(anchor: Anchor): void {
    const row = rowOf('data', anchor.index, this.inputs.counts());
    // A card keeps the table column the focus came from, whatever column is given here.
    this.inputs.focus.activate({ row, column: 0 }, { reveal: null });
  }

  /**
   * The active data row while a part of it is in view, else the first row in view. Null when the
   * grid is hidden, shows no data row, or no longer has that one.
   */
  private findAnchor(old: ShownRows, keys: readonly unknown[]): Anchor | null {
    const { offsets, rem } = old;
    const body = this.child('.sizer');
    if (body === null || offsets.count === 0 || body.getClientRects().length === 0) {
      return null;
    }
    const now = this.visibleArea();
    const area = { top: now.top, bottom: this.oldBottom(now, old.viewportHeight) };
    const scrolled = (area.top - body.getBoundingClientRect().top) / rem;
    const page = (area.bottom - area.top) / rem;
    if (scrolled >= offsets.offsetOf(offsets.count) || scrolled + page <= 0) {
      return null;
    }
    const placement = {
      offsetOf: (index: number) => offsets.offsetOf(index),
      indexAt: (top: number) => rowAt(offsets, top),
    };
    const { index, top } = anchorOf(placement, scrolled, page, this.activeIndex(old.keys));
    // By key: the rows may have changed with the layout.
    const key = old.keys[index];
    const next = keys.indexOf(key);
    if (next < 0) {
      return null;
    }
    // A row partly scrolled past the line counts as at the line: the new one may be shorter.
    const distance = Math.max(0, (top - scrolled) * rem);
    return { key, index: next, line: area.top, distance };
  }

  /**
   * Where the visible area ended before the resize that switched the layout. A grid that grows
   * with its rows is as tall as all of them, which says nothing of what the page showed: its area
   * is the one after the resize.
   */
  private oldBottom(now: Span, oldHeight: number): number {
    const { host, growWithRows } = this.inputs;
    return growWithRows() ? now.bottom : now.bottom + oldHeight - host.clientHeight;
  }

  /** The index of the active data row as the old layout drew it; -1 when another cell is active. */
  private activeIndex(keys: readonly unknown[]): number {
    const row = this.tabStop()?.closest('.sizer > .row');
    return row ? keys.indexOf(this.inputs.rowMeasure.keyOf(row)) : -1;
  }

  /** Where the user reads data rows: between the stuck blocks, or what the page shows. */
  private visibleArea(): Span {
    const { host } = this.inputs;
    if (this.inputs.growWithRows()) {
      return scrolledSpan(host);
    }
    const box = clientSpan(host);
    const top = this.child('.stuck-top')?.getBoundingClientRect().bottom ?? box.top;
    const bottomRows = this.child('.pinned-rows.bottom')?.getBoundingClientRect().top;
    return { top, bottom: Math.min(box.bottom, bottomRows ?? box.bottom) };
  }

  /** The active cell as the old layout drew it; the active cell itself is already recovered. */
  private tabStop(): HTMLElement | null {
    const stops = this.inputs.host.querySelectorAll<HTMLElement>(
      ':is([data-wj-grid-cell], [data-wj-grid-group])[tabindex="0"]',
    );
    return Array.from(stops).find((stop) => stop.closest('wj-grid') === this.inputs.host) ?? null;
  }

  private child(selector: string): HTMLElement | null {
    return this.inputs.host.querySelector<HTMLElement>(`:scope > .table > ${selector}`);
  }

  /**
   * The grid scrolls: the render draws the rows around the anchor, and the element scrolls there
   * after it. Rows sized by their content move once measured, so the first measure holds it too.
   */
  private holdInGrid({ index, key, distance }: Anchor): void {
    const { rowLayout, rowMeasure, rootFontSize, scrollTop, host } = this.inputs;
    const rem = rootFontSize();
    const targetFor = (px: number) => Math.max(0, rowLayout.offsetOf(index) * rem - px);
    scrollTop.set(targetFor(distance));
    this.afterRender(() => {
      const inView = Math.min(distance, this.lowestDistance(index));
      if (rowLayout.mode() === 'content') {
        rowMeasure.holdAnchor({ key, distanceRem: inView / rem, epoch: rowLayout.epoch() });
      }
      host.scrollTop = targetFor(inView);
      this.inputs.scrolled();
    });
  }

  /**
   * The farthest from the line, in px, that row `index` is still in view by its least height. Read
   * once the new layout is drawn: its header, pinned rows and scroll bar are not as tall as the
   * old ones, and the grid may be lower.
   */
  private lowestDistance(index: number): number {
    const { top, bottom } = this.visibleArea();
    const least = this.inputs.rowLayout.minHeightOf(index) * this.inputs.rootFontSize();
    return Math.max(0, bottom - top - least);
  }

  /**
   * The page scrolls: every row is drawn at its real height, so one correction is exact. The
   * scroller is looked for after the render, as cards may be the first to make a box scroll.
   */
  private restorePageScroll({ index, line, distance }: Anchor): void {
    const { host } = this.inputs;
    const scroller = scrollingAncestor(host) ?? host.ownerDocument.scrollingElement;
    const row = this.child('.sizer')?.children[index];
    if (row) {
      const moved = row.getBoundingClientRect().top - (line + distance);
      scroller?.scrollBy({ top: moved, behavior: 'instant' });
    }
  }

  /**
   * The cards had no sideways scroll, so the active cell of the table may be out of view on that
   * axis. Runs before the vertical scroll is restored, which undoes what it does to it; the page
   * around a grid that scrolls itself may move, to show the cell.
   */
  private revealFocusSideways(): void {
    const cell = this.tabStop();
    if (cell !== null && cell.contains(cell.ownerDocument.activeElement)) {
      cell.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    }
  }

  private afterRender(restore: () => void): void {
    afterNextRender(restore, { injector: this.inputs.injector });
  }
}

function isInHeader(cell: HTMLElement | null): boolean {
  return cell !== null && cell.closest('.header-rows') !== null;
}
