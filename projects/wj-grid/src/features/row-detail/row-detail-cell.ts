import { Directive, ElementRef, afterNextRender, inject, input, signal } from '@angular/core';
import { hasControls } from '../../core/logic/grid-widgets';

/**
 * The cell of an open detail (#287, D6). Its name says which row it is of; without a control inside
 * it is also described by its content, which a screen reader would not read otherwise.
 */
@Directive({
  selector: '[wjRowDetailCell]',
  host: {
    '[attr.aria-describedby]': 'isTextOnly() ? contentId() : null',
    '(focus)': 'lookInside()',
  },
})
export class RowDetailCell {
  /** The id of the element with the content of the app. */
  readonly contentId = input.required<string>({ alias: 'wjRowDetailCell' });

  protected readonly isTextOnly = signal(false);

  private readonly cell: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    afterNextRender(() => this.lookInside());
  }

  protected lookInside(): void {
    this.isTextOnly.set(!hasControls(this.cell));
  }
}
