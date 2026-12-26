import {
  Directive,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
  signal,
} from '@angular/core';
import { ENCLOSING_DETAIL, type EnclosingDetail } from '../../core/contracts/enclosing-detail';
import { hasControls } from '../../core/logic/grid-widgets';

/**
 * The cell of an open detail (#287, D6). Its name says which row it is of; without a control inside
 * it is also described by its content, which a screen reader would not read otherwise. A grid of the
 * app inside it finds it by `ENCLOSING_DETAIL`, from the injector given to the template (D8).
 */
@Directive({
  selector: '[wjRowDetailCell]',
  exportAs: 'wjRowDetailCell',
  providers: [{ provide: ENCLOSING_DETAIL, useExisting: RowDetailCell }],
  host: {
    '[attr.aria-describedby]': 'isTextOnly() ? contentId() : null',
    '(focus)': 'lookInside()',
  },
})
export class RowDetailCell implements EnclosingDetail {
  /** The id of the element with the content of the app. */
  readonly contentId = input.required<string>({ alias: 'wjRowDetailCell' });

  /** The user went into the detail. */
  readonly isEntered = input.required<boolean>();

  /** For the template of the app; it lives as long as the cell. */
  readonly injector = inject(Injector);

  protected readonly isTextOnly = signal(false);

  readonly cell: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    afterNextRender(() => this.lookInside());
  }

  protected lookInside(): void {
    this.isTextOnly.set(!hasControls(this.cell));
  }
}
