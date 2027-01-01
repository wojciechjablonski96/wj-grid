import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  type Signal,
  afterRenderEffect,
  input,
  viewChild,
} from '@angular/core';
import type { ViewportPoint } from '../../core/contracts/row-drag-port';
import { placeTooltip } from '../../core/logic/placement';

/** How far from the pointer it is, in rem. */
const GAP = 0.75;

/**
 * What a drag holds, next to the pointer (#947, D9): when more than one row moves, or the held one is
 * not under the pointer. Not part of the public API.
 */
@Component({
  selector: 'wj-grid-drag-label',
  templateUrl: './wj-grid-drag-label.html',
  styleUrl: './wj-grid-drag-label.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridDragLabel {
  readonly text = input.required<string>();
  /** The signal, and not its value: it changes at each frame, which must not check the grid. */
  readonly point = input.required<Signal<ViewportPoint>>();

  private readonly label = viewChild.required<ElementRef<HTMLElement>>('label');

  constructor() {
    afterRenderEffect(() => {
      this.text();
      this.placeAt(this.point()());
    });
  }

  private placeAt({ x, y }: ViewportPoint): void {
    const label = this.label().nativeElement;
    if (!label.matches(':popover-open')) {
      label.showPopover();
    }
    const page = label.ownerDocument.documentElement;
    const rem = Number.parseFloat(getComputedStyle(page).fontSize) || 16;
    const { top, left } = placeTooltip(
      { top: y, bottom: y, left: x, right: x },
      { width: label.offsetWidth, height: label.offsetHeight },
      { width: page.clientWidth, height: page.clientHeight },
      GAP * rem,
      getComputedStyle(label).direction === 'rtl',
    );
    label.style.top = `${top}px`;
    label.style.left = `${left}px`;
  }
}
