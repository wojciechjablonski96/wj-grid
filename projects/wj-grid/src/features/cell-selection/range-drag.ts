import type { CellPage } from '../../core/contracts/cell-selection-port';
import type { RangeDragPort } from '../../core/contracts/range-drag-port';
import { type CellPlace, isSamePlace } from '../../core/logic/cell-range';
import { isInWidget } from '../../core/logic/grid-widgets';
import { CellDrag } from './cell-drag';

/**
 * Marking cells by dragging the mouse over them (#276, D4). Until the pointer is in another cell
 * the press is no gesture, and the browser marks text as usual.
 */
export class RangeDrag extends CellDrag<RangeDragPort> {
  /** What is marked stays. */
  protected readonly outcomeWhenLost = 'commit';

  private pressed: { readonly place: CellPlace; readonly page: CellPage } | null = null;
  private anchor: CellPlace | null = null;

  /** While a range is marked too: a tooltip would cover it, and take its Escape. */
  override suppressesTooltip(): boolean {
    return super.suppressesTooltip() || this.port.selection.hasRange();
  }

  /** A press that may become a drag. */
  onPointerDown(event: PointerEvent, cell: HTMLElement | null): void {
    this.stop();
    if (!cell || !this.isMainPress(event) || isInWidget(event.target as Element, cell)) {
      return;
    }
    const place = this.port.selection.placeOfCell(cell);
    if (place) {
      this.pressed = { place, page: this.port.selection.page() };
      this.watch(event, place);
    }
  }

  protected isValid(): boolean {
    return this.dragging()
      ? this.port.selection.isPreviewing()
      : this.port.selection.page() === this.pressed?.page;
  }

  protected isDragTo(cell: CellPlace): boolean {
    return this.pressed !== null && !isSamePlace(cell, this.pressed.place);
  }

  protected begin(): CellPlace {
    this.anchor = this.port.selection.anchorFor(this.pressed!.place);
    return this.anchor;
  }

  protected follow(cell: CellPlace): void {
    // Rows may have come above it since.
    this.anchor = this.port.selection.previewAnchor() ?? this.anchor;
    this.port.selection.preview(this.anchor!, cell);
  }

  protected finish(how: 'commit' | 'cancel'): void {
    if (how === 'commit') {
      this.port.selection.commit();
    } else {
      this.port.selection.restore();
    }
  }

  protected abandon(): void {
    // `CellSelection` drops the range itself.
  }
}
