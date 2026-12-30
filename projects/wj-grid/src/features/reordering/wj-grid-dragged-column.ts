import { ChangeDetectionStrategy, Component, Signal, input } from '@angular/core';
import type { DragPicture } from './drag-geometry';

/** The name of what is dragged, and the size of its copy in rem. */
export interface DraggedColumn {
  readonly name: string;
  readonly width: number;
  readonly height: number;
}

/**
 * What a column drag shows (#857): the slot where a release leaves the column, and a copy of its
 * header that follows the pointer. Not part of the public API.
 */
@Component({
  selector: 'wj-grid-dragged-column',
  templateUrl: './wj-grid-dragged-column.html',
  styleUrl: './wj-grid-dragged-column.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridDraggedColumn {
  readonly dragged = input.required<DraggedColumn>();
  /** The signal, and not its value: it changes at each frame, which must not check the grid. */
  readonly picture = input.required<Signal<DragPicture>>();
}
