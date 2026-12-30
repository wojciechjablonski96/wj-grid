import { Glides, canGlide, waysBetween } from '../logic/glide';
import type { ListRows } from './list-rows';

/**
 * The rows that make room for a dragged one glide from where they were seen to their new place
 * (#858, D5), as the columns of the header do.
 */
export class ListGlide {
  /** Where the rows were before a change that waits for its render, or null. */
  private from: ReadonlyMap<string, number> | null = null;

  private readonly glides = new Glides();

  constructor(
    private readonly rows: ListRows,
    private readonly afterRender: (callback: () => void) => void,
  ) {}

  /**
   * Runs `change`, which gives the rows other places, and lets all but those of the unit glide
   * there. A `change` that ends the drag may call `cancel`: the rows glide all the same.
   */
  run(unitIds: ReadonlySet<string>, change: () => void): void {
    const from = this.from ?? (canGlide() ? this.placesOf(this.rows.others(unitIds)) : null);
    change();
    this.from = from;
    if (from) {
      this.afterRender(() => this.start(unitIds));
    }
  }

  /** The rows are at their places at once. */
  cancel(): void {
    this.from = null;
    this.glides.stop();
  }

  /** The render is done: what is seen elsewhere now glides there. */
  private start(unitIds: ReadonlySet<string>): void {
    const { from } = this;
    if (!from) {
      return;
    }
    this.from = null;
    this.glides.stop();
    // Looked up again: a row that enters or leaves a group is a new element.
    const rows = this.rows.others(unitIds);
    waysBetween(from, this.placesOf(rows)).forEach((way, key) =>
      this.glides.start(rows.get(key)!, { y: way }),
    );
  }

  /** From the top of the list, so scrolling is no movement. As seen: with the glides that run. */
  private placesOf(rows: ReadonlyMap<string, HTMLElement>): ReadonlyMap<string, number> {
    const listTop = this.rows.list().getBoundingClientRect().top;
    const places = new Map<string, number>();
    rows.forEach((row, key) => places.set(key, row.getBoundingClientRect().top - listTop));
    return places;
  }
}
