import { Component, type TemplateRef, computed, signal, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  WjGridCard,
  type WjGridCellContext,
  type WjGridColumn,
  WjGridFind,
  WjGridFullWidthRow,
  type WjGridNote,
  WjGridNotes,
  type WjGridSortKey,
} from '@wojciechjablonski/grid-angular';
import { gridElement, nextFrame, settle, useGrid } from './grid-dom';
import { type Person, people } from './people';

/* A grid with notes on its cells (#892). Row `i` of the data is `aria-rowindex` `i + 2`. */

export const NAME = 0;
export const CITY = 1;
export const AGE = 2;

/** A note of the row with this id. */
export function note(rowKey: unknown, columnId: string, text: string, byline?: string): WjGridNote {
  return { rowKey, columnId, text, byline };
}

/** The mark of a cell, or `null` without a note. */
export function markOf(of: HTMLElement): HTMLElement | null {
  return of.querySelector<HTMLElement>('.cell-note');
}

/** How many marks the grid has. */
export function marks(): number {
  return gridElement().querySelectorAll('.cell-note').length;
}

@Component({
  imports: [WjGrid, WjGridCard, WjGridFind, WjGridFullWidthRow, WjGridNotes],
  // eslint-disable-next-line @angular-eslint/component-max-inline-declarations -- a test host, as in the specs
  template: `
    <ng-template #bold let-value
      ><b>{{ value }}</b></ng-template
    >
    <button id="outside" type="button">Outside</button>
    @if (hasNotes()) {
      <wj-grid-notes [for]="target() ?? grid" [notes]="notes()" />
    }
    @if (found()) {
      <wj-grid-find label="Find" [for]="grid" [text]="found()" />
    }
    @if (hasSecond()) {
      <wj-grid-notes [for]="grid" [notes]="second" />
    }
    <wj-grid
      #grid
      ariaLabel="People"
      rowSelection="multiple"
      [cardBelow]="cards() ? 100 : undefined"
      [columns]="columns()"
      [dir]="dir()"
      [groupBy]="isGrouped() ? ['city'] : []"
      [isCellChanged]="isChanged"
      [isFullWidthRow]="isFullWidth"
      [moveRows]="hasControls()"
      [order]="order()"
      [parentId]="isTree() ? noParent : undefined"
      [pinnedTopRows]="pinned()"
      [rowId]="hasRowId() ? rowId : undefined"
      [rows]="rows()"
      [sort]="sort()"
      [style.height.rem]="24"
      [style.width.rem]="50"
    >
      @if (hasOwnCard()) {
        <ng-template let-row wjGridCard>{{ $any(row).name }}</ng-template>
      }
      <ng-template let-row [wjGridFullWidthRow]="rows()">Notice {{ row.id }}</ng-template>
    </wj-grid>
  `,
})
export class NotesHost {
  readonly grid = viewChild.required<WjGrid<Person>>(WjGrid);
  readonly notes = signal<readonly WjGridNote[]>([]);
  readonly second = [note(1, 'city', 'Of the second one')];
  readonly rows = signal<readonly Person[]>(people(4));
  readonly pinned = signal<readonly Person[]>([]);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly order = signal<readonly string[]>([]);
  readonly target = signal<object | undefined>(undefined);
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  /** What `wj-grid-find` marks. */
  readonly found = signal('');
  readonly hasNotes = signal(true);
  readonly hasSecond = signal(false);
  readonly hasRowId = signal(true);
  readonly hasControls = signal(false);
  readonly hasOwnCard = signal(false);
  readonly isGrouped = signal(false);
  readonly isTree = signal(false);
  readonly cards = signal(false);
  /** More of the column of the cities, such as an error or a width. */
  readonly city = signal<Partial<WjGridColumn<Person>>>({});
  readonly fullWidth = signal<readonly number[]>([]);
  readonly changed = signal<readonly number[]>([]);

  readonly rowId = (row: Person): number => row.id;
  readonly noParent = (): null => null;
  readonly isFullWidth = (row: Person): boolean => this.fullWidth().includes(row.id);
  readonly isChanged = (row: Person, columnId: string): boolean =>
    columnId === 'city' && this.changed().includes(row.id);

  private readonly bold = viewChild.required<TemplateRef<WjGridCellContext<Person>>>('bold');
  readonly columns = computed<readonly WjGridColumn<Person>[]>(() => [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, sortable: true },
    { id: 'city', header: 'City', field: 'city', ...this.city() } as WjGridColumn<Person>,
    { id: 'age', header: 'Age', field: 'age', cell: this.bold() },
    ...(this.hasControls() ? CONTROLS : []),
  ]);
}

const CONTROLS: readonly WjGridColumn<Person>[] = [
  { id: 'pick', header: 'Pick', rowSelector: true },
  { id: 'move', header: 'Move', rowHandle: true },
  { id: 'number', header: 'Number', rowNumber: true },
];

/** Renders the host once `configure` has set it. */
export async function showNotes(
  configure: (host: NotesHost) => void = () => undefined,
): Promise<{ fixture: ComponentFixture<NotesHost>; host: NotesHost }> {
  const fixture = TestBed.createComponent(NotesHost);
  useGrid(fixture);
  const host = fixture.componentInstance;
  configure(host);
  await settle();
  await nextFrame();
  await settle();
  return { fixture, host };
}
