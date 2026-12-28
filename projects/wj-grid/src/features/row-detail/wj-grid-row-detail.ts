import { Directive, Signal, TemplateRef, inject, input } from '@angular/core';
import type { WjGridRowDetailContext } from '../../core/model/wj-grid-row-detail';

/**
 * Marks the template shown under a row while the user has it open, declared inside `<wj-grid>`
 * (#287): `<ng-template [wjGridRowDetail]="rows()" let-row>…</ng-template>`. The grid needs `rowId`.
 *
 * It may hold any content, as tall as it likes. It is made when it is first shown, and again when its
 * row comes back from another page or from far out of view: what must last belongs to the app.
 *
 * The rows are optional and only read by the compiler, which then knows the type of `let-row`: a
 * misspelt field is a build error. Without them (`<ng-template wjGridRowDetail …>`) the row is `any`.
 */
@Directive({ selector: 'ng-template[wjGridRowDetail]' })
export class WjGridRowDetail<T> {
  /** The rows given to the grid, for the type of the template's row; never read. */
  readonly rows = input<readonly T[] | Signal<readonly T[]> | ''>('', { alias: 'wjGridRowDetail' });

  /** The template, for the grid. @internal */
  readonly template = inject<TemplateRef<WjGridRowDetailContext<T>>>(TemplateRef);

  /** Types the template's variables for the compiler; it checks nothing at run time. */
  static ngTemplateContextGuard<T>(
    /* eslint-disable @typescript-eslint/no-unused-vars -- the signature is all Angular reads */
    _: WjGridRowDetail<T>,
    ctx: unknown,
    /* eslint-enable @typescript-eslint/no-unused-vars */
  ): ctx is WjGridRowDetailContext<T> {
    return true;
  }
}
