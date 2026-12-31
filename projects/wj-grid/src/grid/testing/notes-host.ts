import { Component, type TemplateRef, computed, signal, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridApi,
  WjGridCard,
  type WjGridCellContext,
  type WjGridColumn,
  WjGridFind,
  WjGridFullWidthRow,
  type WjGridCellMenu,
  type WjGridNote,
  type WjGridNoteChange,
  type WjGridNotePlace,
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

/** The open dialog of a note. */
export function noteDialog(): HTMLDialogElement | null {
  return document.querySelector<HTMLDialogElement>('wj-grid-note-dialog dialog[open]');
}

export function noteField(): HTMLTextAreaElement {
  return noteDialog()!.querySelector('textarea')!;
}

/** The button of the open dialog with this text. */
export function noteButton(text: string): HTMLButtonElement | undefined {
  return [...noteDialog()!.querySelectorAll('button')].find(
    (button) => button.textContent.trim() === text,
  );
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
    <ng-template #link let-value
      ><a href="#a">{{ value }}</a
      ><a href="#b">More</a></ng-template
    >
    <button id="outside" type="button">Outside</button>
    @if (hasNotes()) {
      <wj-grid-notes
        #writer
        [for]="target() ?? grid"
        [notes]="notes()"
        [editable]="editable()"
        (noteChange)="onChange($event)"
      />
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
      [cellMenu]="cellMenu()"
      [cellSelection]="cellSelection()"
      [columns]="columns()"
      [dir]="dir()"
      [groupBy]="isGrouped() ? ['city'] : []"
      [isCellChanged]="isChanged"
      [isFullWidthRow]="isFullWidth"
      [moveRows]="hasControls()"
      [order]="order()"
      [parentId]="isTree() ? noParent : undefined"
      [pinnedTopRows]="pinned()"
      [quickFilter]="search()"
      [rowEditing]="rowEditing()"
      [rowId]="hasRowId() ? rowId : undefined"
      [rows]="rows()"
      [sort]="sort()"
      [style.height.rem]="24"
      [visibility]="visibility()"
      [style.width.rem]="50"
      (apiReady)="api = $event"
      (rowEditEnd)="ended.push($event.row.id)"
    >
      @if (hasOwnCard()) {
        <ng-template let-row wjGridCard>{{ $any(row).name }}</ng-template>
      }
      <ng-template let-row [wjGridFullWidthRow]="rows()">Notice {{ row.id }}</ng-template>
    </wj-grid>
  `,
})
export class NotesHost {
  api!: WjGridApi<Person>;
  readonly grid = viewChild.required<WjGrid<Person>>(WjGrid);
  readonly writer = viewChild.required('writer', { read: WjGridNotes });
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
  readonly editable = signal<boolean | ((place: WjGridNotePlace) => boolean)>(false);
  readonly changes: WjGridNoteChange[] = [];
  /** What the app does with a change; it only keeps it, unless a spec says more. */
  onChange = (change: WjGridNoteChange): void => void this.changes.push(change);
  readonly cellMenu = signal<WjGridCellMenu<Person> | boolean>(false);
  readonly cellSelection = signal(false);
  /** What the rows are searched for. */
  readonly search = signal('');
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  /** Whether the cells of the ages have links. */
  readonly hasLinks = signal(false);
  readonly hasNotes = signal(true);
  readonly hasSecond = signal(false);
  readonly hasRowId = signal(true);
  readonly hasControls = signal(false);
  readonly hasOwnCard = signal(false);
  readonly rowEditing = signal(false);
  /** The rows the user was done with. */
  readonly ended: number[] = [];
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
  private readonly link = viewChild.required<TemplateRef<WjGridCellContext<Person>>>('link');
  readonly columns = computed<readonly WjGridColumn<Person>[]>(() => [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, sortable: true },
    { id: 'city', header: 'City', field: 'city', ...this.city() } as WjGridColumn<Person>,
    { id: 'age', header: 'Age', field: 'age', cell: this.hasLinks() ? this.link() : this.bold() },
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
