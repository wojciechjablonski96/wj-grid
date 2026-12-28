import { Component, Signal, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  WjGridCard,
  WjGridColumn,
  WjGridColumnGroup,
  WjGridDensity,
  WjGridLayout,
  WjGridPaginator,
  WjGridPin,
  WjGridSortKey,
} from '@wojciechjablonski/grid-angular';
import { gridElement, nextFrame, settle, useGrid } from './grid-dom';

/*
 * The grid of the card layout specs (#328): a list of members in a box whose width and height the
 * specs set. Cards show below 40 rem.
 */

export const REM = 16;

/** Wide enough for the table, and a phone. */
export const TABLE_WIDTH = 60;
export const PHONE_WIDTH = 22.5;

export interface Member {
  id: number;
  name: string;
  role: string;
  notes: string;
}

/** Text that wraps onto several lines on a phone. */
const LONG = 'many words that wrap '.repeat(6).trim();

/** `count` members; every third one has long notes, so the cards differ in height. */
export function members(count: number, from = 0): Member[] {
  return Array.from({ length: count }, (_, index) => {
    const id = from + index;
    return { id, name: `M${id}`, role: `Role ${id}`, notes: id % 3 === 0 ? LONG : 'short' };
  });
}

/** The row header is not the first column, so the home column of the cards is not column 0. */
const COLUMNS: readonly WjGridColumn<Member>[] = [
  { id: 'role', header: 'Role', field: 'role', sortable: true, resizable: true, hideable: true },
  { id: 'name', header: 'Name', field: 'name', sortable: true, rowHeader: true },
  { id: 'notes', header: 'Notes', field: 'notes', hideBelow: 50, hideable: true },
];

@Component({
  imports: [WjGrid, WjGridCard, WjGridPaginator],
  // eslint-disable-next-line @angular-eslint/component-max-inline-declarations -- a test host, as in the specs
  template: `
    <div class="box" [style]="boxStyle()">
      <wj-grid
        #grid
        ariaLabel="Members"
        pinColumns
        reorderColumns
        [cardBelow]="cardBelow()"
        [columnGroups]="groups()"
        [columns]="columns()"
        [density]="density()"
        [error]="error()"
        [growWithRows]="growWithRows()"
        [loading]="loading()"
        [pinnedBottomRows]="bottom()"
        [pinnedTopRows]="top()"
        [rowClass]="rowClass"
        [rowId]="rowId"
        [rowMinHeight]="rowMinHeight()"
        [rows]="rows()"
        [style.display]="hidden() ? 'none' : null"
        [style.height.rem]="growWithRows() ? null : height()"
        [(openColumnGroups)]="openGroups"
        [(order)]="order"
        [(pinning)]="pinning"
        [(sort)]="sort"
        [(visibility)]="visibility"
        [(widths)]="widths"
      >
        @if (withTemplate()) {
          <ng-template
            let-member
            let-columns="columns"
            let-section="section"
            let-text="text"
            [wjGridCard]="rows()"
          >
            <strong>{{ member.name }}</strong>
            <span class="context">{{ section }}:{{ text(columns[0]) }}:{{ columns.length }}</span>
            <button type="button" class="first">Edit</button>
            <input
              class="second"
              [attr.aria-label]="'Notes'"
              [value]="saved() ?? ''"
              (input)="save($event)"
            />
          </ng-template>
        }
        <div wjGridEmpty>Nobody here</div>
        <div wjGridError>Failed <button type="button" class="retry">Retry</button></div>
      </wj-grid>
      @if (paginated()) {
        <wj-grid-paginator
          mode="loadMore"
          [for]="grid"
          [pageSizeOptions]="[5]"
          [(pageSize)]="pageSize"
        />
      }
    </div>
  `,
})
export class CardsHost {
  readonly grid = viewChild.required<WjGrid<Member>>('grid');
  readonly width = signal(PHONE_WIDTH);
  /** The height of a grid that scrolls itself. */
  readonly height = signal(30);
  readonly paginated = signal(false);
  readonly pageSize = signal(5);
  /** The height of the box around the grid, which then scrolls; null when nothing does. */
  readonly boxHeight = signal<number | null>(null);
  readonly cardBelow = signal<number | undefined>(40);
  readonly columns = signal(COLUMNS);
  readonly groups = signal<readonly WjGridColumnGroup[]>([]);
  readonly rows = signal<readonly Member[]>(members(4));
  readonly top = signal<readonly Member[]>([]);
  readonly bottom = signal<readonly Member[]>([]);
  readonly density = signal<WjGridDensity>('comfortable');
  readonly rowMinHeight = signal<((row: Member) => number) | undefined>(undefined);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly hidden = signal(false);
  readonly growWithRows = signal(false);
  readonly withTemplate = signal(false);
  readonly saved = signal<string | null>(null);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly openGroups = signal<Readonly<Record<string, boolean>>>({});
  readonly order = signal<readonly string[]>([]);
  readonly pinning = signal<Readonly<Record<string, WjGridPin>>>({});
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  readonly widths = signal<Readonly<Record<string, number>>>({});
  readonly rowId = (row: Member): number => row.id;
  readonly rowClass = (row: Member): string => `member-${row.id}`;

  boxStyle(): Record<string, string> {
    const height = this.boxHeight();
    return {
      width: `${this.width()}rem`,
      ...(height === null ? {} : { height: `${height}rem`, overflow: 'auto' }),
    };
  }

  save(event: Event): void {
    this.saved.set((event.target as HTMLInputElement).value);
  }
}

/** The grid as `configure` sets it up, rendered and measured. */
export async function setUpCards(
  configure: (host: CardsHost) => void = () => undefined,
): Promise<CardsHost> {
  const fixture = TestBed.createComponent(CardsHost);
  useGrid(fixture);
  configure(fixture.componentInstance);
  await measured();
  return fixture.componentInstance;
}

/** Waits for the render, the measure after it, and the render and scroll the measure causes. */
export async function measured(): Promise<void> {
  await settle();
  await nextFrame();
  await settle();
}

export function layoutOf(host: CardsHost): Signal<WjGridLayout> {
  return host.grid().layout;
}

/** The cards in the DOM, pinned ones too, in order. */
export function cards(): HTMLElement[] {
  return Array.from(gridElement().querySelectorAll<HTMLElement>('[data-wj-grid-card]'));
}

/** The card, or the first cell, of the member `id`. */
export function memberCell(id: number): HTMLElement {
  const cell = findMemberCell(id);
  if (!cell) {
    throw new Error(`Not rendered: member ${id}`);
  }
  return cell;
}

export function findMemberCell(id: number): HTMLElement | null {
  return gridElement().querySelector<HTMLElement>(`.member-${id} > [data-wj-grid-cell]`);
}

/** The cell that stands in for the cards while there are none. */
export function stateCell(): HTMLElement | null {
  return gridElement().querySelector<HTMLElement>('[data-wj-grid-state]');
}

export function heightOf(element: Element): number {
  return element.getBoundingClientRect().height / REM;
}
