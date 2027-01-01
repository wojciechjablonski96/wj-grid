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
import type { DataScroll } from './data-scroll';
import type { RowRegistry } from './measured-row';
import type { RowLayout } from './row-layout';

/** Below this, two scroll positions in rem are equal. */
const EPSILON = 1e-6;

/** What {@link RowMeasure} reads. Heights and positions are in rem unless named px. */
export interface RowMeasureInputs {
  /** The box that scrolls. */
  readonly host: HTMLElement;
  readonly layout: Pick<
    RowLayout<unknown>,
    | 'mode'
    | 'hasDetails'
    | 'measured'
    | 'measuredDetails'
    | 'offsetOf'
    | 'heightOf'
    | 'indexAt'
    | 'epoch'
    | 'indexOfKey'
  >;
  readonly rootFontSize: Signal<number>;
  /** The scroll position in the data rows, in px. */
  readonly dataScroll: Pick<DataScroll, 'read' | 'write' | 'isAtRest'>;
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

/** The heights of one measure by row key, in rem: of rows, and of their open details (#287). */
interface MeasuredParts {
  readonly rows: ReadonlyMap<unknown, number>;
  readonly details: ReadonlyMap<unknown, number>;
}

/** The row a layout switch keeps in place (#328, D12). */
export interface SwitchAnchor {
  readonly key: unknown;
  /** How far its top is below the top of the rows in view, in rem; infinite: the grid's start. */
  readonly distanceRem: number;
  /** The epoch the switch started. */
  readonly epoch: number;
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
  /** The open details, by the key of their row (#287, D3). */
  private readonly detailRows = new Map<Element, unknown>();

  /** Where open details report themselves: they are measured in every mode. */
  readonly details: RowRegistry = {
    register: (element, key) => {
      this.detailRows.set(element, key);
      this.observer?.observe(element);
    },
    unregister: (element) => {
      this.detailRows.delete(element);
      this.observer?.unobserve(element);
    },
  };
  private observer: ResizeObserver | null = null;
  /** Where the next render scrolls to, in rem; read as the scroll position until then. */
  private pendingTop: number | null = null;
  /** The epoch the rows are observed in: heights of an older one are dropped (#328, D6). */
  private observedEpoch: number | null = null;
  /** Used once, on the first measure after a layout switch. */
  private switchAnchor: SwitchAnchor | null = null;
  private readonly injector = inject(Injector);

  constructor(private readonly inputs: RowMeasureInputs) {
    effect(() => {
      const { layout } = this.inputs;
      const isMeasuring = layout.mode() === 'content' || layout.hasDetails();
      untracked(() => (isMeasuring ? this.connect() : this.disconnect()));
    });
    // Heights in rem no longer hold in another epoch, or with another root font size: every row
    // reports again, one as tall as before too.
    effect(() => {
      const epoch = this.inputs.layout.epoch();
      this.inputs.rootFontSize();
      untracked(() => this.observeAgain(epoch));
    });
    inject(DestroyRef).onDestroy(() => this.disconnect());
  }

  /** Keeps a row in place through the first measure of a new layout (#328, D12). */
  holdAnchor(anchor: SwitchAnchor): void {
    this.switchAnchor = anchor;
  }

  /** The key of a rendered data row, from its element or that of its detail. */
  keyOf(element: Element): unknown {
    return this.rows.get(element) ?? this.detailRows.get(element);
  }

  /** The drawn rows, or their open details, with their keys. */
  drawn(part: 'row' | 'detail'): ReadonlyMap<Element, unknown> {
    return part === 'row' ? this.rows : this.detailRows;
  }

  /** The drawn row with a key, or its open detail. */
  elementOf(key: unknown, part: 'row' | 'detail'): Element | null {
    return [...this.drawn(part)].find(([, other]) => other === key)?.[0] ?? null;
  }

  private drawnElements(): Element[] {
    return [...this.rows.keys(), ...this.detailRows.keys()];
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
    for (const element of this.drawnElements()) {
      this.observer.observe(element);
    }
  }

