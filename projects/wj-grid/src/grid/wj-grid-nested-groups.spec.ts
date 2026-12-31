import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_EN,
  WjGrid,
  WjGridApi,
  WjGridColumn,
  WjGridColumnGroup,
} from '@wojciechjablonski/grid-angular';
import { page, userEvent } from 'vitest/browser';
import {
  active,
  announcement,
  chooserAnnouncement,
  gridElement,
  groupCell,
  headerCell,
  headers,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';

/*
 * Groups of columns that close with the one around them (#888, D8). "2025" shows its quarters
 * while open, and its year while closed; "Q1" shows its months while open, and its sum while
 * closed. "Q1" has a short header.
 */

interface Row {
  id: number;
}

const T = WJ_GRID_EN.texts;

const GROUPS: readonly WjGridColumnGroup[] = [
  { id: '2025', header: '2025', openByDefault: true },
  { id: 'q1', header: '2025, Q1', shortHeader: 'Q1', parent: '2025', showWhen: 'open' },
  { id: 'year', header: '2025, Year', shortHeader: '', parent: '2025', showWhen: 'closed' },
];

function column(id: string, columnGroup?: string): WjGridColumn<Row> {
  return { id, header: id, field: 'id', columnGroup, hideable: columnGroup !== undefined };
}

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="Sales"
      [style.height.rem]="20"
      [style.width.rem]="80"
      [columns]="columns"
      [columnGroups]="groups()"
      [rows]="rows"
      [openColumnGroups]="openGroups()"
      (openColumnGroupsChange)="onOpenGroups($event)"
      (apiReady)="api = $event"
    />
  `,
})
class NestedHost {
  readonly columns: readonly WjGridColumn<Row>[] = [
    column('Shop'),
    { ...column('January', 'q1'), showWhen: 'open' },
    { ...column('February', 'q1'), showWhen: 'open' },
    { ...column('Quarter', 'q1'), showWhen: 'closed' },
    column('Year', 'year'),
  ];
  readonly groups = signal(GROUPS);
  readonly rows: readonly Row[] = [{ id: 0 }];
  readonly openGroups = signal<Readonly<Record<string, boolean>>>({});
  readonly writes: Readonly<Record<string, boolean>>[] = [];
  api: WjGridApi<Row> | undefined;

  onOpenGroups(value: Readonly<Record<string, boolean>>): void {
    this.writes.push(value);
    this.openGroups.set(value);
  }
}

describe('WjGrid: groups that close with the one around them (#888, D8)', () => {
  let fixture: ComponentFixture<NestedHost>;
  let host: NestedHost;

  beforeEach(async () => {
    fixture = TestBed.createComponent(NestedHost);
    useGrid(fixture);
    host = fixture.componentInstance;
    await settle();
  });

  /** The columns shown, without the group cells above them. */
  const shownColumns = () => headers().filter((name) => !name.startsWith('2025'));

  const chooserBox = (id: string) =>
    gridElement().querySelector<HTMLInputElement>(`[data-row="${id}"] input`)!;

  it('starts with the quarters shown, each of them closed', () => {
    expect(shownColumns()).toEqual(['Shop', 'Quarter']);
    expect(groupCell('2025').getAttribute('aria-expanded')).toBe('true');
  });

  it('closes the group and those in it, and counts the columns at any depth', async () => {
    headerCell('Quarter').focus();
    await settle();
    await press('{ArrowUp}{ArrowUp}');
    expect(active()).toBe(groupCell('2025'));

    await press('{Enter}');
    await settle();

    expect(host.writes).toEqual([{ '2025': false }]);
    expect(shownColumns()).toEqual(['Shop', 'Year']);
    expect(announcement()).toBe('2025 collapsed, 1 column shown');
    expect(active()).toBe(groupCell('2025'));
  });

  it('keeps the state of a group while the one around it is closed', async () => {
    host.openGroups.set({ q1: true });
    await settle();
    expect(shownColumns()).toEqual(['Shop', 'January', 'February']);

    host.openGroups.set({ q1: true, '2025': false });
    await settle();
    expect(shownColumns()).toEqual(['Shop', 'Year']);

    host.openGroups.set({ q1: true, '2025': true });
    await settle();
    expect(shownColumns()).toEqual(['Shop', 'January', 'February']);
  });

  it('keeps the focus in the grid when the cell of an inner group goes away', async () => {
    headerCell('Quarter').focus();
    await settle();
    await press('{ArrowUp}');

    host.openGroups.set({ '2025': false });
    await settle();

    expect(gridElement().contains(active())).toBe(true);
    expect(active().isConnected).toBe(true);
  });

  it('a column ticked in the chooser opens every group that hides it, in one write', async () => {
    host.openGroups.set({ '2025': false });
    await settle();
    host.api!.openColumnChooser();
    await settle();

    await userEvent.click(chooserBox('January'));
    await settle();

    expect(host.writes).toEqual([{ '2025': true, q1: true }]);
    expect(shownColumns()).toEqual(['Shop', 'January', 'February']);
    expect(chooserAnnouncement()).toBe(T.chooserShownOpening('January', '2025 and 2025, Q1'));
    gridElement().querySelector('dialog')!.close();
  });

  describe('the short header of a group (D9)', () => {
    const quarter = async () =>
      (await page
        .getByRole('columnheader', { name: '2025, Q1', exact: true })
        .findElement()) as HTMLElement;

    it('is drawn, while the group keeps its name', async () => {
      const cell = await quarter();

      expect(cell.querySelector<HTMLElement>('.header-text')!.innerText).toBe('Q1');
    });

    it('has the whole header in the tooltip', async () => {
      headerCell('Quarter').focus();
      await settle();
      await press('{ArrowUp}');
      await settle();

      const tooltip = gridElement().querySelector<HTMLElement>(':popover-open');
      expect(tooltip?.textContent).toBe('2025, Q1');
    });
  });
});
