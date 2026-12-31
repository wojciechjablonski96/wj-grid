import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import type { ChooserDirection, ChooserItem } from '../../core/column-list/chooser-item';
import type { ColumnListDrag } from '../../core/column-list/column-list-drag';
import { WjGridColumnList } from '../../core/column-list/wj-grid-column-list';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';

export type {
  ChooserBoxAction,
  ChooserDirection,
  ChooserGroupRow,
  ChooserItem,
  ChooserRow,
  ChooserStep,
} from '../../core/column-list/chooser-item';

/** A text for the chooser's live region; a new `seq` reads the same text again. */
export interface ChooserAnnouncement {
  readonly text: string;
  readonly seq: number;
}

/**
 * The column chooser: a modal dialog with the list of every declared column. The grid renders it
 * only while open and owns every write; the chooser only reports what the user asked for. Not part
 * of the public API.
 */
@Component({
  selector: 'wj-grid-column-chooser',
  templateUrl: './wj-grid-column-chooser.html',
  styleUrl: './wj-grid-column-chooser.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WjGridColumnList],
})
export class WjGridColumnChooser {
  readonly items = input.required<readonly ChooserItem[]>();
  /** Rows have Move up and Move down (the grid's `reorderColumns`). */
  readonly moves = input(false);
  /** Says where a row can be dragged, and moves it (#858). */
  readonly drag = input<ColumnListDrag | null>(null);
  /** Order or visibility differ from the declared ones. */
  readonly canReset = input(false);
  /** There is something to choose; without it the dialog closes, as in a pivot (#888, D15). */
  readonly isAvailable = input(true);
  readonly announcement = input<ChooserAnnouncement | null>(null);
  readonly texts = input.required<WjGridTexts>();
  /** The id prefix of the dialog's parts, unique per grid. */
  readonly idPrefix = input.required<string>();

  readonly toggleColumn = output<{ id: string; visible: boolean }>();
  readonly toggleGroup = output<{ groupId: string; visible: boolean }>();
  readonly moveColumn = output<{ id: string; direction: ChooserDirection }>();
  readonly moveGroup = output<{ groupId: string; originId: string; direction: ChooserDirection }>();
  readonly resetColumns = output<void>();
  /** The dialog closed (Escape or Done); the grid returns focus. */
  readonly closed = output<void>();

  /** Where the dialog stays while a row is dragged; `null` leaves it in the middle of the page. */
  protected readonly heldTop = signal<string | null>(null);

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    afterNextRender(() => {
      const dialog = this.dialog().nativeElement;
      dialog.showModal();
      const first = Array.from(dialog.querySelectorAll<HTMLElement>('input, button')).find(
        (control) => control.getAttribute('aria-disabled') !== 'true',
      );
      first?.focus();
    });
    // By the dialog itself, so that the focus goes back as after Escape.
    afterRenderEffect(() => {
      if (!this.isAvailable()) {
        this.close();
      }
    });
  }

  protected readonly titleId = computed(() => `${this.idPrefix()}-chooser-title`);

  protected onReset(): void {
    if (this.canReset()) {
      this.resetColumns.emit();
    }
  }

  /** The list may get higher during a drag, which would move a centred dialog (#858, D6). */
  protected onDragging(isDragging: boolean): void {
    const { marginBlockStart } = getComputedStyle(this.dialog().nativeElement);
    this.heldTop.set(isDragging ? marginBlockStart : null);
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  /** Escape closes the dialog (natively); kept from an app's own Escape around the grid. */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.stopPropagation();
    }
  }

  /** Repeated text gets a trailing no-break space on odd seqs, so it is read again. */
  protected readonly liveText = computed(() => {
    const announcement = this.announcement();
    if (!announcement) {
      return '';
    }
    return announcement.seq % 2 ? announcement.text + ' ' : announcement.text;
  });
}
