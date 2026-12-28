import { Directive, Signal, TemplateRef, inject, input } from '@angular/core';
import type { WjGridRowGroupLabelContext } from '../../core/model/wj-grid-row-group-label-context';

/**
 * Marks the template that draws the label of a group row, declared inside `<wj-grid>` (#285, D5):
 * `<ng-template [wjGridRowGroupLabel]="rows()" let-value let-count="count">…</ng-template>`.
 *
 * What it shows is the name of the group for a screen reader, so it needs the value in words. The
 * rows are optional and only read by the compiler, which then knows the type of `rows` in it.
 */
@Directive({ selector: 'ng-template[wjGridRowGroupLabel]' })
export class WjGridRowGroupLabel<T> {
  /** The rows given to the grid, for the type of the template's rows; never read. */
  readonly rows = input<readonly T[] | Signal<readonly T[]> | ''>('', {
    alias: 'wjGridRowGroupLabel',
  });

  /** The template, for the grid. @internal */
  readonly template = inject<TemplateRef<WjGridRowGroupLabelContext<T>>>(TemplateRef);

  /** Types the template's variables for the compiler; it checks nothing at run time. */
  /* eslint-disable @typescript-eslint/no-unused-vars -- the signature is all Angular reads */
  static ngTemplateContextGuard<T>(
    _: WjGridRowGroupLabel<T>,
    ctx: unknown,
  ): ctx is WjGridRowGroupLabelContext<T> {
    return true;
  }
  /* eslint-enable @typescript-eslint/no-unused-vars */
}
