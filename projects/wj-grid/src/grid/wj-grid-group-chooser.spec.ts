import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_EN,
  WjGrid,
  WjGridApi,
  WjGridColumn,
  WjGridColumnGroup,
  WjGridPin,
} from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import {
  active,
  announcement,
  chooserAnnouncement,
  description,
  findItem,
  gridElement,
  groupCell,
  headerCell,
  headers,
  item,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';

/*
 * Column groups in the column chooser (#450): group rows over each run, their tri-state boxes,
 * columns hidden by their group's state, and Hide group in the group cell's menu. "Details" spans
 * Amount and Date, both hideable; "Info" spans Note, which cannot be hidden; "Shift" is
 * collapsible, closed at first, showing Start when open and Hours when closed.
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
  { id: 'name', header: 'Name', field: 'name', rowHeader: true },
  { id: 'amount', header: 'Amount', field: 'amount', columnGroup: 'details', hideable: true },
  { id: 'date', header: 'Date', field: 'date', columnGroup: 'details', hideable: true },
  { id: 'note', header: 'Note', field: 'note', columnGroup: 'info' },
  {
    id: 'start',
    header: 'Start',
    field: 'start',
    columnGroup: 'shift',
    showWhen: 'open',
    hideable: true,
  },
  {
    id: 'hours',
    header: 'Hours',
    field: 'hours',
    columnGroup: 'shift',
    showWhen: 'closed',
    hideable: true,
  },
];

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="Payments"
      [style.height.rem]="20"
      [style.width.rem]="80"
      [columns]="columns"
      [columnGroups]="groups"
      [rows]="rows"
      [rowId]="rowId"
      [pinColumns]="true"
      [pinning]="pinning()"
      [(visibility)]="visibility"
      [(openColumnGroups)]="openGroups"
      (visibilityChange)="visibilityWrites = visibilityWrites + 1"
      (apiReady)="api = $event"
    />
  `,
})
class GroupChooserHost {
  readonly columns = COLUMNS;
  readonly groups = GROUPS;
  readonly rows = ROWS;
  readonly rowId = (row: Row): number => row.id;
  readonly pinning = signal<Readonly<Record<string, WjGridPin>>>({});
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  readonly openGroups = signal<Readonly<Record<string, boolean>>>({});
  visibilityWrites = 0;
  api: WjGridApi<Row> | undefined;
}

let fixture: ComponentFixture<GroupChooserHost>;
let host: GroupChooserHost;
let grid: HTMLElement;

async function setUp(configure: (h: GroupChooserHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(GroupChooserHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  grid = gridElement();
}

async function openChooser(): Promise<void> {
  host.api!.openColumnChooser();
  await settle();
}

function dialog(): HTMLDialogElement | null {
  return grid.querySelector('dialog');
}

/** The boxes of a group's rows, one per run. */
function groupBoxes(groupId: string): HTMLInputElement[] {
  return Array.from(
    grid.querySelectorAll<HTMLInputElement>(`[data-group^="${groupId}:"] > .group-row input`),
  );
}

function groupBox(groupId: string): HTMLInputElement {
  return groupBoxes(groupId)[0];
}

function box(id: string): HTMLInputElement {
  return grid.querySelector<HTMLInputElement>(`[data-row="${id}"] input`)!;
}

/** The list as text: `Details[Amount Date]` for a group row and its run. */
function listText(list: Element = grid.querySelector('dialog .list')!): string {
  return Array.from(list.children)
    .map((entry) => {
      if (entry.matches('.group')) {
        const header = entry.querySelector('.group-header')!.textContent!.trim();
        return `${header}[${listText(entry.querySelector(':scope > .nested')!)}]`;
      }
      return entry.querySelector('.header')!.textContent!.trim();
    })
    .join(' ');
}

describe('WjGrid groups in the column chooser (#450)', () => {
  afterEach(() => {
    if (dialog()?.open) {
      dialog()!.close();
    }
  });

  it('lists a group row above each run, in display order (D1)', async () => {
    await setUp();
    await openChooser();

    expect(listText()).toBe('Name Details[Amount Date] Info[Note] Shift[Start Hours]');
  });

  it('unticking a group hides its columns in one write, and ticking shows them (CUJ 1)', async () => {
    await setUp();
    await openChooser();

    await userEvent.click(groupBox('details'));
    await settle();

    expect(host.visibility()).toEqual({ amount: false, date: false });
    expect(host.visibilityWrites).toBe(1);
    expect(box('amount').checked).toBe(false);
    expect(groupBox('details').checked).toBe(false);
    expect(chooserAnnouncement()).toBe(T.groupHidden('Details'));

    await userEvent.click(groupBox('details'));
    await settle();

    expect(host.visibility()).toEqual({ amount: true, date: true });
    expect(chooserAnnouncement()).toBe(T.groupShown('Details'));
  });

  it('reads mixed with one column hidden, and ticking writes only that column (CUJ 2)', async () => {
    await setUp((h) => h.visibility.set({ date: false }));
    await openChooser();

    expect(groupBox('details').indeterminate).toBe(true);
    await userEvent.click(groupBox('details'));
    await settle();

    expect(host.visibility()).toEqual({ date: true });
    expect(groupBox('details').indeterminate).toBe(false);
    expect(groupBox('details').checked).toBe(true);
  });

  it('gives a group with no column to hide an aria-disabled box (D4)', async () => {
    await setUp();
    await openChooser();

    const info = groupBox('info');
    expect(info.getAttribute('aria-disabled')).toBe('true');
    expect(description(info)).toBe(T.chooserCannotHide);
  });

  it('a collapse-hidden column reads unchecked, and ticking it opens its group (CUJ 3)', async () => {
    await setUp();
    await openChooser();
    const start = box('start');

    expect(start.checked).toBe(false);
    expect(description(start)).toBe(T.chooserHiddenByCollapse);
    expect(groupBox('shift').checked).toBe(true);
    await userEvent.click(start);
    await settle();

    expect(host.openGroups()).toEqual({ shift: true });
    expect(host.visibility()).toEqual({});
    expect(headers()).toContain('Start');
    expect(headers()).not.toContain('Hours');
    expect(box('start').checked).toBe(true);
    expect(box('hours').checked).toBe(false);
    expect(chooserAnnouncement()).toBe(T.chooserShownOpening('Start', 'Shift'));
  });

  it('ticking a collapse-hidden column the user hid shows it too (D5)', async () => {
    await setUp((h) => {
      h.visibility.set({ start: false });
    });
    await openChooser();

    await userEvent.click(box('start'));
    await settle();

    expect(host.visibility()).toEqual({ start: true });
    expect(host.openGroups()).toEqual({ shift: true });
  });

  it('gives a group split by a pin one row per run, sharing one state (CUJ 4)', async () => {
    await setUp((h) => h.pinning.set({ amount: 'start' }));
    await openChooser();

    expect(listText()).toBe('Details[Amount] Name Details[Date] Info[Note] Shift[Start Hours]');
    const [pinned, unpinned] = groupBoxes('details');
    await userEvent.click(unpinned);
    await settle();

    expect(host.visibility()).toEqual({ amount: false, date: false });
    expect(pinned.checked).toBe(false);
  });
});

describe('WjGrid Hide group (#450, D7)', () => {
  it('hides the group from its menu, focus on the header now in its place (CUJ 6)', async () => {
    await setUp();
    await userEvent.click(groupCell('Details'));
    await settle();

    await press('{Alt>}{ArrowDown}{/Alt}');
    await userEvent.click(item(T.menuHideGroup('Details')));
    await settle();

    expect(host.visibility()).toEqual({ amount: false, date: false });
    expect(headers()).not.toContain('Amount');
    expect(active()).toBe(headerCell('Note'));
    await expect.poll(announcement).toBe(T.groupHidden('Details'));
  });

  it('is not offered for a group with no column the user can hide', async () => {
    await setUp();
    await userEvent.click(groupCell('Info'));
    await settle();

    await press('{Alt>}{ArrowDown}{/Alt}');

    expect(findItem(T.menuHideGroup('Info'))).toBeUndefined();
  });
});

/*
 * Group rows that move their run (#450, D6, D9). "People" is kept together and holds the kept
 * group "Contact" (Phone, Email) and City; "Details" is not kept and is split by Note.
 */

const MOVE_GROUPS: WjGridColumnGroup[] = [
  { id: 'people', header: 'People', keepTogether: true },
  { id: 'contact', header: 'Contact', parent: 'people', keepTogether: true },
  { id: 'details', header: 'Details' },
];

const MOVE_COLUMNS: readonly WjGridColumn<Row>[] = [
  { id: 'name', header: 'Name', field: 'name' },
  { id: 'phone', header: 'Phone', field: 'note', columnGroup: 'contact' },
  { id: 'email', header: 'Email', field: 'note', columnGroup: 'contact' },
  { id: 'city', header: 'City', field: 'note', columnGroup: 'people' },
  { id: 'amount', header: 'Amount', field: 'amount', columnGroup: 'details', hideable: true },
  { id: 'note', header: 'Note', field: 'note' },
  { id: 'date', header: 'Date', field: 'date', columnGroup: 'details', hideable: true },
];

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="Payments"
      [style.height.rem]="20"
      [style.width.rem]="80"
      [columns]="columns"
      [columnGroups]="groups"
      [rows]="rows"
      [rowId]="rowId"
      [reorderColumns]="true"
      [(order)]="order"
      [(visibility)]="visibility"
      (apiReady)="api = $event"
    />
  `,
})
class GroupMoveHost {
  readonly columns = MOVE_COLUMNS;
  readonly groups = MOVE_GROUPS;
  readonly rows = ROWS;
  readonly rowId = (row: Row): number => row.id;
  readonly order = signal<readonly string[]>([]);
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  api: WjGridApi<Row> | undefined;
}

let moveFixture: ComponentFixture<GroupMoveHost>;

async function openMoves(
  configure: (h: GroupMoveHost) => void = () => undefined,
): Promise<GroupMoveHost> {
  moveFixture = TestBed.createComponent(GroupMoveHost);
  useGrid(moveFixture);
  const moveHost = moveFixture.componentInstance;
  configure(moveHost);
  await settle();
  grid = gridElement();
  moveHost.api!.openColumnChooser();
  await settle();
  return moveHost;
}

/** A group row's move button, by the group and the run's first column. */
function groupMove(key: string, direction: 'up' | 'down'): HTMLElement {
  return grid.querySelector<HTMLElement>(
    `[data-group="${key}"] > .group-row [data-move="${direction}"]`,
  )!;
}

describe('WjGrid group moves in the column chooser (#450, D6)', () => {
  afterEach(() => {
    if (dialog()?.open) {
      dialog()!.close();
    }
  });

  it('moves a kept group as a block, keeps the focus and announces it (CUJ 5)', async () => {
    const moveHost = await openMoves();
    const down = groupMove('contact:phone', 'down');

    await userEvent.click(down);
    await settle();

    expect(moveHost.order()).toEqual(['name', 'city', 'phone', 'email', 'amount', 'note', 'date']);
    expect(listText()).toBe(
      'Name People[City Contact[Phone Email]] Details[Amount] Note Details[Date]',
    );
    expect(document.activeElement).toBe(groupMove('contact:phone', 'down'));
    expect(chooserAnnouncement()).toBe(T.chooserPosition('Contact', 3, 7));
  });

  it('a kept outer group stops an inner group, and its button names it', async () => {
    await openMoves();
    const up = groupMove('contact:phone', 'up');

    expect(up.getAttribute('aria-disabled')).toBe('true');
    expect(description(up)).toBe(T.keptInGroup('People'));
    expect(groupMove('people:phone', 'up').getAttribute('aria-disabled')).toBeNull();
  });

  it('moving a split run next to the rest merges them, focus on the merged row (D9)', async () => {
    await openMoves();

    await userEvent.click(groupMove('details:date', 'up'));
    await settle();

    expect(listText()).toBe('Name People[Contact[Phone Email] City] Details[Amount Date] Note');
    expect(document.activeElement).toBe(groupMove('details:amount', 'up'));
    expect(chooserAnnouncement()).toBe(T.chooserPosition('Details', 5, 7));
  });

  it('moves a run whose columns are hidden, among the declared columns', async () => {
    const moveHost = await openMoves((h) => h.visibility.set({ amount: false }));

    await userEvent.click(groupMove('details:amount', 'down'));
    await settle();

    expect(moveHost.order()).toEqual(['name', 'phone', 'email', 'city', 'note', 'amount', 'date']);
    expect(listText()).toBe('Name People[Contact[Phone Email] City] Note Details[Amount Date]');
  });
});
