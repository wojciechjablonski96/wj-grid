import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  type OnInit,
  afterEveryRender,
  inject,
  input,
  viewChild,
} from '@angular/core';
import type { TextPart } from '../../core/logic/formula-insertion';
import { showUnder, whenPageMoves } from '../../core/services/editing-popover';
import type { FormulaControl, FormulaField } from './formula-field';

/**
 * Draws a `FormulaField` on the cell that is edited: the text, and the line under it (#887, D15).
 * The grid puts it in the cell, and hears its keys. Not part of the public API.
 */
@Component({
  selector: 'wj-grid-formula-field',
  templateUrl: './wj-grid-formula-field.html',
  styleUrl: './wj-grid-formula-field.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridFormulaField implements FormulaControl, OnInit {
  readonly field = input.required<FormulaField>();
  /** The accessible name. */
  readonly label = input.required<string>();
  readonly lineId = input.required<string>();
  readonly rtl = input(false);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly control = viewChild.required<ElementRef<HTMLTextAreaElement>>('control');
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');

  constructor() {
    // Also after a render that moved the row, which closes a popover.
    afterEveryRender(() => this.showPanel());
    whenPageMoves(this.host, () => this.showPanel());
  }

  ngOnInit(): void {
    this.field().attach(this);
  }

  focus(marksAll: boolean): void {
    this.showPanel();
    const control = this.control().nativeElement;
    control.focus({ preventScroll: true });
    if (marksAll) {
      control.select();
    }
  }

  select(start: number, end: number): void {
    this.control().nativeElement.setSelectionRange(start, end);
  }

  selected(): TextPart {
    const { selectionStart, selectionEnd } = this.control().nativeElement;
    return { start: selectionStart, end: selectionEnd };
  }

  replace(piece: string, { start, end }: TextPart): string {
    const control = this.control().nativeElement;
    control.setSelectionRange(start, end);
    const isWritten = this.typeIn(control, piece);
    if (!isWritten) {
      control.setRangeText(piece, start, end, 'end');
    }
    return control.value;
  }

  protected onInput(event: Event): void {
    this.field().onInput(this.control().nativeElement.value, (event as InputEvent).isComposing);
  }

  /**
   * Writes over what is selected, as typing does: after `setRangeText` Ctrl+Z would do nothing, and
   * no other call keeps it. It writes where the focus is.
   */
  private typeIn(control: HTMLTextAreaElement, piece: string): boolean {
    return (
      control.matches(':focus') && control.ownerDocument.execCommand('insertText', false, piece)
    );
  }

  private showPanel(): void {
    const panel = this.panel().nativeElement;
    showUnder(this.host, panel, this.control().nativeElement, this.rtl());
  }
}
