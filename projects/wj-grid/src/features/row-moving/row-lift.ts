import type { RowDragPort } from '../../core/contracts/row-drag-port';
import { LiftedElements } from '../../core/logic/lifted';

/** A row under a pointer, at a height of the viewport, in px. */
export interface RowAtPointer {
  readonly key: unknown;
  /** How far below its top it was pressed. */
  readonly grab: number;
  readonly y: number;
}

/** Shows the held row, with its open detail, where the pointer is (#947, D6). */
export class RowLift {
  private held: RowAtPointer | null = null;
  private readonly lifted = new LiftedElements();

  /** How far from its place it is seen, in px; 0 when it is there. */
  private distance = 0;

  constructor(private readonly port: Pick<RowDragPort, 'drawnRows' | 'rootFontSize'>) {}

  isUp(): boolean {
    return this.held !== null;
  }

  way(): number {
    return this.distance;
  }

  /**
   * It never moves sideways, nor past the end of the rows: one higher than the view would make the
   * grid scroll without end (#960). As far as that allows, it stays clear of what sticks at the top
   * and the bottom of the grid.
   */
  place(held: RowAtPointer): void {
    this.held = held;
    const { drawnRows } = this.port;
    const rem = this.port.rootFontSize();
    const place = drawnRows.placeOf(held.key);
    const dataTop = drawnRows.dataTop();
    if (place === null || dataTop === null) {
      return;
    }
    const { top, bottom, end } = drawnRows.bounds();
    const height = place.height * rem;
    const inView = Math.max(top, Math.min(held.y - held.grab, bottom - height));
    const seenAt = Math.min(inView, end - height);
    this.distance = seenAt - (dataTop + place.top * rem);
    this.lifted.moveTo(new Set(this.elementsOf(held.key)), `0 ${this.distance}px`);
  }

  /** After a render, which can draw the row again or give it another place. */
  refresh(): void {
    if (this.held !== null) {
      this.place(this.held);
    }
  }

  putDown(): void {
    this.held = null;
    this.distance = 0;
    this.lifted.putDown();
  }

  /** Looked up each time: a scroll can take the row off the page, and draw it again. */
  elementsOf(key: unknown): HTMLElement[] {
    const { drawnRows } = this.port;
    return [...drawnRows.drawn('row'), ...drawnRows.drawn('detail')]
      .filter(([, other]) => other === key)
      .map(([element]) => element as HTMLElement);
  }
}
