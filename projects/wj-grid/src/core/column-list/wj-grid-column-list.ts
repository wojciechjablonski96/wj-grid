import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
  output,
} from '@angular/core';
import type { WjGridTexts } from '../i18n/wj-grid-texts';
import { domIdPart } from '../logic/dom-id';
import type { ChooserDirection, ChooserGroupRow, ChooserItem, ChooserRow } from './chooser-item';

/**
 * Every declared column of a grid, with a checkbox to show or hide it and, with `moves`, buttons to
 * move it one place. A group row with its own checkbox heads each run of a group's columns, in a
 * nested list (#450). The column chooser and the side panel (#292) draw it, and say what scrolls;
 * it only reports what the user asked for. Not part of the public API.
 *
 * Disabled controls use `aria-disabled` and stay focusable: a move that makes a button inert at
 * an edge keeps the focus on it.
 */
@Component({
  selector: 'wj-grid-column-list',
  templateUrl: './wj-grid-column-list.html',
  styleUrl: './wj-grid-column-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
})
export class WjGridColumnList {
  readonly items = input.required<readonly ChooserItem[]>();
  /** Rows have Move up and Move down (the grid's `reorderColumns`). */
  readonly moves = input(false);
  readonly texts = input.required<WjGridTexts>();
  /** The id prefix of the list's parts: two lists of one grid may be on the page. */
  readonly idPrefix = input.required<string>();

  readonly toggleColumn = output<{ id: string; visible: boolean }>();
  readonly toggleGroup = output<{ groupId: string; visible: boolean }>();
  readonly moveColumn = output<{ id: string; direction: ChooserDirection }>();
  readonly moveGroup = output<{ groupId: string; originId: string; direction: ChooserDirection }>();

  private readonly list = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  protected readonly directions: readonly ChooserDirection[] = ['up', 'down'];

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
    this.focusAfterRender(
      () => this.list.querySelector(`[data-row="${CSS.escape(row.id)}"]`),
      direction,
    );
  }

  private onGroupMove(group: ChooserGroupRow, direction: ChooserDirection): void {
    if (!group[direction].possible) {
      return;
    }
    const { groupId, originId } = group;
    this.moveGroup.emit({ groupId, originId, direction });
    // D9: the group row of the run now holding the origin column, merged runs included.
    this.focusAfterRender(() => {
      const groups = this.list.querySelectorAll(`[data-group-id="${CSS.escape(groupId)}"]`);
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
}
