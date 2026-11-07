import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * The data grid. Placeholder: the model, rendering and keyboard behaviour arrive with the phase 1
 * issues of the roadmap (docs/analysis/10-wj-grid.md).
 */
@Component({
  selector: 'wj-grid',
  templateUrl: './wj-grid.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGrid {}
