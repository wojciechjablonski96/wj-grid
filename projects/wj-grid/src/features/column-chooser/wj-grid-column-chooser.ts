import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

import { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import { domIdPart } from '../../core/logic/dom-id';

/** One declared column in the chooser's list, in the grid's effective order. */
export interface ChooserRow {
  readonly id: string;
  readonly header: string;
  /**
   * Shown, or would be shown: the user's choice, or the declared visibility. A column its group's
   * state hides reads unchecked (#450, D5).
   */
  readonly checked: boolean;
  /** What the box does: see {@link ChooserBoxAction}. */
  readonly boxAction: ChooserBoxAction;
  /**
   * Why the row reads as it does: `hideBelow` hides it, its group's state hides it (#264), or it
   * cannot be hidden.
   */
  readonly reason: 'cannot-hide' | 'space' | 'collapsed' | null;
  /** The physical edge the column sticks to, when it is pinned. */
  readonly pinned: 'left' | 'right' | null;
  /** The column's filter in words, or null (#273, D4). */
  readonly filter: string | null;
  /** 1-based place in the list, and the list's length. */
  readonly position: number;
  readonly count: number;
  /**
   * Whether Move up and Move down can go one place: moves stay inside the column's pin side and
   * never split or enter a kept group (#447).
   */
  readonly up: ChooserStep;
  readonly down: ChooserStep;
}

/**
 * What a column's box does (#450, D5): `toggle` shows or hides the column, `reveal` shows a column
 * its group's state hides by opening or closing the group, `none` nothing (it cannot be hidden).
 */
export type ChooserBoxAction = 'toggle' | 'reveal' | 'none';

/** The row above a run of a group's adjacent columns in the chooser's list (#450, D1). */
export interface ChooserGroupRow {
  /** Unique in the list: the group and the run's first column. */
  readonly key: string;
  readonly groupId: string;
  readonly originId: string;
  readonly header: string;
  /** 0 for a top-level group. */
  readonly depth: number;
  /** Over the group's counted members, all runs included (D4); the same on each of its rows. */
  readonly state: 'checked' | 'unchecked' | 'mixed';
  /** The group has a member its box shows and hides (D4). */
  readonly canToggle: boolean;
  /** Whether Move up and Move down can move the run one place as a block (D6). */
  readonly up: ChooserStep;
  readonly down: ChooserStep;
}

/** An entry of the chooser's list: a column, or a group row with its run. */
export type ChooserItem =
  | { readonly kind: 'column'; readonly row: ChooserRow }
  | {
      readonly kind: 'group';
      readonly row: ChooserGroupRow;
      readonly children: readonly ChooserItem[];
    };

/** One move button of a row. */
export interface ChooserStep {
  /** There is a legal place in that direction. */
  readonly possible: boolean;
  /** The header of the kept group that stops the move, or null (the side's edge stops it). */
  readonly keptIn: string | null;
}

export type ChooserDirection = 'up' | 'down';

/** A text for the chooser's live region; a new `seq` reads the same text again. */
export interface ChooserAnnouncement {
  readonly text: string;
  readonly seq: number;
}

/**
 * The column chooser: a modal dialog
 * listing every declared column, with a checkbox to show or hide it and, with `moves`, buttons to
 * move it one place. A group row with its own checkbox heads each run of a group's columns, in a
 * nested list (#450). The grid renders it only while open and owns every write; the chooser only
 * reports what the user asked for. Not part of the public API.
 *
 * Disabled controls use `aria-disabled` and stay focusable: a move that makes a button inert at
 * an edge keeps the focus on it.
 */
@Component({
  selector: 'wj-grid-column-chooser',
  templateUrl: './wj-grid-column-chooser.html',
  styleUrl: './wj-grid-column-chooser.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
})
export class WjGridColumnChooser {
  readonly items = input.required<readonly ChooserItem[]>();
  /** Rows have Move up and Move down (the grid's `reorderColumns`). */
  readonly moves = input(false);
  /** Order or visibility differ from the declared ones. */
  readonly canReset = input(false);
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

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly injector = inject(Injector);

  constructor() {
    afterNextRender(() => {
      const dialog = this.dialog().nativeElement;
      dialog.showModal();
      const first = Array.from(dialog.querySelectorAll<HTMLElement>('input, button')).find(
        (control) => control.getAttribute('aria-disabled') !== 'true',
      );
      first?.focus();
    });
  }

  protected readonly directions: readonly ChooserDirection[] = ['up', 'down'];

  protected readonly titleId = computed(() => `${this.idPrefix()}-chooser-title`);

  /** The items of a nested list, typed again after the template context. */
  protected itemsOf(items: readonly ChooserItem[]): readonly ChooserItem[] {
    return items;
  }

  protected trackItem(item: ChooserItem): string {
    return item.kind === 'column' ? `column:${item.row.id}` : `group:${item.row.key}`;
  }

  /** The id of a group row's reason, by its place in the list: never a column or group id. */
  protected groupReasonId(path: string): string {
    return `${this.idPrefix()}-chooser-group-${path}-reason`;
  }

  protected onGroupToggle(event: Event, row: ChooserGroupRow): void {
    const box = event.target as HTMLInputElement;
    if (row.canToggle) {
      this.toggleGroup.emit({ groupId: row.groupId, visible: box.checked });
    }
  }

  /** A group with nothing to show or hide keeps its box as it is. */
  protected onGroupBoxClick(event: Event, row: ChooserGroupRow): void {
    if (!row.canToggle) {
      event.preventDefault();
    }
  }

  protected reasonId(row: ChooserRow): string {
    return `${this.idPrefix()}-chooser-${domIdPart(row.id)}-reason`;
  }

  /** The texts under the row's name: why it reads as it does, its pinned side, its filter. */
  protected notes(row: ChooserRow): string[] {
    const texts = this.texts();
    const notes: string[] = [];
    if (row.reason === 'space') {
      notes.push(texts.chooserHiddenForSpace);
    } else if (row.reason === 'collapsed') {
      notes.push(texts.chooserHiddenByCollapse);
    } else if (row.reason === 'cannot-hide') {
      notes.push(texts.chooserCannotHide);
    }
    if (row.pinned === 'left') {
      notes.push(texts.chooserPinnedLeft);
    } else if (row.pinned === 'right') {
      notes.push(texts.chooserPinnedRight);
    }
    if (row.filter !== null) {
      notes.push(texts.filtered(row.filter));
    }
    return notes;
  }

  protected onToggle(event: Event, row: ChooserRow): void {
    const box = event.target as HTMLInputElement;
    if (row.boxAction === 'none') {
      return;
    }
    this.toggleColumn.emit({ id: row.id, visible: box.checked });
  }

  /** A row that cannot change keeps its box checked: the click does nothing. */
  protected onBoxClick(event: Event, row: ChooserRow): void {
    if (row.boxAction === 'none') {
      event.preventDefault();
    }
  }

  /** The id base of a column row's move texts. */
  protected columnBase(row: ChooserRow): string {
    return `${this.idPrefix()}-chooser-${domIdPart(row.id)}`;
  }

  /** The id base of a group row's move texts, by its place in the list: never a group id. */
  protected groupBase(path: string): string {
    return `${this.idPrefix()}-chooser-group-${path}`;
  }

  /** The row of an item, typed again after the template context. */
  protected rowOf(item: ChooserItem): ChooserRow | ChooserGroupRow {
    return item.row;
  }

  protected onStep(item: ChooserItem, direction: ChooserDirection): void {
    if (item.kind === 'column') {
      this.onMove(item.row, direction);
    } else {
      this.onGroupMove(item.row, direction);
    }
  }

  private onMove(row: ChooserRow, direction: ChooserDirection): void {
    if (!row[direction].possible) {
      return;
    }
    this.moveColumn.emit({ id: row.id, direction });
    // The row moves in the DOM; its same button takes the focus back once rendered.
    this.focusAfterRender(() => {
      const dialog = this.dialog().nativeElement;
      return dialog.querySelector(`[data-row="${CSS.escape(row.id)}"]`);
    }, direction);
  }

  private onGroupMove(group: ChooserGroupRow, direction: ChooserDirection): void {
    if (!group[direction].possible) {
      return;
    }
    const { groupId, originId } = group;
    this.moveGroup.emit({ groupId, originId, direction });
    // D9: the group row of the run now holding the origin column, merged runs included.
    this.focusAfterRender(() => {
      const dialog = this.dialog().nativeElement;
      const groups = dialog.querySelectorAll(`[data-group-id="${CSS.escape(groupId)}"]`);
      const origin = `[data-row="${CSS.escape(originId)}"]`;
      const run = Array.from(groups).find((entry) => entry.querySelector(origin));
      return run?.querySelector(':scope > .group-row') ?? null;
    }, direction);
  }

  /** Once rendered, focuses the `direction` move button inside the element `rowOf` finds. */
  private focusAfterRender(rowOf: () => Element | null, direction: ChooserDirection): void {
    afterNextRender(
      () => rowOf()?.querySelector<HTMLElement>(`[data-move="${direction}"]`)?.focus(),
      { injector: this.injector },
    );
  }

  protected onReset(): void {
    if (this.canReset()) {
      this.resetColumns.emit();
    }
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
