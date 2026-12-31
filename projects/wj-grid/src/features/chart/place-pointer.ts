import { Directive, input, output } from '@angular/core';
import type { ChartBox } from '../../core/logic/chart-shapes';

/**
 * Tells which place of a drawing is pointed at (#891, D13). Its box is as high as the drawing, so
 * nobody has to hit a thin column. Outside every box, over an axis, nothing is told.
 */
@Directive({
  selector: '[wjPlacePointer]',
  host: { '(click)': 'onClick($event)', '(pointermove)': 'onMove($event)' },
})
export class PlacePointer {
  /** The box of each place. */
  readonly wjPlacePointer = input.required<readonly ChartBox[]>();
  /** The pointer is over this place. Not of a finger, which scrolls. */
  readonly pointed = output<number>();
  /** This place was clicked or tapped. */
  readonly kept = output<number>();

  protected onMove(event: PointerEvent): void {
    const place = this.placeAt(event);
    if (event.pointerType !== 'touch' && place >= 0) {
      this.pointed.emit(place);
    }
  }

  protected onClick(event: MouseEvent): void {
    const place = this.placeAt(event);
    if (place >= 0) {
      this.kept.emit(place);
    }
  }

  private placeAt({ clientX, clientY, currentTarget }: MouseEvent): number {
    const { left, top } = (currentTarget as Element).getBoundingClientRect();
    const x = clientX - left;
    const y = clientY - top;
    return this.wjPlacePointer().findIndex((box) => {
      return x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height;
    });
  }
}
