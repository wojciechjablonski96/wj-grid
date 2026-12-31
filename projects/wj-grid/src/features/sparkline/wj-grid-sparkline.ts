import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { WjGridIntl } from '../../core/angular/wj-grid-intl';
import { sparklinePaths } from '../../core/logic/sparkline';
import { wjGridSparklineText } from '../../core/logic/sparkline-text';
import type { WjGridSparklineType } from '../../core/model/wj-grid-sparkline';

/**
 * A small chart of a series of numbers (#890), for the `cell` template of a column:
 *
 * ```html
 * <ng-template #trend let-value><wj-grid-sparkline [values]="value" /></ng-template>
 * ```
 *
 * It fills the width of its cell and has no axes. Its words, how many numbers there are with the
 * first, the last, the lowest and the highest, are its label and what the tooltip of the grid shows.
 * Copies and files have them with `wjGridSparklineText` as the `format` of the column. It also works
 * outside a grid.
 */
@Component({
  selector: 'wj-grid-sparkline',
  templateUrl: './wj-grid-sparkline.html',
  styleUrl: './wj-grid-sparkline.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.role]': 'words() ? "img" : null',
    '[attr.aria-label]': 'words() || null',
    '[attr.aria-hidden]': 'words() ? null : "true"',
  },
})
export class WjGridSparkline {
  /**
   * The numbers, in the order of time. A `null` or `undefined` keeps its place and is drawn as a gap,
   * never as zero. Give another list when the numbers change: one changed in place is not seen.
   */
  readonly values = input.required<readonly (number | null | undefined)[] | null | undefined>();

  /** A `line` (the default), an `area`, which is a line filled down to zero, or `columns`. */
  readonly type = input<WjGridSparklineType>('line');

  /**
   * The low end of the scale; by default the lowest number of the series, so each row has a scale of
   * its own. To compare the rows give all of them the same `min` and `max`. An area and columns
   * always have zero in their scale.
   */
  readonly min = input<number>();

  /** The high end of the scale; by default the highest number of the series. */
  readonly max = input<number>();

  /** The words of the drawing, in place of the default ones. Without words it is decoration. */
  readonly text = input<string>();

  private readonly defaultWords = wjGridSparklineText(inject(WjGridIntl));

  /** @internal */
  protected readonly words = computed(() => this.text() ?? this.defaultWords(this.values()));

  /** @internal */
  protected readonly paths = computed(() =>
    sparklinePaths(this.values(), { type: this.type(), min: this.min(), max: this.max() }),
  );
}
