import { Directive, Signal, TemplateRef, inject, input } from '@angular/core';
import type { WjGridFullWidthRowContext } from '../../core/model/wj-grid-full-width-row';

/**
 * Marks the template of the rows that are one cell as wide as the grid, declared inside `<wj-grid>`
 * (#288): `<ng-template [wjGridFullWidthRow]="rows()" let-row>…</ng-template>`. The `isFullWidthRow`
 * input says which rows those are.
 *
 * The row has the height of the others: give it more with `rowMinHeight`, or let the rows be sized by
 * their content with a column that wraps.
 *
 * The rows are optional and only read by the compiler, which then knows the type of `let-row`: a
 * misspelt field is a build error. Without them (`<ng-template wjGridFullWidthRow …>`) it is `any`.
 */
@Directive({ selector: 'ng-template[wjGridFullWidthRow]' })
export class WjGridFullWidthRow<T> {
  /** The rows given to the grid, for the type of the template's row; never read. */
  readonly rows = input<readonly T[] | Signal<readonly T[]> | ''>('', {
    alias: 'wjGridFullWidthRow',
  });

  /** The template, for the grid. @internal */
  readonly template = inject<TemplateRef<WjGridFullWidthRowContext<T>>>(TemplateRef);

  /** Types the template's variables for the compiler; it checks nothing at run time. */
  static ngTemplateContextGuard<T>(
    /* eslint-disable @typescript-eslint/no-unused-vars -- the signature is all Angular reads */
    _: WjGridFullWidthRow<T>,
    ctx: unknown,
    /* eslint-enable @typescript-eslint/no-unused-vars */
  ): ctx is WjGridFullWidthRowContext<T> {
    return true;
  }
}
