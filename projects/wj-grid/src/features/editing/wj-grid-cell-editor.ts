import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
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
import { placeTooltip } from '../../core/logic/placement';

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/**
 * The built-in control of the cell that is edited (#279): it lies over the content of the cell, so
 * the row keeps its height. `CellEditing` hears its keys and decides what becomes of its text. Not
 * part of the public API.
 */
@Component({
  selector: 'wj-grid-cell-editor',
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
  /** Why the text cannot be kept. */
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
  private readonly message = viewChild<ElementRef<HTMLElement>>('message');

  /** Some text was in the field since typing opened it. */
  private isWritten = false;

  constructor() {
    // Also after a render that moved the row, which closes a popover.
    afterEveryRender(() => this.showPopovers());
    const page = this.host.ownerDocument;
    const place = (): void => this.placePopovers();
    page.addEventListener('scroll', place, { capture: true, passive: true });
    page.defaultView?.addEventListener('resize', place);
    inject(DestroyRef).onDestroy(() => {
      page.removeEventListener('scroll', place, { capture: true });
      page.defaultView?.removeEventListener('resize', place);
    });
  }

  focus(marksAll: boolean): void {
    this.showPopovers();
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
    if (this.isTyped() && !this.isWritten) {
      return undefined;
    }
    return control.validity.badInput ? null : control.value;
  }

  protected onInput(): void {
    // A cancelled composition leaves nothing.
    this.isWritten ||= this.control().nativeElement.value !== '';
    this.typed.emit();
  }

  private showPopovers(): void {
    const page = this.host.ownerDocument;
    for (const popover of this.popovers()) {
      if (!popover.matches(':popover-open')) {
        popover.showPopover();
      }
    }
    this.placePopovers();
    if (this.panel() && page.activeElement === page.body) {
      this.control().nativeElement.focus({ preventScroll: true });
    }
  }

  private popovers(): HTMLElement[] {
    return [this.panel(), this.message()].flatMap((popover) => popover?.nativeElement ?? []);
  }

  private placePopovers(): void {
    const cell = this.host.getBoundingClientRect();
    const panel = this.panel()?.nativeElement;
    if (panel) {
      // On the cell, not under it.
      this.place(panel, { ...edgesOf(cell), bottom: cell.top });
    }
    const message = this.message()?.nativeElement;
    if (message) {
      this.place(message, edgesOf(panel?.getBoundingClientRect() ?? cell));
    }
  }

  private place(popover: HTMLElement, anchor: ReturnType<typeof edgesOf>): void {
    const page = popover.ownerDocument.documentElement;
    const { top, left } = placeTooltip(
      anchor,
      { width: popover.offsetWidth, height: popover.offsetHeight },
      { width: page.clientWidth, height: page.clientHeight },
      0,
      this.rtl(),
    );
    popover.style.top = `${top}px`;
    popover.style.left = `${left}px`;
  }
}

function edgesOf({ top, bottom, left, right }: DOMRect): {
  top: number;
  bottom: number;
  left: number;
  right: number;
} {
  return { top, bottom, left, right };
}
