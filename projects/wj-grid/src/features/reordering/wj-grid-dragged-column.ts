import { ChangeDetectionStrategy, Component, Signal, input } from '@angular/core';
import type { DragPicture } from './drag-geometry';

/**
 * What a column drag draws over the grid: the slot where a release leaves the unit (#857, D4), and
 * the shadow around its lifted cells (#947, D3). Not part of the public API.
 */
@Component({
  selector: 'wj-grid-dragged-column',
  templateUrl: './wj-grid-dragged-column.html',
  styleUrl: './wj-grid-dragged-column.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridDraggedColumn {
  /** The signal, and not its value: it changes at each frame, which must not check the grid. */
  readonly picture = input.required<Signal<DragPicture>>();
}
