import { Directive, Signal, TemplateRef, inject, input } from '@angular/core';
import type { WjGridCardContext } from '../../core/angular/wj-grid-card';

/**
 * Marks the template that draws one card, declared inside `<wj-grid>` (#328, D4):
 * `<ng-template [wjGridCard]="rows()" let-row let-text="text">…</ng-template>`.
 *
 * The rows are optional and only read by the compiler, which then knows the type of `let-row`: a
 * misspelt field is a build error. Without them (`<ng-template wjGridCard …>`) the row is `any`.
 */
@Directive({ selector: 'ng-template[wjGridCard]' })
export class WjGridCard<T> {
  /** The rows given to the grid, for the type of the template's row; never read. */
  readonly rows = input<readonly T[] | Signal<readonly T[]> | ''>('', { alias: 'wjGridCard' });

  /** The template, for the grid. @internal */
  readonly template = inject<TemplateRef<WjGridCardContext<T>>>(TemplateRef);

  /** Types the template's variables for the compiler; it checks nothing at run time. */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the signature is all Angular reads
  static ngTemplateContextGuard<T>(_: WjGridCard<T>, ctx: unknown): ctx is WjGridCardContext<T> {
    return true;
  }
}
