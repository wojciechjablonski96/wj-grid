import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * What the row for the rest of a group shows (#785, D5). The whole cell around it is pressed, with
 * Enter or a click, so what looks like a button here is none. Not part of the public API.
 */
@Component({
  selector: 'wj-grid-group-gap',
  templateUrl: './wj-grid-group-gap.html',
  styleUrl: './wj-grid-group-gap.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridGroupGap {
  /** What goes on; `null` while there is only something to press. */
  readonly text = input.required<string | null>();
  /** `null` while there is nothing to press. */
  readonly button = input.required<string | null>();
}
