import { Component, signal } from '@angular/core';
import {
  WjGrid,
  WjGridApi,
  WjGridColumn,
  WjGridColumnGroup,
  WjGridPin,
} from '@wojciechjablonski/grid-angular';
import { gridElement, groupCell, headerCell, pointer, settle } from './grid-dom';
import { Person, people } from './people';

/* A grid whose columns are dragged with the mouse, and the mouse that drags them. */

@Component({
  imports: [WjGrid],
  // eslint-disable-next-line @angular-eslint/component-max-inline-declarations -- a test host, as in the specs
  template: `
    <div [attr.dir]="dir()">
      <wj-grid
        ariaLabel="People"
        pinColumns
        [growWithRows]="grow()"
        [showFilterRow]="filterRow()"
        [style.height.rem]="height()"
        [style.width.rem]="width()"
        [columns]="columns()"
        [columnGroups]="columnGroups()"
        [rows]="rows()"
        [rowId]="rowId"
        [reorderColumns]="reorder()"
        [(pinning)]="pinning"
        [(order)]="order"
        [(visibility)]="visibility"
        (orderChange)="writes.push('order')"
        (apiReady)="api = $event"
      />
    </div>
  `,
})
export class DraggingHost {
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    { id: 'name', header: 'Name', field: 'name', sortable: true, resizable: true },
    { id: 'age', header: 'Age', field: 'age', type: 'number', sortable: true, resizable: true },
    { id: 'id', header: 'Id', field: 'id', type: 'number', hideable: true },
    { id: 'city', header: 'City', field: 'city', hideable: true },
  ]);
  readonly columnGroups = signal<readonly WjGridColumnGroup[]>([]);
  readonly rows = signal<readonly Person[]>(people(20));
  readonly rowId = (row: Person): number => row.id;
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly width = signal(50);
  readonly height = signal<number | null>(27.5);
  readonly grow = signal(false);
  readonly filterRow = signal(false);
  readonly reorder = signal(true);
  readonly order = signal<readonly string[]>([]);
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  readonly pinning = signal<Readonly<Record<string, WjGridPin>>>({});
  readonly writes: string[] = [];
  api: WjGridApi<Person> | undefined;
}

export function bodyCell(row: number): HTMLElement {
  return gridElement().querySelector<HTMLElement>(`[role=gridcell][data-row="${row + 1}"]`)!;
}

export function dragging(): boolean {
  return gridElement().classList.contains('wj-grid-moving-column');
}

/** Where the dragged unit would stay. */
export function slot(): HTMLElement | null {
  return gridElement().querySelector<HTMLElement>('.slot');
}

/** The frame around what follows the pointer. */
export function held(): HTMLElement | null {
  return gridElement().querySelector<HTMLElement>('.held');
}

/** The cells that follow the pointer. */
export function lifted(): HTMLElement[] {
  return Array.from(gridElement().querySelectorAll<HTMLElement>('.wj-grid-lifted'));
}

/** An extent in viewport x. */
interface Extent {
  readonly left: number;
  readonly right: number;
}

/** Where the headers from `name` to `last` are in the layout, not where a drag shows them. */
export function placeOf(name: string, last = name): Extent {
  const places = [headerCell(name), headerCell(last)].map((cell) => {
    const { left, right } = cell.getBoundingClientRect();
    const lift = Number.parseFloat(cell.style.translate) || 0;
    return { left: left - lift, right: right - lift };
  });
  return {
    left: Math.min(...places.map(({ left }) => left)),
    right: Math.max(...places.map(({ right }) => right)),
  };
}

/** Fails unless the slot is what the frame leaves of the place of the header `name`, or to `last`. */
export function expectSlotOver(name: string, last = name): void {
  const place = placeOf(name, last);
  const frame = held()!.getBoundingClientRect();
  const covered = Math.min(frame.right, place.right) - Math.max(frame.left, place.left);
  const area = slot()?.getBoundingClientRect() ?? { left: place.left, right: place.left };
  expect(area.left).toBeGreaterThan(place.left - 1);
  expect(area.right).toBeLessThan(place.right + 1);
  const seen = place.right - place.left - Math.max(0, covered);
  expect(Math.abs(area.right - area.left - seen)).toBeLessThan(1.5);
  expect(Math.min(frame.right, area.right) - Math.max(frame.left, area.left)).toBeLessThan(1);
}

