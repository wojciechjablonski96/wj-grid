import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/**
 * What goes on below the rows of a server: why there are none or no new ones, and the button that
 * asks again (#283, D5). The grid announces it. Not part of the public API.
 */
@Component({
  selector: 'wj-grid-load-strip',
  templateUrl: './wj-grid-load-strip.html',
  styleUrl: './wj-grid-load-strip.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridLoadStrip {
  /** `null` when something else says it already. */
  readonly text = input.required<string | null>();
  /** `null` while there is nothing to press. */
  readonly button = input.required<string | null>();
  readonly pressed = output<void>();
}
