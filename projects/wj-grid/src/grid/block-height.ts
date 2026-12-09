import { DestroyRef, Directive, ElementRef, afterNextRender, inject, output } from '@angular/core';

/**
 * Reports the height of its element in px, its border box, each time it changes (#270, § 6): a
 * pinned rowgroup grows when a row wraps, or the root font size changes. Internal: the grid puts
 * it on its pinned rowgroups.
 */
@Directive({ selector: '[wjBlockHeight]' })
export class BlockHeight {
  readonly wjBlockHeight = output<number>();

  private readonly element: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') {
        return;
      }
      const observer = new ResizeObserver(([entry]) =>
        this.wjBlockHeight.emit(entry.borderBoxSize?.[0]?.blockSize ?? this.element.offsetHeight),
      );
      observer.observe(this.element);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}
