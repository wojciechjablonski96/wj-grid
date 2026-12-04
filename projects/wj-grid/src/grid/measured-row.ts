import { Directive, ElementRef, effect, inject, input } from '@angular/core';

/** Where a rendered data row reports itself, to be measured (#268, D6). */
export interface RowRegistry {
  register(element: Element, key: unknown): void;
  unregister(element: Element): void;
}

/**
 * Registers a rendered data row with the grid's row measure, by its key, while it is rendered
 * (#268, D6). Internal: the grid puts it on its own rows.
 */
@Directive({ selector: '[wjMeasuredRow]' })
export class MeasuredRow {
  readonly registry = input.required<RowRegistry>({ alias: 'wjMeasuredRow' });
  readonly key = input.required<unknown>({ alias: 'wjMeasuredRowKey' });

  private readonly element: Element = inject<ElementRef<Element>>(ElementRef).nativeElement;

  constructor() {
    effect((onCleanup) => {
      const registry = this.registry();
      registry.register(this.element, this.key());
      onCleanup(() => registry.unregister(this.element));
    });
  }
}
