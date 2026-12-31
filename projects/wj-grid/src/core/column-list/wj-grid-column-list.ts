import { NgTemplateOutlet } from '@angular/common';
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
  viewChild,
} from '@angular/core';
import type { WjGridTexts } from '../i18n/wj-grid-texts';
import { WjGridIcon } from '../icon/wj-grid-icon';
import type { MoveUnit } from '../logic/column-moves';
import { domIdPart } from '../logic/dom-id';
import type { ChooserDirection, ChooserGroupRow, ChooserItem, ChooserRow } from './chooser-item';
import type { ColumnListDrag } from './column-list-drag';
import { ListDrag } from './list-drag';
import { ListRows } from './list-rows';
import { itemKey, previewItems, unitItemKeys } from './preview-items';

const NO_KEYS: ReadonlySet<string> = new Set();

/**
 * Every declared column of a grid, with a checkbox to show or hide it and, with `moves`, buttons to
 * move it one place. A group row with its own checkbox heads each run of a group's columns, in a
 * nested list (#450). The column chooser and the side panel (#292) draw it, and say what scrolls;
 * it only reports what the user asked for. With `drag` too, a handle on each row drags it (#858).
 * Not part of the public API.
 *
 * Disabled controls use `aria-disabled` and stay focusable: a move that makes a button inert at
 * an edge keeps the focus on it.
 */
@Component({
  selector: 'wj-grid-column-list',
  templateUrl: './wj-grid-column-list.html',
  styleUrl: './wj-grid-column-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, WjGridIcon],
  host: { '[class.dragging]': 'listDrag.isActive()' },
})
export class WjGridColumnList {
  readonly items = input.required<readonly ChooserItem[]>();
  /** Rows have Move up and Move down (the grid's `reorderColumns`). */
  readonly moves = input(false);
  /** Says where a row can go, and moves it. With `moves`, the rows have handles. */
  readonly drag = input<ColumnListDrag | null>(null);
  readonly texts = input.required<WjGridTexts>();
  /** The id prefix of the list's parts: two lists of one grid may be on the page. */
  readonly idPrefix = input.required<string>();

  readonly toggleColumn = output<{ id: string; visible: boolean }>();
  readonly toggleGroup = output<{ groupId: string; visible: boolean }>();
  readonly moveColumn = output<{ id: string; direction: ChooserDirection }>();
  readonly moveGroup = output<{ groupId: string; originId: string; direction: ChooserDirection }>();
  /** A drag starts, before the list changes its height, or is over. */
  readonly dragging = output<boolean>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly rows = new ListRows(this.host);
  private readonly copyElement = viewChild<ElementRef<HTMLElement>>('copy');

  protected readonly listDrag = new ListDrag({
    host: this.host,
    rows: this.rows,
    owner: () => this.drag(),
    afterRender: (callback) => afterNextRender(callback, { injector: this.injector }),
    tell: (isDragging) => this.dragging.emit(isDragging),
    placeCopy: (top) => this.placeCopy(top),
  });

  protected readonly directions: readonly ChooserDirection[] = ['up', 'down'];
  protected readonly trackItem = itemKey;
  protected readonly hasHandles = computed(() => this.moves() && this.drag() !== null);

  /** The items as they would be if the user let go now. */
  protected readonly shownItems = computed(() => {
    const place = this.listDrag.shown();
    return place ? previewItems(this.items(), place.tree) : this.items();
  });
  /** The items a release leaves where they are drawn. */
  protected readonly slotKeys = computed(() => {
    const place = this.listDrag.shown();
    return place ? unitItemKeys(place.tree, this.listDrag.unitIds()) : NO_KEYS;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.listDrag.destroy());
  }

  /** The items of a nested list, typed again after the template context. */
  protected itemsOf(items: readonly ChooserItem[]): readonly ChooserItem[] {
    return items;
  }

  /** The id of a group row's reason, by its place in the list: never a column or group id. */
  protected groupReasonId(path: string): string {
    return `${this.idPrefix()}-chooser-group-${path}-reason`;
  }

  protected onGroupToggle(event: Event, row: ChooserGroupRow): void {
    const box = event.target as HTMLInputElement;
    if (row.reason === null) {
      this.toggleGroup.emit({ groupId: row.groupId, visible: box.checked });
    }
  }

  /** A group with nothing to show or hide keeps its box as it is. */
  protected onGroupBoxClick(event: Event, row: ChooserGroupRow): void {
    if (row.reason !== null) {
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

  /** Whether a drag could move the row: as its buttons, both of them. */
  protected canDrag(item: ChooserItem): boolean {
    return item.row.up.possible || item.row.down.possible;
  }

  protected onHandlePress(event: PointerEvent, item: ChooserItem): void {
    // Around the chooser is the grid, which takes a press for one on it (#858, D7).
    event.stopPropagation();
    if (this.canDrag(item)) {
      this.listDrag.pressOn(event, unitOf(item), item.row.header);
    }
  }

  protected onStep(item: ChooserItem, direction: ChooserDirection): void {
    if (!item.row[direction].possible) {
      return;
    }
    const unit = unitOf(item);
    if (unit.kind === 'column') {
      this.moveColumn.emit({ id: unit.id, direction });
    } else {
      const { groupId, originId } = unit;
      this.moveGroup.emit({ groupId, originId, direction });
    }
    // The row moves in the DOM; its same button takes the focus back once rendered.
    afterNextRender(
      () =>
        this.rows.rowOf(unit)?.querySelector<HTMLElement>(`[data-move="${direction}"]`)?.focus(),
      { injector: this.injector },
    );
  }

  /** Written on the element: a signal in the template would check every row at each frame. */
  private placeCopy(top: number): void {
    const copy = this.copyElement()?.nativeElement;
    if (copy) {
      copy.style.translate = `0 ${this.rows.list().offsetTop + top}px`;
    }
  }
}

/** What moves with an item: its column, or the run it heads. */
function unitOf(item: ChooserItem): MoveUnit {
  if (item.kind === 'column') {
    return { kind: 'column', id: item.row.id };
  }
  const { groupId, originId } = item.row;
  return { kind: 'group', groupId, originId };
}
