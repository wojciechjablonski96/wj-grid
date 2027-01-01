import type { RowDragPort } from '../../core/contracts/row-drag-port';
import { Glides, SHORTEST, canGlide, waysBetween } from '../../core/logic/glide';
import { LIFTED } from '../../core/logic/lifted';
import type { RowLift } from './row-lift';

const PARTS = ['row', 'detail'] as const;

/** Where the drawn rows, or the details, are seen below the first row, in px, by their key. */
type Places = ReadonlyMap<unknown, number>;

/** What is seen before a change that waits for its render. */
interface Departure {
  /** The key of the held row. */
  readonly held: unknown;
  readonly row: Places;
  readonly detail: Places;
}

/** At the end of a drag what is seen elsewhere glides to its place (#947, D8). */
export class RowGlide {
  private from: Departure | null = null;
  private readonly glides = new Glides();

  constructor(
    private readonly port: Pick<RowDragPort, 'drawnRows' | 'afterRender'>,
    private readonly lift: RowLift,
  ) {}

  /**
   * Runs `change`, which ends the drag, and lets the rows glide to their places. The held one stays
   * under the pointer until the render: put down before, it would be seen at its old place.
   */
  settle(held: unknown, change: () => void): void {
    this.from = { held, row: this.placesOf('row'), detail: this.placesOf('detail') };
    this.port.afterRender(() => this.start());
    change();
  }

  /** The held row glides home while the drag goes on outside this grid. */
  sendHome(held: unknown): void {
    const way = this.lift.way();
    this.lift.putDown();
    if (Math.abs(way) < SHORTEST || !canGlide()) {
      return;
    }
    this.lift.elementsOf(held).forEach((element) => this.glideHeld(element, way));
  }

  /** The held row is under the pointer again. */
  stop(): void {
    this.glides.stop();
  }

  /** Every row is at its place at once. */
  cancel(): void {
    this.from = null;
    this.glides.stop();
    this.lift.putDown();
  }

  /** The render is done: what is seen elsewhere now glides there. */
  private start(): void {
    const { from } = this;
    if (from === null) {
      return;
    }
    this.cancel();
    if (!canGlide()) {
      return;
    }
    const ways = PARTS.map((part) => waysBetween(from[part], this.placesOf(part)));
    PARTS.forEach((part, index) => this.glide(part, ways[index], from.held));
  }

  private glide(part: 'row' | 'detail', ways: Places, held: unknown): void {
    this.port.drawnRows.drawn(part).forEach((key, element) => {
      const way = ways.get(key);
      if (way === undefined) {
        return;
      }
      if (key === held) {
        this.glideHeld(element as HTMLElement, way);
      } else {
        this.glides.start(element as HTMLElement, { y: way });
      }
    });
  }

  /** It stays above the others on its way. */
  private glideHeld(element: HTMLElement, way: number): void {
    element.classList.add(LIFTED);
    this.glides.start(element, { y: way }, () => element.classList.remove(LIFTED));
  }

  /** Read as they are seen, so with what is on its way. */
  private placesOf(part: 'row' | 'detail'): Places {
    const { drawnRows } = this.port;
    const dataTop = drawnRows.dataTop() ?? 0;
    const places = new Map<unknown, number>();
    drawnRows.drawn(part).forEach((key, element) => {
      places.set(key, element.getBoundingClientRect().top - dataTop);
    });
    return places;
  }
}
