import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterEveryRender,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import type { EditorField } from '../../core/contracts/cell-editing-port';
import { FIRST_DAY, type FieldEditor } from '../../core/logic/cell-editor';
import { showOver, whenPageMoves } from '../../core/services/editing-popover';
import { WjGridCellMessage } from './wj-grid-cell-message';

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/**
 * The built-in control of the cell that is edited (#279): it lies over the content of the cell, so
 * the row keeps its height. `CellEditing` hears its keys and decides what becomes of its text. Not
 * part of the public API.
 */
@Component({
  selector: 'wj-grid-cell-editor',
  imports: [WjGridCellMessage],
  templateUrl: './wj-grid-cell-editor.html',
  styleUrl: './wj-grid-cell-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridCellEditor implements EditorField {
  readonly editor = input.required<FieldEditor>();
  /** The accessible name. */
  readonly label = input.required<string>();
  /** The text of the cell, for a value that no option has. */
  readonly shown = input('');
  /** The field starts empty: what is typed takes the place of the value. */
  readonly isTyped = input(false);
  /** Why the value cannot be kept, or what is wrong with it from the start. */
  readonly error = input<string | null>(null);
  readonly errorId = input.required<string>();
  readonly rtl = input(false);

  /** The user changed what the control has. */
  readonly typed = output();

  protected readonly firstDay = FIRST_DAY;

  protected readonly start = computed(() => (this.isTyped() ? '' : this.editor().start));

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly control = viewChild.required<ElementRef<Control>>('control');
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  protected readonly panelElement = computed(() => this.panel()?.nativeElement);

  /** Some text was written since typing opened the field; one that is still composed is not yet. */
  private isWritten = false;

  constructor() {
    // Also after a render that moved the row, which closes a popover.
    afterEveryRender(() => this.showPanel());
    whenPageMoves(this.host, () => this.showPanel());
  }

  focus(marksAll: boolean): void {
    this.showPanel();
    const control = this.control().nativeElement;
    control.focus({ preventScroll: true });
    if (marksAll && 'select' in control) {
      control.select();
    }
  }

  text(): string | null | undefined {
    const control = this.control().nativeElement;
    if (control instanceof HTMLInputElement && control.type === 'checkbox') {
      return control.indeterminate ? '' : String(control.checked);
    }
    if (this.isTyped() && !this.isWritten && control.value === '') {
      return undefined;
    }
    return control.validity.badInput ? null : control.value;
  }

  select(start: number, end: number): void {
    const control = this.control().nativeElement;
    if ('setSelectionRange' in control) {
      control.setSelectionRange(start, end);
    }
  }

  protected onInput(event: Event): void {
    // A composition can still be cancelled, and leaves nothing then.
    if (!(event as InputEvent).isComposing) {
      this.noteWritten();
    }
    this.typed.emit();
  }

  /** Called when a composition ends too: not every browser sends an `input` after it. */
  protected noteWritten(): void {
    this.isWritten ||= this.control().nativeElement.value !== '';
  }

  /** The large text lies on the cell, not under it. */
  private showPanel(): void {
    const panel = this.panel()?.nativeElement;
    if (panel) {
      showOver(this.host, panel, this.control().nativeElement, this.rtl());
    }
  }
}
