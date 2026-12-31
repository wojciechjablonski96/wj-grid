import { DestroyRef, Injector, afterNextRender, inject, signal } from '@angular/core';
import { focusedFrom } from '../logic/shadow-root';

/** What a dialog with a form has of its own. */
export interface FormDialogParts {
  dialog(): HTMLDialogElement;
  /** Where it says that the changes are not saved. */
  status(): HTMLElement;
  /** Something is written that would be lost. */
  isChanged(): boolean;
  /** Takes the focus when what had it before the dialog is gone. */
  focusCell(): void;
}

/**
 * A native modal dialog whose changes can be lost (#892, D8; #886, D12): Escape asks once, and the
 * focus goes back where it was, also when the dialog is destroyed open. Made while a component is.
 */
export class FormDialog {
  /** Escape was pressed on changes that are not saved: the next one discards them. */
  readonly isWarned = signal(false);

  private readonly injector = inject(Injector);
  /** What had the focus before the dialog, until it has it again. */
  private focusedBefore: HTMLElement | null = null;

  constructor(private readonly parts: FormDialogParts) {
    inject(DestroyRef).onDestroy(() => this.leave());
  }

  show(): void {
    const dialog = this.parts.dialog();
    this.focusedBefore = focusedFrom(dialog) as HTMLElement | null;
    dialog.showModal();
  }

  close(): void {
    this.parts.dialog().close();
    this.giveFocusBack();
  }

  /** The browser does it too, but not to an element that is gone, nor for a removed dialog. */
  giveFocusBack(): void {
    const before = this.focusedBefore;
    this.focusedBefore = null;
    if (before?.isConnected) {
      before.focus({ preventScroll: true });
    } else if (before) {
      this.parts.focusCell();
    }
  }

  /** Escape is for the dialog, natively; kept from an app's own Escape around the grid. */
  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.stopPropagation();
    }
  }

  /** Escape, or the Back gesture of a phone. */
  onCancel(event: Event): void {
    if (this.parts.isChanged() && !this.isWarned()) {
      event.preventDefault();
      this.isWarned.set(true);
      // With large text on a phone it is below what is seen.
      const showStatus = () => this.parts.status().scrollIntoView({ block: 'nearest' });
      afterNextRender(showStatus, { injector: this.injector });
    }
  }

  /** The dialog goes while it is open: nothing around it takes the focus before it is closed. */
  private leave(): void {
    if (this.focusedBefore) {
      this.close();
    }
  }
}
