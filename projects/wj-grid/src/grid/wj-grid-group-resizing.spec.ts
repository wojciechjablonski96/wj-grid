import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_EN,
  WjGrid,
  WjGridColumn,
  WjGridColumnGroup,
  WjGridPin,
} from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import {
  active,
  announcement,
  cell,
  description,
  fakeDelays,
  elapse,
  gridElement,
  groupCell,
  headerCell,
  headers,
  inResizeMode,
  keydown,
  pointer,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';

/*
 * Group resizing (#448): the handle on a group cell, and resize mode on it, share the width among
 * the fragment's resizable columns, in proportion to their widths as the resize began. "Details"
 * spans Amount (8 rem) and Date (12 rem); "Shift" spans Break (6 rem, not resizable) and Start
 * (8 rem); "Contact" spans Phone and Email; "Info" spans Note, which does not resize.
 */

interface Row {
  id: number;
  name: string;
  amount: number;
  date: string;
  break: string;
  start: string;
  phone: string;
  email: string;
  note: string;
}

const T = WJ_GRID_EN.texts;

const ROWS: Row[] = [
  {
    id: 0,
    name: 'Carla',
    amount: 12,
    date: '2026-01-02',
    break: '0:30',
    start: '8:00',
    phone: '555',
    email: 'c@x.it',
    note: '',
  },
];

const GROUPS: WjGridColumnGroup[] = [
  { id: 'details', header: 'Details' },
  { id: 'shift', header: 'Shift' },
  { id: 'contact', header: 'Contact' },
  { id: 'info', header: 'Info' },
];

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="Payments"
      [style.height.rem]="20"
      [style.width.rem]="100"
      [columns]="columns"
      [columnGroups]="groups"
      [rows]="rows"
      [rowId]="rowId"
      [widths]="widths()"
      [pinColumns]="true"
      [(pinning)]="pinning"
      (widthsChange)="widthsChange($event)"
    />
  `,
})
class GroupResizeHost {
  readonly columns: readonly WjGridColumn<Row>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, width: 10 },
    {
      id: 'amount',
      header: 'Amount',
      field: 'amount',
      columnGroup: 'details',
      resizable: true,
      width: 8,
    },
    {
      id: 'date',
      header: 'Date',
      field: 'date',
      columnGroup: 'details',
      resizable: true,
      width: 12,
    },
    { id: 'break', header: 'Break', field: 'break', columnGroup: 'shift', width: 6 },
    {
      id: 'start',
      header: 'Start',
      field: 'start',
      columnGroup: 'shift',
      resizable: true,
      width: 8,
    },
    {
      id: 'phone',
      header: 'Phone',
      field: 'phone',
      columnGroup: 'contact',
      resizable: true,
      width: 8,
    },
    {
      id: 'email',
      header: 'Email',
      field: 'email',
      columnGroup: 'contact',
      resizable: true,
      width: 10,
    },
    { id: 'note', header: 'Note', field: 'note', columnGroup: 'info' },
  ];
  readonly groups = GROUPS;
  readonly rows = ROWS;
  readonly rowId = (row: Row): number => row.id;
  readonly pinning = signal<Readonly<Record<string, WjGridPin>>>({});
  readonly widths = signal<Readonly<Record<string, number>>>({});
  readonly widthsChange = vi.fn((widths: Readonly<Record<string, number>>) =>
    this.widths.set(widths),
  );
}

let fixture: ComponentFixture<GroupResizeHost>;
let host: GroupResizeHost;
let grid: HTMLElement;

async function setUp(configure: (h: GroupResizeHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(GroupResizeHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  grid = gridElement();
}

function handleOf(group: HTMLElement): HTMLElement {
  return group.querySelector<HTMLElement>('.resize-handle')!;
}

/** Width in rem, as rendered. */
function remOf(element: HTMLElement): number {
  return element.getBoundingClientRect().width / 16;
}

/** The x that many rem from the group cell's leading edge. */
function at(group: HTMLElement, rem: number): number {
  return group.getBoundingClientRect().left + rem * 16;
}

/** The share of the grid's visible width a width in rem takes, as announced. */
function share(rem: number): number {
  return (rem * 16) / grid.clientWidth;
}

/** Presses the group's handle on its trailing edge and moves it to `toX`; does not release. */
async function startDrag(group: HTMLElement, toX: number): Promise<HTMLElement> {
  const handle = handleOf(group);
  const from = group.getBoundingClientRect().right;
  pointer(handle, 'pointerdown', from);
  pointer(handle, 'pointermove', toX);
  await settle();
  return handle;
}

async function drag(group: HTMLElement, toX: number): Promise<void> {
  const handle = await startDrag(group, toX);
  pointer(handle, 'pointerup', toX);
  handle.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
  await settle();
}

async function clickHandle(group: HTMLElement): Promise<void> {
  const handle = handleOf(group);
  const x = handle.getBoundingClientRect().left + 2;
  pointer(handle, 'pointerdown', x);
  pointer(handle, 'pointerup', x);
  handle.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
  await settle();
}

describe('WjGrid group resizing: drag the group handle (#448)', () => {
  it('shares the width in proportion and writes the columns once on release (CUJ 1)', async () => {
    await setUp();
    const details = groupCell('Details');
    expect(remOf(details)).toBeCloseTo(20, 1);

    const handle = await startDrag(details, at(details, 25));
    expect(details.classList).toContain('resizing');
    expect(grid.classList).toContain('wj-grid-dragging');
    expect(remOf(headerCell('Amount'))).toBeCloseTo(10, 1);
    expect(remOf(headerCell('Date'))).toBeCloseTo(15, 1);
    expect(remOf(details)).toBeCloseTo(25, 1);
    expect(host.widthsChange).not.toHaveBeenCalled();

    pointer(handle, 'pointerup', at(details, 25));
    await settle();

    expect(host.widthsChange).toHaveBeenCalledTimes(1);
    expect(host.widths()).toEqual({ amount: 10, date: 15 });
    expect(announcement()).toBe(T.widthSet('Details', share(25)));
    expect(details.classList).not.toContain('resizing');
    expect(grid.classList).not.toContain('wj-grid-dragging');
    expect(inResizeMode()).toBe(false);
  });

  it('computes every frame from the widths the drag began with', async () => {
    await setUp();
    const details = groupCell('Details');

    const handle = await startDrag(details, at(details, 10));
    pointer(handle, 'pointermove', at(details, 30));
    await settle();
    pointer(handle, 'pointermove', at(details, 25));
    await settle();
    pointer(handle, 'pointerup', at(details, 25));
    await settle();

    expect(host.widths()).toEqual({ amount: 10, date: 15 });
  });

  it('keeps the edge under the pointer when the grid scrolls (#740)', async () => {
    await setUp((h) => h.widths.set({ amount: 8, date: 80 }));
    const details = groupCell('Details');
    grid.scrollLeft = grid.scrollWidth;
    await settle();
    const before = remOf(details);
    const x = at(details, before - 4);
    const handle = await startDrag(details, x);

    grid.scrollLeft -= 160;
    pointer(handle, 'pointerup', x);
    await settle();

    const { amount, date } = host.widths();
    expect(amount + date).toBeCloseTo(before - 14, 1);
  });

  it('changes only the resizable columns, down to the group minimum (CUJ 4)', async () => {
    await setUp();
    const shift = groupCell('Shift');

    await drag(shift, at(shift, 2));

    // Break stays at 6 rem; Start goes to its 5 rem minimum.
    expect(host.widths()).toEqual({ start: 5 });
    expect(remOf(headerCell('Break'))).toBeCloseTo(6, 1);
    expect(remOf(shift)).toBeCloseTo(11, 1);
  });

  it('resizes only the fragment it was grabbed on (CUJ 5)', async () => {
    await setUp();
    host.pinning.set({ phone: 'start' });
    await settle();
    const fragment = grid.querySelector<HTMLElement>('[data-wj-grid-group="contact#1"]')!;
    expect(fragment.textContent!.trim()).toBe('Contact');
    expect(remOf(fragment)).toBeCloseTo(10, 1);

    await drag(fragment, at(fragment, 14));

    expect(host.widths()).toEqual({ email: 14 });
  });

  it('a drag that ends where it began writes and announces nothing', async () => {
    await setUp();
    const details = groupCell('Details');
    const end = details.getBoundingClientRect().right;

    const handle = await startDrag(details, at(details, 26));
    pointer(handle, 'pointermove', end);
    await settle();
    pointer(handle, 'pointerup', end);
    await settle();

    expect(host.widthsChange).not.toHaveBeenCalled();
    expect(announcement()).toBe('');
  });

  it('Escape during a drag puts the columns back and announces it', async () => {
    await setUp();
    await userEvent.click(cell(3, 0));
    const details = groupCell('Details');
    const handle = await startDrag(details, at(details, 30));

    keydown({ key: 'Escape' });
    await settle();
    pointer(handle, 'pointerup', at(details, 30));
    await settle();

    expect(host.widthsChange).not.toHaveBeenCalled();
    expect(remOf(headerCell('Amount'))).toBeCloseTo(8, 1);
    expect(remOf(headerCell('Date'))).toBeCloseTo(12, 1);
    expect(announcement()).toBe(T.widthCancelled('Details', share(20)));
  });

  it('a drag on the handle does not move the group', async () => {
    await setUp();
    const before = headers();
    const details = groupCell('Details');

    await drag(details, at(details, 4));

    expect(headers()).toEqual(before);
    expect(details.classList).not.toContain('moving');
  });

  it('has no handle on a group with no resizable column', async () => {
    await setUp();

    expect(handleOf(groupCell('Info'))).toBeNull();
    expect(groupCell('Info').classList).not.toContain('resizable');
    expect(groupCell('Details').classList).toContain('resizable');
  });
});

describe('WjGrid group resizing: fit (#448, D7)', () => {
  it('a double-click fits each resizable column, writes once and announces the group (CUJ 2)', async () => {
    await setUp();
    const details = groupCell('Details');

    fakeDelays();
    await clickHandle(details);
    await clickHandle(details);
    handleOf(details).dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
    await settle();
    await elapse();

    expect(host.widthsChange).toHaveBeenCalledTimes(1);
    const { amount, date } = host.widths();
    expect(Object.keys(host.widths()).sort()).toEqual(['amount', 'date']);
    expect(amount).toBeLessThan(8);
    expect(date).toBeLessThan(12);
    expect(announcement()).toBe(T.widthFitted('Details', share(amount + date)));
  });

  it('a double-click after a drag does not fit', async () => {
    await setUp();
    const details = groupCell('Details');
    await drag(details, at(details, 25));

    await clickHandle(details);
    handleOf(details).dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
    await settle();

    expect(host.widthsChange).toHaveBeenCalledTimes(1);
  });
});

const enterMode = (): Promise<void> => press('{Control>}{Enter}{/Control}');

/** Focuses a group cell, as a click does. */
async function focusGroup(header: string): Promise<HTMLElement> {
  const group = groupCell(header);
  await userEvent.click(group);
  await settle();
  return group;
}

describe('WjGrid group resizing: resize mode (#448, PR 2)', () => {
  it('describes a resizable group cell by the resize hint and its shortcut', async () => {
    await setUp();

    // Its width items give it a group menu too (#449).
    expect(description(groupCell('Details'))).toBe(`${T.resizeHint} | ${T.groupMenuHint}`);
    expect(groupCell('Details').getAttribute('aria-keyshortcuts')).toBe(
      'Control+Enter Alt+ArrowDown Shift+F10',
    );
    // Not resizable: only its pin items give it a menu (#449, D4).
    expect(description(groupCell('Info'))).toBe(T.groupMenuHint);
    expect(groupCell('Info').getAttribute('aria-keyshortcuts')).toBe('Alt+ArrowDown Shift+F10');
  });

  it('Ctrl+Enter enters, arrows share the width, Escape puts it back (CUJ 3)', async () => {
    await setUp();
    const details = await focusGroup('Details');

    await enterMode();
    expect(inResizeMode()).toBe(true);
    expect(details.classList).toContain('resizing');
    expect(announcement()).toBe(
      `${T.resizeStarted('Details')} ${T.columnWidth('Details', share(20))}`,
    );

    fakeDelays();
    await press('{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(remOf(details)).toBeCloseTo(21.5, 1);
    expect(remOf(headerCell('Amount'))).toBeCloseTo(8.6, 1);
    expect(remOf(headerCell('Date'))).toBeCloseTo(12.9, 1);
    await elapse(300);
    expect(announcement()).toBe(T.columnWidth('Details', share(21.5)));

    await press('{Escape}');

    expect(inResizeMode()).toBe(false);
    expect(host.widthsChange).not.toHaveBeenCalled();
    expect(remOf(headerCell('Amount'))).toBeCloseTo(8, 1);
    expect(remOf(headerCell('Date'))).toBeCloseTo(12, 1);
    expect(announcement()).toBe(T.widthCancelled('Details', share(20)));
    expect(active()).toBe(details);
  });

  it('Enter writes the shared widths once and keeps focus on the group cell', async () => {
    await setUp();
    const details = await focusGroup('Details');
    await enterMode();

    await press('{Shift>}{ArrowRight}{/Shift}');
    await press('{Enter}');

    expect(host.widthsChange).toHaveBeenCalledTimes(1);
    const { amount, date } = host.widths();
    expect(amount + date).toBe(24);
    expect(amount).toBeCloseTo(9.6, 1);
    expect(inResizeMode()).toBe(false);
    expect(active()).toBe(details);
    expect(announcement()).toBe(T.widthSet('Details', share(24)));
  });

  it('Home goes to the group minimum and announces it at once', async () => {
    await setUp();
    await focusGroup('Shift');
    await enterMode();

    await press('{Home}');
    expect(announcement()).toBe(T.widthMinimum('Shift'));
    await press('{Enter}');

    // Break does not resize: only Start goes to its 5 rem minimum.
    expect(host.widths()).toEqual({ start: 5 });
  });

  it('End fits each resizable column; Enter writes them once', async () => {
    await setUp();
    await focusGroup('Details');
    await enterMode();

    await press('{End}');
    expect(host.widthsChange).not.toHaveBeenCalled();
    await press('{Enter}');

    expect(host.widthsChange).toHaveBeenCalledTimes(1);
    const { amount, date } = host.widths();
    expect(amount).toBeLessThan(8);
    expect(date).toBeLessThan(12);
  });

  it('Delete removes the entries of the group columns only, in one write (D8)', async () => {
    await setUp((h) => h.widths.set({ name: 12, amount: 10, date: 15 }));
    await focusGroup('Details');
    await enterMode();

    await press('{Delete}');

    expect(host.widthsChange).toHaveBeenCalledTimes(1);
    expect(host.widths()).toEqual({ name: 12 });
    expect(inResizeMode()).toBe(false);
    expect(announcement()).toBe(T.widthReset('Details'));
  });

  it('Tab and focus leaving the group cell confirm', async () => {
    await setUp();
    await focusGroup('Details');
    await enterMode();
    await press('{ArrowRight}{ArrowRight}');
    await press('{Tab}');

    expect(host.widthsChange).toHaveBeenCalledTimes(1);
    expect(inResizeMode()).toBe(false);

    await focusGroup('Contact');
    await enterMode();
    await press('{ArrowRight}');
    active().blur();
    await settle();

    expect(host.widthsChange).toHaveBeenCalledTimes(2);
    expect(inResizeMode()).toBe(false);
  });

  it('Ctrl+Enter on a group with no resizable column does nothing', async () => {
    await setUp();
    await focusGroup('Info');

    await enterMode();

    expect(inResizeMode()).toBe(false);
  });

  it('a click on the handle focuses the group cell and enters resize mode', async () => {
    await setUp();
    const details = groupCell('Details');
    const before = headers();

    fakeDelays();
    await clickHandle(details);

    expect(inResizeMode()).toBe(true);
    expect(active()).toBe(details);
    expect(headers()).toEqual(before);
    expect(announcement()).toBe('');
    await elapse(300);
    expect(announcement()).toBe(
      `${T.resizeStarted('Details')} ${T.columnWidth('Details', share(20))}`,
    );
  });

  it('a press on a header cell places the group edge and confirms', async () => {
    await setUp();
    const details = groupCell('Details');
    await clickHandle(details);

    const target = headerCell('Break');
    pointer(target, 'pointerdown', at(details, 25));
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    await settle();

    expect(host.widths()).toEqual({ amount: 10, date: 15 });
    expect(inResizeMode()).toBe(false);
    expect(announcement()).toBe(T.widthSet('Details', share(25)));
  });
});
