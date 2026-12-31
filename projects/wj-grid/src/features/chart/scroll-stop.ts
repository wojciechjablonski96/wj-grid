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
 * (#891, D15), or while it has the focus, which would be lost. What it has in it is in one element.
 */
@Directive({
  selector: '[wjScrollStop]',
  host: {
    '[attr.tabindex]': 'scrolls() ? 0 : null',
    '[attr.role]': 'scrolls() ? "group" : null',
    '[attr.aria-label]': 'scrolls() ? wjScrollStop() : null',
    '(blur)': 'look()',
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

  protected look(): void {
    const { scrollWidth, clientWidth, scrollHeight, clientHeight } = this.element;
    // Not `:focus`, which matches nothing while the window is not the one in use.
    const { activeElement } = this.element.getRootNode() as Document | ShadowRoot;
    const hasFocus = activeElement === this.element;
    this.scrolls.set(hasFocus || scrollWidth > clientWidth || scrollHeight > clientHeight);
  }
}
