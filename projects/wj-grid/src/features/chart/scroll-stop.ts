import {
  DestroyRef,
  Directive,
  ElementRef,
  afterNextRender,
  inject,
  input,
  signal,
} from '@angular/core';

/**
 * A box that scrolls is a stop of the keyboard, with a role and a name, and only while it scrolls
 * (#891, D15). What it has in it is in one element.
 */
@Directive({
  selector: '[wjScrollStop]',
  host: {
    '[attr.tabindex]': 'scrolls() ? 0 : null',
    '[attr.role]': 'scrolls() ? "group" : null',
    '[attr.aria-label]': 'scrolls() ? wjScrollStop() : null',
  },
})
export class ScrollStop {
  /** The name. */
  readonly wjScrollStop = input.required<string>();

  protected readonly scrolls = signal(false);

  private readonly element: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') {
        return;
      }
      const observer = new ResizeObserver(() => this.look());
      [this.element, ...this.element.children].forEach((element) => observer.observe(element));
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  private look(): void {
    const { scrollWidth, clientWidth, scrollHeight, clientHeight } = this.element;
    this.scrolls.set(scrollWidth > clientWidth || scrollHeight > clientHeight);
  }
}