  private observeAgain(epoch: number): void {
    const isFirst = this.observedEpoch === null;
    this.observedEpoch = epoch;
    if (isFirst) {
      return;
    }
    for (const element of this.drawnElements()) {
      this.observer?.unobserve(element);
      this.observer?.observe(element);
    }
  }

  private disconnect(): void {
    this.observer?.disconnect();
    this.observer = null;
  }

  private onResize(entries: readonly ResizeObserverEntry[]): void {
    const { host, layout, dataScroll } = this.inputs;
    // A hidden grid has no box: its rows measure 0 and would lose their heights (D6).
    if (host.getClientRects().length === 0) {
      return;
    }
    // Measured on the layout before a switch: the rows are observed again after the render.
    if (layout.epoch() !== this.observedEpoch) {
      return;
    }
    const rem = this.inputs.rootFontSize();
    const heights: MeasuredParts = {
      rows: this.heightsOf(entries, this.rows, rem),
      details: this.heightsOf(entries, this.detailRows, rem),
    };
    if (heights.rows.size + heights.details.size === 0) {
      return;
    }
    if (this.inputs.growWithRows()) {
      // The heights are still needed by the Page keys.
      this.take(heights);
      return;
    }
    const anchorTop = this.measureAroundSwitchAnchor(heights);
    if (anchorTop !== null) {
      this.scrollAfterRender(anchorTop);
      return;
    }
    if (this.pendingTop === null && dataScroll.isAtRest()) {
      this.take(heights);
      return;
    }
    const scrollTop = this.pendingTop ?? dataScroll.read() / rem;
    const page = this.inputs.bodyHeight();
    const anchor = anchorOf(layout, scrollTop, page, this.inputs.activeIndex());
    if (!this.take(heights)) {
      return;
    }
    const target = scrollAfter(layout, anchor, scrollTop, page);
    if (Math.abs(target - scrollTop) > EPSILON) {
      this.scrollAfterRender(target);
    }
  }

  /**
   * The first measure after a layout switch: takes the heights and returns the scroll position
   * that puts the switch anchor back in place; null when there is no such row, and nothing is
   * taken. The row the scroll landed on is no anchor: near the end of the list it may be another.
   */
  private measureAroundSwitchAnchor(heights: MeasuredParts): number | null {
    const { layout } = this.inputs;
    const anchor = this.switchAnchor;
    const measured = [...heights.rows.keys(), ...heights.details.keys()];
    const hasShownRow = measured.some((key) => layout.indexOfKey(key) !== undefined);
    if (anchor === null || !hasShownRow) {
      return null;
    }
    this.switchAnchor = null;
    const index = layout.indexOfKey(anchor.key);
    if (index === undefined || anchor.epoch !== this.observedEpoch) {
      return null;
    }
    this.take(heights);
    return layout.offsetOf(index) - anchor.distanceRem;
  }

  /** Gives the heights to the layout; whether a row moved. */
  private take({ rows, details }: MeasuredParts): boolean {
    const { layout } = this.inputs;
    const didRowsMove = rows.size > 0 && layout.measured(rows);
    const didDetailsMove = details.size > 0 && layout.measuredDetails(details);
    return didRowsMove || didDetailsMove;
  }

  /**
   * The height of each measured row by key, in rem: its border box, rounded to device pixels
   * so a sub-pixel change does not move the rows. Rows of no height are skipped (D6).
   */
  private heightsOf(
    entries: readonly ResizeObserverEntry[],
    drawn: ReadonlyMap<Element, unknown>,
    rem: number,
  ): Map<unknown, number> {
    const ratio = globalThis.devicePixelRatio || 1;
    const heights = new Map<unknown, number>();
    for (const entry of entries) {
      const key = drawn.get(entry.target);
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
            this.inputs.dataScroll.write(top * this.inputs.rootFontSize());
          }
        },
        // After the grid synced its focus: it would otherwise read the rows of the next render,
        // and not run again once that render moves the focused row.
        read: () => this.inputs.scrolled(),
      },
      { injector: this.injector },
    );
  }
}
