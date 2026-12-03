import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WJ_GRID_EN, WjGrid, WjGridColumn, WjGridColumnGroup } from '@wojciechjablonski/grid';
import { userEvent } from 'vitest/browser';
import {
  active,
  chooserButton,
  description,
  gridElement,
  groupCell,
  headerCell,
  inMoveMode,
  inResizeMode,
  item,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';

/*
 * The header menu on group cells (#449): Resize, Fit, Reset widths and Reset all widths act on
 * the fragment; Move group and Columns… on the whole group. "Details" spans Amount and Date, both
 * resizable; "Info" spans Note, which does not resize, so it has a menu only when the columns
 * reorder; "Shift" is collapsible, showing Start when open and Hours when closed.
 */

interface Row {
  id: number;
  name: string;
  amount: number;
  date: string;
  note: string;
  start: string;
  hours: number;
}

const T = WJ_GRID_EN.texts;

const ROWS: Row[] = [
  { id: 0, name: 'Carla', amount: 12, date: '2026-01-02', note: '', start: '8:00', hours: 8 },
];

const GROUPS: WjGridColumnGroup[] = [
  { id: 'details', header: 'Details' },
  { id: 'info', header: 'Info' },
  { id: 'shift', header: 'Shift' },
];

const COLUMNS: readonly WjGridColumn<Row>[] = [
  { id: 'name', header: 'Name', field: 'name', rowHeader: true, width: 10 },
  {
    id: 'amount',
    header: 'Amount',
    field: 'amount',
    columnGroup: 'details',
    resizable: true,
    width: 8,
  },
  { id: 'date', header: 'Date', field: 'date', columnGroup: 'details', resizable: true, width: 12 },
  { id: 'note', header: 'Note', field: 'note', columnGroup: 'info', width: 8 },
  {
    id: 'start',
    header: 'Start',
    field: 'start',
    columnGroup: 'shift',
    showWhen: 'open',
    resizable: true,
    width: 8,
  },
  {
    id: 'hours',
    header: 'Hours',
    field: 'hours',
    columnGroup: 'shift',
    showWhen: 'closed',
    resizable: true,
    width: 8,
  },
];

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="Payments"
      [style.height.rem]="20"
      [style.width.rem]="80"
      [columns]="columns()"
      [columnGroups]="groups"
      [rows]="rows"
      [rowId]="rowId"
      [reorderColumns]="reorder()"
      [widths]="widths()"
      (widthsChange)="widthsChange($event)"
    />
  `,
})
class GroupMenuHost {
  readonly columns = signal<readonly WjGridColumn<Row>[]>(COLUMNS);
  readonly groups = GROUPS;
  readonly rows = ROWS;
  readonly rowId = (row: Row): number => row.id;
  readonly reorder = signal(false);
  readonly widths = signal<Readonly<Record<string, number>>>({});
  readonly widthsChange = vi.fn((widths: Readonly<Record<string, number>>) =>
    this.widths.set(widths),
  );
}

let fixture: ComponentFixture<GroupMenuHost>;
let host: GroupMenuHost;
let grid: HTMLElement;

async function setUp(configure: (h: GroupMenuHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(GroupMenuHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  grid = gridElement();
}

function menu(): HTMLElement | null {
  return grid.querySelector<HTMLElement>('[role=menu]');
}

function itemLabels(): string[] {
  return Array.from(grid.querySelectorAll('[role^=menuitem]')).map((element) =>
    element.textContent!.trim(),
  );
}

function groupGlyph(header: string): HTMLElement | null {
  return groupCell(header).querySelector<HTMLElement>('.menu-glyph');
}

async function focusGroup(header: string): Promise<HTMLElement> {
  const group = groupCell(header);
  await userEvent.click(group);
  await settle();
  return group;
}

const altDown = (): Promise<void> => press('{Alt>}{ArrowDown}{/Alt}');

describe('WjGrid group header menu (#449)', () => {
  it('the glyph opens the width items, and Resize enters resize mode on the group (CUJ 1)', async () => {
    await setUp();

    await userEvent.click(groupGlyph('Details')!);
    await settle();

    expect(menu()!.getAttribute('aria-label')).toBe(T.groupMenuLabel('Details'));
    expect(itemLabels()).toEqual([
      T.menuResize,
      T.menuFit,
      T.menuResetWidths,
      T.menuResetAllWidths,
    ]);
    expect(item(T.menuResetWidths).getAttribute('aria-disabled')).toBe('true');

    await userEvent.click(item(T.menuResize));
    await settle();

    expect(menu()).toBeNull();
    expect(inResizeMode()).toBe(true);
    expect(groupCell('Details').classList).toContain('resizing');
    expect(active()).toBe(groupCell('Details'));
  });

  it('Reset widths by keyboard removes the fragment entries in one write (CUJ 2)', async () => {
    await setUp((h) => h.widths.set({ amount: 10, date: 14, start: 9 }));
    const details = await focusGroup('Details');

    await altDown();
    expect(active()).toBe(item(T.menuResize));
    await press('{ArrowDown}{ArrowDown}{Enter}');

    expect(host.widthsChange).toHaveBeenCalledTimes(1);
    expect(host.widths()).toEqual({ start: 9 });
    expect(menu()).toBeNull();
    expect(active()).toBe(details);
  });

  it('Shift+F10 opens it too, and Escape closes it back onto the group cell', async () => {
    await setUp();
    const details = await focusGroup('Details');

    await press('{Shift>}{F10}{/Shift}');
    expect(menu()).not.toBeNull();

    await press('{Escape}');
    expect(menu()).toBeNull();
    expect(active()).toBe(details);
  });

  it('Move group moves the whole group from its menu (CUJ 4)', async () => {
    await setUp((h) => h.reorder.set(true));
    await focusGroup('Info');

    await altDown();
    expect(itemLabels()).toEqual([T.menuMoveGroup('Info'), T.menuColumns]);
    await press('{Enter}');

    expect(inMoveMode()).toBe(true);
    expect(active()).toBe(headerCell('Note'));
  });

  it('gives a group no menu when nothing in it resizes, moves or pins (CUJ 5)', async () => {
    await setUp();
    const info = await focusGroup('Info');

    expect(groupGlyph('Info')).toBeNull();
    expect(info.hasAttribute('aria-haspopup')).toBe(false);
    expect(info.hasAttribute('aria-describedby')).toBe(false);

    await altDown();
    expect(menu()).toBeNull();
    expect(active()).toBe(info);
  });

  it('Columns… opens the chooser, which gives focus back to the group cell', async () => {
    await setUp((h) => h.reorder.set(true));
    const info = await focusGroup('Info');

    await altDown();
    await userEvent.click(item(T.menuColumns));
    await settle();
    expect(grid.querySelector('dialog[open]')).not.toBeNull();

    await userEvent.click(chooserButton(T.chooserDone));
    await settle();
    expect(active()).toBe(info);
  });

  it('closes when its fragment leaves the header (D10)', async () => {
    await setUp();
    await focusGroup('Details');
    await altDown();
    expect(menu()).not.toBeNull();

    host.columns.set(COLUMNS.filter((column) => column.columnGroup !== 'details'));
    await settle();

    expect(menu()).toBeNull();
  });
});

describe('WjGrid group header menu: ARIA (#449, D7)', () => {
  it('a plain group cell with a menu has a popup, its keys and both hints', async () => {
    await setUp();
    const details = groupCell('Details');

    expect(details.getAttribute('aria-haspopup')).toBe('menu');
    expect(details.getAttribute('aria-keyshortcuts')).toBe('Control+Enter Alt+ArrowDown Shift+F10');
    expect(description(details)).toBe(`${T.resizeHint} | ${T.groupMenuHint}`);
  });

  it('a collapsible group cell keeps aria-expanded and has no aria-haspopup', async () => {
    await setUp();
    const shift = groupCell('Shift');

    expect(shift.hasAttribute('aria-expanded')).toBe(true);
    expect(shift.hasAttribute('aria-haspopup')).toBe(false);
    expect(shift.getAttribute('aria-keyshortcuts')).toBe('Control+Enter Alt+ArrowDown Shift+F10');
    expect(groupGlyph('Shift')).not.toBeNull();
  });
});
