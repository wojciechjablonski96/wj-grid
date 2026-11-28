/**
 * Decides whether the click that ends a pointer sequence may act (sort, a move-mode click). A
 * press records its cell, so a drag that ends on another header does not sort it (#260, § 4); a
 * press that placed an edge in resize mode, dragged a column or was given up with Escape swallows
 * its click. The only writer of both values (ADR-0007).
 */
export class ClickGate {
  private pressed: HTMLElement | null = null;

  private swallow = false;

  /** The cell the pointer went down on (`null` outside this grid's cells). */
  press(cell: HTMLElement | null): void {
    this.pressed = cell;
  }

  /** The click after this press does not act. */
  swallowNext(): void {
    this.swallow = true;
  }

  /** The click after this press may act. */
  clear(): void {
    this.swallow = false;
  }

  /** Reads and resets both: called once by each click. */
  consume(): { swallowed: boolean; pressed: HTMLElement | null } {
    const result = { swallowed: this.swallow, pressed: this.pressed };
    this.swallow = false;
    this.pressed = null;
    return result;
  }
}
