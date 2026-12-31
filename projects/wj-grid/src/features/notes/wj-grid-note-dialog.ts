import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  input,
  output,
  viewChild,
} from '@angular/core';
import type { NotesPort } from '../../core/contracts/notes-port';
import { isComposingKey, isCtrlOrMeta } from '../../core/logic/key-modifiers';
import type { WjGridNotePlace } from '../../core/model/wj-grid-note';
import { FormDialog } from '../../core/services/form-dialog';

/** A note that is read or written, as it was when the dialog opened. */
export interface OpenNote {
  readonly place: WjGridNotePlace;
  /** The name of the cell. */
  readonly name: string;
  /** As the app gave it; `null` for a new note. */
  readonly text: string | null;
  /** Empty without one. */
  readonly byline: string;
  readonly canEdit: boolean;
}

let nextDialogId = 0;

/**
 * The dialog of a note (#892, D8), modal from the moment it is rendered. `WjGridNotes` renders one
 * for each note it opens, and drops it when it ends. Not part of the public API.
 */
@Component({
  selector: 'wj-grid-note-dialog',
  templateUrl: './wj-grid-note-dialog.html',
  styleUrl: './wj-grid-note-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridNoteDialog {
  readonly port = input.required<Pick<NotesPort, 'intl' | 'focusCell'>>();
  readonly note = input.required<OpenNote>();

  /** The new text, or `null` to delete the note; only for a change, once the dialog is closed. */
  readonly saved = output<string | null>();
  /** The dialog closed, and nothing changes. */
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly field = viewChild.required<ElementRef<HTMLTextAreaElement>>('field');
  private readonly status = viewChild.required<ElementRef<HTMLElement>>('status');

  protected readonly id = `wj-grid-note-${nextDialogId++}`;
  protected readonly texts = computed(() => this.port().intl.texts());
  protected readonly form = new FormDialog({
    dialog: () => this.dialog().nativeElement,
    status: () => this.status().nativeElement,
    isChanged: () => this.written() !== this.textAtStart,
    focusCell: () => this.port().focusCell(),
  });

  /** What the field had at the start: the browser writes line breaks its own way. */
  private textAtStart = '';

  constructor() {
    afterNextRender(() => this.show());
  }

  protected onFieldKeydown(event: KeyboardEvent): void {
    const isSave = event.key === 'Enter' && isCtrlOrMeta(event) && !isComposingKey(event);
    if (isSave && this.note().canEdit) {
      event.preventDefault();
      this.save();
    }
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    // The app may have the component in a form of its own, which is not submitted.
    event.stopPropagation();
    this.save();
  }

  protected delete(): void {
    this.form.close();
    this.saved.emit(null);
  }

  protected cancel(): void {
    this.form.close();
    this.closed.emit();
  }

  /** The browser closed the dialog. */
  protected onClose(): void {
    this.form.giveFocusBack();
    this.closed.emit();
  }

  private save(): void {
    const text = this.written();
    if (text === this.textAtStart) {
      this.cancel();
      return;
    }
    this.form.close();
    this.saved.emit(text === '' ? null : text);
  }

  private show(): void {
    const field = this.field().nativeElement;
    this.form.show();
    this.textAtStart = this.written();
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }

  private written(): string {
    return this.field().nativeElement.value.trim();
  }
}
