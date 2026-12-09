import {
  DestroyRef,
  Injector,
  Signal,
  afterNextRender,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { anchorOf, scrollAfter } from '../core/logic/row-anchor';
import type { RowRegistry } from './measured-row';
import type { RowLayout } from './row-layout';

/** Below this, two scroll positions in rem are equal. */
const EPSILON = 1e-6;

/** What {@link RowMeasure} reads. Heights and positions are in rem unless named px. */
export interface RowMeasureInputs {
  /** The box that scrolls. */
  readonly host: HTMLElement;
  readonly layout: Pick<RowLayout<unknown>, 'mode' | 'measured' | 'offsetOf' | 'indexAt'>;
  readonly rootFontSize: Signal<number>;
  /** The height of the data rows in view: the box that scrolls, less the blocks that stick. */
  readonly bodyHeight: () => number;
  /**
   * The index in the data rows of the row that stands for the active cell (`dataIndexOf`):
   * negative on the header or a top row.
   */
  readonly activeIndex: () => number;
  /** Reads the scroll position again, after the measure moved it. */
  readonly scrolled: () => void;
  /** Whether the grid grows with its rows: the page scrolls, so nothing is anchored (D9). */
  readonly growWithRows: () => boolean;
}

/**
 * Measures the rendered data rows while rows take the height of their content (#268, D6 to D8):
 * one `ResizeObserver` for all of them, created only in that mode. Each measure goes to the
 * layout, and the scroll position moves by as much as the anchor row moved, so what is in view
 * stays put; a grid that grows with its rows only takes the heights (D9). The callback only
 * writes signals; it runs no change detection.
 */
export class RowMeasure implements RowRegistry {
  /** The rendered data rows and their keys, kept in every mode so the observer can start. */
  private readonly rows = new Map<Element, unknown>();
  private observer: ResizeObserver | null = null;
  /** Where the next render scrolls to, in rem; read as the scroll position until then. */
  private pendingTop: number | null = null;
  private readonly injector = inject(Injector);

  constructor(private readonly inputs: RowMeasureInputs) {
    effect(() => {
      const content = this.inputs.layout.mode() === 'content';
      untracked(() => (content ? this.connect() : this.disconnect()));
    });
    inject(DestroyRef).onDestroy(() => this.disconnect());
  }

  register(element: Element, key: unknown): void {
    this.rows.set(element, key);
    this.observer?.observe(element);
  }

  unregister(element: Element): void {
    this.rows.delete(element);
    this.observer?.unobserve(element);
  }

  private connect(): void {
    if (this.observer !== null || typeof ResizeObserver === 'undefined') {
      return;
    }
    this.observer = new ResizeObserver((entries) => this.onResize(entries));
    for (const element of this.rows.keys()) {
      this.observer.observe(element);
    }
  }

  private disconnect(): void {
    this.observer?.disconnect();
    this.observer = null;
  }

  private onResize(entries: readonly ResizeObserverEntry[]): void {
    const { host, layout } = this.inputs;
    // A hidden grid has no box: its rows measure 0 and would lose their heights (D6).
    if (host.getClientRects().length === 0) {
      return;
    }
    const rem = this.inputs.rootFontSize();
    const heights = this.heightsOf(entries, rem);
    if (heights.size === 0) {
      return;
    }
    if (this.inputs.growWithRows()) {
      // The heights are still needed by the Page keys.
      layout.measured(heights);
      return;
    }
    const scrollTop = this.pendingTop ?? host.scrollTop / rem;
    const page = this.inputs.bodyHeight();
    const anchor = anchorOf(layout, scrollTop, page, this.inputs.activeIndex());
    if (!layout.measured(heights)) {
      return;
    }
    const target = scrollAfter(layout, anchor, scrollTop, page);
    if (Math.abs(target - scrollTop) > EPSILON) {
      this.scrollAfterRender(target);
    }
  }

  /**
   * The height of each measured row by key, in rem: its border box, rounded to device pixels
   * so a sub-pixel change does not move the rows. Rows of no height are skipped (D6).
   */
  private heightsOf(entries: readonly ResizeObserverEntry[], rem: number): Map<unknown, number> {
    const ratio = globalThis.devicePixelRatio || 1;
    const heights = new Map<unknown, number>();
    for (const entry of entries) {
      const key = this.rows.get(entry.target);
      const px = entry.borderBoxSize?.[0]?.blockSize ?? (entry.target as HTMLElement).offsetHeight;
      if (key !== undefined && px > 0) {
        heights.set(key, Math.round(px * ratio) / ratio / rem);
      }
    }
    return heights;
  }

  /**
   * Scrolls once the rows have their new heights in the DOM: before that, the body may be too
   * short for the position (D8). The last target of a frame wins.
   */
  private scrollAfterRender(target: number): void {
    const first = this.pendingTop === null;
    this.pendingTop = target;
    if (!first) {
      return;
    }
    afterNextRender(
      {
        write: () => {
          const top = this.pendingTop;
          this.pendingTop = null;
          if (top !== null) {
            this.inputs.host.scrollTop = top * this.inputs.rootFontSize();
            this.inputs.scrolled();
          }
        },
      },
      { injector: this.injector },
    );
  }
}
