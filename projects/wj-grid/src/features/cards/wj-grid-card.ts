import { Directive, TemplateRef, inject } from '@angular/core';
import type { WjGridCardContext } from '../../core/model/wj-grid-card';

/**
 * Marks the template that draws one card, declared inside `<wj-grid>` (#328, D4):
 * `<ng-template wjGridCard let-row let-text="text">…</ng-template>`.
 */
@Directive({ selector: 'ng-template[wjGridCard]' })
export class WjGridCard<T> {
  readonly template = inject<TemplateRef<WjGridCardContext<T>>>(TemplateRef);

  /** Types the template's variables for the compiler; it checks nothing at run time. */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the signature is all Angular reads
  static ngTemplateContextGuard<T>(_: WjGridCard<T>, ctx: unknown): ctx is WjGridCardContext<T> {
    return true;
  }
}