/** The x, now, a quarter of a header's width in from its left or right edge. */
export function quarter(name: string, half: 'left' | 'right'): number {
  const rect = headerCell(name).getBoundingClientRect();
  return half === 'left' ? rect.left + rect.width / 4 : rect.right - rect.width / 4;
}

export function middle(name: string): number {
  const rect = headerCell(name).getBoundingClientRect();
  return rect.left + rect.width / 2;
}

/** Presses the mouse on a header (or a part of it) and moves it to `x`, without releasing. */
export async function grab(
  name: string,
  x: number,
  init: PointerEventInit = {},
  part?: string,
): Promise<HTMLElement> {
  const cell = headerCell(name);
  const target = part ? cell.querySelector<HTMLElement>(part)! : cell;
  const start = middle(name);
  pointer(target, 'pointerdown', start, init);
  pointer(cell, 'pointermove', start + Math.sign(x - start) * 2, init);
  pointer(cell, 'pointermove', x, init);
  await settle();
  return cell;
}

/** Moves the pressed mouse on to `x`: over the grid when `cell` was replaced during the drag. */
export async function moveTo(cell: HTMLElement, x: number): Promise<void> {
  pointer(cell.isConnected ? cell : gridElement(), 'pointermove', x);
  await settle();
}

/**
 * Releases the mouse at `x` and sends the click that follows, as a browser does: to the grid when
 * the pressed `cell` was replaced during the drag.
 */
export async function release(cell: HTMLElement, x: number): Promise<void> {
  const target = cell.isConnected ? cell : gridElement();
  pointer(target, 'pointerup', x);
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: x }));
  await settle();
}

export async function drag(name: string, x: number): Promise<void> {
  await release(await grab(name, x), x);
}

/**
 * Age and Id in the kept group Contact: Name, [Age, Id], City, each 6rem wide, so the four fit
 * in the test page without an edge scroll.
 */
export function keepContact(host: DraggingHost): void {
  host.width.set(24);
  host.columns.update((columns) =>
    columns.map((column) => ({
      ...column,
      width: 6,
      columnGroup: column.id === 'age' || column.id === 'id' ? 'contact' : undefined,
    })),
  );
  host.columnGroups.set([{ id: 'contact', header: 'Contact', keepTogether: true }]);
}

/** Presses the mouse on the group cell `name` (or a part of it) and moves it to `x`. */
export async function grabGroup(name: string, x: number, part?: string): Promise<HTMLElement> {
  const cell = groupCell(name);
  const target = part ? cell.querySelector<HTMLElement>(part)! : cell;
  const rect = cell.getBoundingClientRect();
  const start = rect.left + rect.width / 2;
  pointer(target, 'pointerdown', start);
  pointer(cell, 'pointermove', start + Math.sign(x - start) * 2);
  pointer(cell, 'pointermove', x);
  await settle();
  return cell;
}

/** Four columns of 10 rem in 20 rem. */
export function wide(host: DraggingHost): void {
  host.width.set(20);
  host.columns.update((columns) => columns.map((column) => ({ ...column, width: 10 })));
}

/** 42 rem of columns in 30 rem: Name and Age (12 rem) stick at the start, Id and City scroll. */
export const narrow =
  (pinning: Record<string, WjGridPin>) =>
  (host: DraggingHost): void => {
    host.width.set(30);
    const widths: Record<string, number> = { name: 6, age: 6, id: 15, city: 15 };
    host.columns.update((columns) =>
      columns.map((column) => ({ ...column, width: widths[column.id] })),
    );
    host.pinning.set(pinning);
  };

/** The headers that are stuck. */
export function stuck(): string[] {
  return Array.from(gridElement().querySelectorAll('[role=columnheader].stuck'), (header) =>
    header.textContent!.trim(),
  );
}

/** The inside of the grid, without its border and scrollbar. */
export function box(): { left: number; right: number } {
  const left = gridElement().getBoundingClientRect().left + gridElement().clientLeft;
  return { left, right: left + gridElement().clientWidth };
}
