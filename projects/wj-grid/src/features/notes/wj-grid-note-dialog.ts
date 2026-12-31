import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { NotesPort } from '../../core/contracts/notes-port';
import { isComposingKey, isCtrlOrMeta } from '../../core/logic/key-modifiers';
import { focusedFrom } from '../../core/logic/shadow-root';
import type { WjGridNotePlace } from '../../core/model/wj-grid-note';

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
  private readonly injector = inject(Injector);

  protected readonly id = `wj-grid-note-${nextDialogId++}`;
  protected readonly texts = computed(() => this.port().intl.texts());
  /** Escape was pressed on a text that is not saved: the next one discards it. */
  protected readonly isWarned = signal(false);

  /** What the field had at the start: the browser writes line breaks its own way. */
  private textAtStart = '';
  /** What had the focus before the dialog, until it has it again. */
  private focusedBefore: HTMLElement | null = null;

  constructor() {
    afterNextRender(() => this.show());
    inject(DestroyRef).onDestroy(() => this.leave());
  }

  protected onFieldKeydown(event: KeyboardEvent): void {
    const isSave = event.key === 'Enter' && isCtrlOrMeta(event) && !isComposingKey(event);
    if (isSave && this.note().canEdit) {
      event.preventDefault();
      this.save();
    }
  }

  /** Escape is for the dialog, natively; kept from an app's own Escape around the grid. */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.stopPropagation();
    }
  }

  /** Escape, or the Back gesture of a phone. */
  protected onCancel(event: Event): void {
    if (this.written() !== this.textAtStart && !this.isWarned()) {
      event.preventDefault();
      this.isWarned.set(true);
      // With large text on a phone it is below what is seen.
      const showStatus = () => this.status().nativeElement.scrollIntoView({ block: 'nearest' });
      afterNextRender(showStatus, { injector: this.injector });
    }
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    // The app may have the component in a form of its own, which is not submitted.
    event.stopPropagation();
    this.save();
  }

  protected delete(): void {
    this.close();
    this.saved.emit(null);
  }

  protected cancel(): void {
    this.close();
    this.closed.emit();
  }

  /** The browser closed the dialog. */
  protected onClose(): void {
    this.giveFocusBack();
    this.closed.emit();
  }

  private save(): void {
    const text = this.written();
    if (text === this.textAtStart) {
      this.cancel();
      return;
    }
    this.close();
    this.saved.emit(text === '' ? null : text);
  }

  private show(): void {
    const field = this.field().nativeElement;
    this.focusedBefore = focusedFrom(field) as HTMLElement | null;
    this.dialog().nativeElement.showModal();
    this.textAtStart = this.written();
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }

  /** The dialog goes while it is open: nothing around it takes the focus before it is closed. */
  private leave(): void {
    if (this.focusedBefore) {
      this.close();
    }
  }

  private written(): string {
    return this.field().nativeElement.value.trim();
  }

  private close(): void {
    this.dialog().nativeElement.close();
    this.giveFocusBack();
  }

  /** The browser does it too, but not to an element that is gone, nor for a removed dialog. */
  private giveFocusBack(): void {
    const before = this.focusedBefore;
    this.focusedBefore = null;
    if (before?.isConnected) {
      before.focus({ preventScroll: true });
    } else if (before) {
      this.port().focusCell();
    }
  }
}
