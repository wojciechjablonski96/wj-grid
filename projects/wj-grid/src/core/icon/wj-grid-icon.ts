import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { DOTTED_ICONS, ICON_PATHS, type IconName, MIRRORED_ICONS } from '../logic/icon-paths';

/**
 * One icon of the grid's set (#856), in the colour of the text around it. It is decoration: the
 * control that shows it has the name. Not part of the public API.
 */
@Component({
  selector: 'wj-grid-icon',
  templateUrl: './wj-grid-icon.html',
  styleUrl: './wj-grid-icon.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
})
export class WjGridIcon {
  readonly name = input.required<IconName>();

  protected readonly path = computed(() => ICON_PATHS[this.name()]);
  protected readonly isMirrored = computed(() => MIRRORED_ICONS.has(this.name()));
  protected readonly isDotted = computed(() => DOTTED_ICONS.has(this.name()));
}
