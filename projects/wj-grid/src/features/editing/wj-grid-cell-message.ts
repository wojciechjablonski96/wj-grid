import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterEveryRender,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { showAt, whenPageMoves } from '../../core/services/editing-popover';

/**
 * The line under an edited cell that says why its value cannot be kept (#279, #280), for the
 * controls of the grid and of the app. Not part of the public API.
 */
@Component({
  selector: 'wj-grid-cell-message',
  templateUrl: './wj-grid-cell-message.html',
  styleUrl: './wj-grid-cell-message.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridCellMessage {
  readonly text = input.required<string>();
  /** The id the control points at with `aria-describedby`. */
  readonly messageId = input.required<string>();
  readonly rtl = input(false);
  /** What it is under; the box that holds it by default. */
  readonly anchor = input<HTMLElement>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly popover = viewChild.required<ElementRef<HTMLElement>>('popover');

  constructor() {
    afterEveryRender(() => this.place());
    whenPageMoves(this.host, () => this.place());
  }

  private place(): void {
    const anchor = this.anchor() ?? this.host.parentElement;
    if (anchor) {
      showAt(this.popover().nativeElement, anchor.getBoundingClientRect(), this.rtl());
    }
  }
}
