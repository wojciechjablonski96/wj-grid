import { Component, TemplateRef, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_EN,
  WjGrid,
  WjGridColumn,
  WjGridApi,
  WjGridColumnGroup,
  WjGridColumnGroupLabelContext,
  WjGridPin,
} from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import {
  active,
  announcement,
  chooserButton,
  description,
  gridElement,
  groupCell,
  headerCell,
  headerRow,
  headers,
  inMoveMode,
  inResizeMode,
  item,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';

/*
 * Column groups (#264) in the grid, in a real browser: the group rows, their ARIA, focus and the
 * keys, pinning. The plan and the key model are in column-groups.spec.ts and
 * group-navigation.spec.ts.
 */

const T = WJ_GRID_EN.texts;

interface Item {
  id: number;
}

function column(id: string, header: string, columnGroup?: string): WjGridColumn<Item> {
  return {
    id,
    header,
    value: (row) => `${header}${row.id}`,
    width: 8,
    resizable: true,
    columnGroup,
  };
}

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="Shifts"
      [style.height.rem]="20"
      [style.width.rem]="40"
      [columns]="columns"
      [columnGroups]="groups()"
      [rows]="rows"
      [rowId]="rowId"
      [pinColumns]="true"
      [reorderColumns]="true"
      [(pinning)]="pinning"
    />
  `,
})
class GroupsHost {
  readonly columns: readonly WjGridColumn<Item>[] = [
    column('name', 'Name'),
    column('phone', 'Phone', 'contact'),
    column('email', 'Email', 'contact'),
    column('start', 'Start', 'shift'),
    column('end', 'End', 'shift'),
  ];
  readonly groups = signal<readonly WjGridColumnGroup[]>([
    { id: 'contact', header: 'Contact' },
    { id: 'shift', header: 'Shift' },
  ]);
  readonly rows: Item[] = Array.from({ length: 5 }, (_, id) => ({ id }));
  readonly rowId = (row: Item): number => row.id;
  readonly pinning = signal<Readonly<Record<string, WjGridPin>>>({});
}

let fixture: ComponentFixture<GroupsHost>;
let host: GroupsHost;
let grid: HTMLElement;

async function setUp(): Promise<void> {
  fixture = TestBed.createComponent(GroupsHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  await settle();
  grid = gridElement();
}

/** The texts of the group headers, in order. */
function groupTexts(): string[] {
  return Array.from(grid.querySelectorAll('[data-wj-grid-group]'), (group) =>
    group.textContent!.trim(),
  );
}

describe('WjGrid column groups (#264)', () => {
  it('draws a group row above the leaf row, the body rows counted after both', async () => {
    await setUp();

    expect(groupTexts()).toEqual(['Contact', 'Shift']);
    expect(headerRow(1).getAttribute('role')).toBe('row');
    expect(headerRow(2).contains(headerCell('Name'))).toBe(true);
    expect(grid.querySelector('[role=grid]')!.getAttribute('aria-rowcount')).toBe('7');
    expect(grid.querySelector('[data-row="1"]')!.closest('[role=row]')!.ariaRowIndex).toBe('3');
  });

  it('gives a group header its first column and span, and hides the spacer', async () => {
    await setUp();
    const contact = groupCell('Contact');

    expect(contact.getAttribute('role')).toBe('columnheader');
    expect(contact.getAttribute('aria-colindex')).toBe('2');
    expect(contact.getAttribute('aria-colspan')).toBe('2');
    expect(contact.hasAttribute('aria-sort')).toBe(false);
    expect(headerRow(1).querySelector('.spacer')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('is as wide as the columns it spans', async () => {
    await setUp();
    const spanned =
      headerCell('Phone').getBoundingClientRect().width +
      headerCell('Email').getBoundingClientRect().width;

    expect(groupCell('Contact').getBoundingClientRect().width).toBeCloseTo(spanned, 0);
  });

  it('moves focus up to the group, across the group row and back down', async () => {
    await setUp();
    headerCell('Email').focus();
    await settle();

    await press('{ArrowUp}');
    expect(active()).toBe(groupCell('Contact'));
    expect(active().tabIndex).toBe(0);

    await press('{ArrowRight}');
    expect(active()).toBe(groupCell('Shift'));

    await press('{ArrowDown}');
    expect(active()).toBe(headerCell('Start'));
  });

  it('keeps the column a group was entered from, going back down', async () => {
    await setUp();
    headerCell('Email').focus();
    await settle();

    await press('{ArrowUp}');
    await press('{ArrowDown}');

    expect(active()).toBe(headerCell('Email'));
  });

  it('focuses a group header that is clicked', async () => {
    await setUp();

    await userEvent.click(groupCell('Shift'));
    await settle();

    expect(active()).toBe(groupCell('Shift'));
    expect(groupCell('Contact').tabIndex).toBe(-1);
  });

  it('draws a group cut by a pinned column once per piece, the stuck piece stuck', async () => {
    await setUp();

    host.pinning.set({ end: 'start' });
    await settle();

    expect(groupTexts()).toEqual(['Shift', 'Contact', 'Shift']);
    expect(groupCell('Shift').classList).toContain('stuck');
  });

  it('styles and describes every piece of a split group, pinned or not (#451)', async () => {
    await setUp();
    host.groups.set([
      { id: 'contact', header: 'Contact' },
      { id: 'shift', header: 'Shift', headerCellClass: 'warm', headerDescription: 'The hours' },
    ]);

    host.pinning.set({ end: 'start' });
    await settle();

    const pieces = Array.from(grid.querySelectorAll<HTMLElement>('[data-wj-grid-group]')).filter(
      (cell) => cell.textContent!.trim() === 'Shift',
    );
    expect(pieces).toHaveLength(2);
    for (const piece of pieces) {
      expect(piece.classList).toContain('warm');
      expect(piece.classList).toContain('group-cell');
      expect(description(piece).split(' | ')[0]).toBe('The hours');
    }
    expect(pieces[0].classList).toContain('stuck');
    expect(groupCell('Contact').classList).not.toContain('warm');
    expect(grid.querySelectorAll('[id$="-description-group-shift"]')).toHaveLength(1);
  });

  it('draws no group row without groups', async () => {
    await setUp();

    host.groups.set([]);
    await settle();

    expect(groupTexts()).toEqual([]);
    expect(headerRow(1).contains(headerCell('Name'))).toBe(true);
  });

  // Amended by #447: outside a mode a mouse press on a group cell can drag the group.
  describe('a press on a group header confirms a mode (D10, amended by #447)', () => {
    it('confirms move mode, keeping the order shown and sorting nothing', async () => {
      await setUp();
      await startFromMenu('Phone', T.menuMove);
      await press('{ArrowRight}');
      expect(inMoveMode()).toBe(true);

      await userEvent.click(groupCell('Shift'));
      await settle();

      expect(inMoveMode()).toBe(false);
      expect(headers().slice(2)).toEqual(['Name', 'Email', 'Phone', 'Start', 'End']);
      expect(headerCell('Start').getAttribute('aria-sort')).toBeNull();
    });

    it('confirms resize mode', async () => {
      await setUp();
      await startFromMenu('Phone', T.menuResize);
      expect(inResizeMode()).toBe(true);

      await userEvent.click(groupCell('Shift'));
      await settle();

      expect(inResizeMode()).toBe(false);
    });
  });
});

/** Chooses the menu item `label` from the menu of the header `name`. */
async function startFromMenu(name: string, label: string): Promise<void> {
  headerCell(name).focus();
  await settle();
  await press('{Alt>}{ArrowDown}{/Alt}');
  await userEvent.click(item(label));
  await settle();
}

/** CUJ 5: "Shift" shows Start and End when open, Break always, Hours when closed. */
@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="Shifts"
      [style.height.rem]="20"
      [style.width.rem]="60"
      [columns]="columns"
      [columnGroups]="groups"
      [rows]="rows"
      [rowId]="rowId"
      [openColumnGroups]="openGroups()"
      [(visibility)]="visibility"
      (openColumnGroupsChange)="onOpenGroups($event)"
      (apiReady)="api = $event"
    />
  `,
})
class CollapseHost {
  readonly columns: readonly WjGridColumn<Item>[] = [
    column('name', 'Name'),
    { ...column('start', 'Start', 'shift'), showWhen: 'open', hideable: true },
    { ...column('end', 'End', 'shift'), showWhen: 'open', hideable: true },
    { ...column('break', 'Break', 'shift'), hideable: true },
    { ...column('hours', 'Hours', 'shift'), showWhen: 'closed', hideable: true },
  ];
  readonly groups: readonly WjGridColumnGroup[] = [{ id: 'shift', header: 'Shift' }];
  readonly rows: Item[] = Array.from({ length: 5 }, (_, id) => ({ id }));
  readonly rowId = (row: Item): number => row.id;
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  readonly openGroups = signal<Readonly<Record<string, boolean>>>({});
  api: WjGridApi<Item> | undefined;
  /** Each write of the grid to `openColumnGroups`. */
  readonly writes: Readonly<Record<string, boolean>>[] = [];

  onOpenGroups(value: Readonly<Record<string, boolean>>): void {
    this.writes.push(value);
    this.openGroups.set(value);
  }
}

describe('WjGrid collapsible column groups (#264, PR 2)', () => {
  let collapse: ComponentFixture<CollapseHost>;
  let collapseHost: CollapseHost;

  async function setUpCollapse(): Promise<void> {
    collapse = TestBed.createComponent(CollapseHost);
    useGrid(collapse);
    collapseHost = collapse.componentInstance;
    await settle();
  }

  /** Focus on "Shift", entered from its column `from`. */
  async function focusShift(from = 'Break'): Promise<void> {
    headerCell(from).focus();
    await settle();
    await press('{ArrowUp}');
  }

  it('starts closed: Break and Hours shown, aria-expanded false (CUJ 5)', async () => {
    await setUpCollapse();

    expect(headers()).toEqual(['Shift', 'Name', 'Break', 'Hours']);
    expect(groupCell('Shift').getAttribute('aria-expanded')).toBe('false');
  });

  it('Enter opens the group once, announces it and keeps focus on it (CUJ 5)', async () => {
    await setUpCollapse();
    await focusShift();

    await press('{Enter}');
    await settle();

    expect(collapseHost.writes).toEqual([{ shift: true }]);
    expect(headers()).toEqual(['Shift', 'Name', 'Start', 'End', 'Break']);
    expect(groupCell('Shift').getAttribute('aria-expanded')).toBe('true');
    expect(announcement()).toBe('Shift expanded, 3 columns shown');
    expect(active()).toBe(groupCell('Shift'));

    await press('{Enter}');
    await settle();

    expect(headers()).toEqual(['Shift', 'Name', 'Break', 'Hours']);
    expect(announcement()).toBe('Shift collapsed, 2 columns shown');
  });

  it('a click on the toggle opens the group and sorts nothing', async () => {
    await setUpCollapse();

    await userEvent.click(groupCell('Shift').querySelector<HTMLElement>('.group-toggle')!);
    await settle();

    expect(collapseHost.openGroups()).toEqual({ shift: true });
    expect(active()).toBe(groupCell('Shift'));
  });

  it('does not apply once Break and Hours are hidden (CUJ 6)', async () => {
    await setUpCollapse();

    collapseHost.visibility.set({ break: false, hours: false });
    await settle();
    await focusShift('Start');
    await press('{Enter}');
    await settle();

    expect(collapseHost.writes).toEqual([]);
    expect(groupCell('Shift').hasAttribute('aria-expanded')).toBe(false);
    expect(groupCell('Shift').querySelector('.group-toggle')).toBeNull();
    expect(headers()).toEqual(['Shift', 'Name', 'Start', 'End']);
  });

  it('says in the chooser which columns the state hides, and Reset closes the group', async () => {
    await setUpCollapse();
    collapseHost.openGroups.set({ shift: true });
    await settle();

    collapseHost.api!.openColumnChooser();
    await settle();
    const hours = document.querySelector<HTMLElement>('[data-row="hours"] input')!;
    expect(description(hours)).toBe(T.chooserHiddenByCollapse);

    await userEvent.click(chooserButton(T.chooserReset));
    await settle();

    expect(collapseHost.openGroups()).toEqual({});
    expect(headers()).toEqual(['Shift', 'Name', 'Break', 'Hours']);
  });
});

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="Shifts"
      [style.height.rem]="20"
      [style.width.rem]="60"
      [columns]="columns"
      [columnGroups]="groups"
      [rows]="rows"
      [rowId]="rowId"
      [pinColumns]="true"
      [reorderColumns]="true"
      [order]="order()"
      [(pinning)]="pinning"
      (orderChange)="onOrder($event)"
    />
  `,
})
class KeptHost {
  readonly columns: readonly WjGridColumn<Item>[] = [
    column('name', 'Name'),
    column('phone', 'Phone', 'contact'),
    column('email', 'Email', 'contact'),
    column('start', 'Start'),
    column('end', 'End'),
  ];
  readonly groups: readonly WjGridColumnGroup[] = [
    { id: 'contact', header: 'Contact', keepTogether: true },
  ];
  readonly rows: Item[] = Array.from({ length: 5 }, (_, id) => ({ id }));
  readonly rowId = (row: Item): number => row.id;
  readonly order = signal<readonly string[]>(['phone', 'name', 'email', 'start', 'end']);
  readonly pinning = signal<Readonly<Record<string, WjGridPin>>>({});
  /** Each write of the grid to `order`. */
  readonly writes: (readonly string[])[] = [];

  onOrder(value: readonly string[]): void {
    this.writes.push(value);
    this.order.set(value);
  }
}

describe('WjGrid kept column groups (#447)', () => {
  let kept: KeptHost;

  async function setUpKept(): Promise<void> {
    const fixture = TestBed.createComponent(KeptHost);
    useGrid(fixture);
    kept = fixture.componentInstance;
    await settle();
    grid = gridElement();
  }

  /** The leaf headers, without the group row. */
  function leaves(): string[] {
    return headers().filter((text) => text !== 'Contact');
  }

  /** Move column, from the menu of the header `name`. */
  async function startMove(name: string): Promise<void> {
    headerCell(name).focus();
    await settle();
    await press('{Alt>}{ArrowDown}{/Alt}');
    await userEvent.click(item(T.menuMove));
    await settle();
  }

  it('shows a saved split order with the group in one run, and writes nothing', async () => {
    await setUpKept();

    expect(leaves()).toEqual(['Phone', 'Email', 'Name', 'Start', 'End']);
    expect(groupTexts()).toEqual(['Contact']);
    expect(kept.writes).toEqual([]);
  });

  it('Enter with no move writes nothing', async () => {
    await setUpKept();
    await startMove('Start');

    await press('{Enter}');

    expect(inMoveMode()).toBe(false);
    expect(kept.writes).toEqual([]);
  });

  it('the first confirmed move writes the arranged order', async () => {
    await setUpKept();
    await startMove('Start');

    await press('{ArrowRight}');
    await press('{Enter}');

    expect(kept.writes).toEqual([['phone', 'email', 'name', 'end', 'start']]);
  });

  it('a pinned member splits the group per side; unpinning brings it back', async () => {
    await setUpKept();

    kept.pinning.set({ email: 'start' });
    await settle();
    expect(leaves()).toEqual(['Email', 'Phone', 'Name', 'Start', 'End']);
    expect(groupTexts()).toEqual(['Contact', 'Contact']);

    kept.pinning.set({});
    await settle();
    expect(leaves()).toEqual(['Phone', 'Email', 'Name', 'Start', 'End']);
    expect(kept.writes).toEqual([]);
  });
});

/** CUJ 5: "Person" (kept) holds "Contact" and "Address", neither kept. */
@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="People"
      [style.height.rem]="20"
      [style.width.rem]="60"
      [columns]="columns"
      [columnGroups]="groups"
      [rows]="rows"
      [rowId]="rowId"
      [reorderColumns]="true"
      [(order)]="order"
    />
  `,
})
class NestedHost {
  readonly columns: readonly WjGridColumn<Item>[] = [
    column('name', 'Name'),
    column('phone', 'Phone', 'contact'),
    column('email', 'Email', 'contact'),
    column('street', 'Street', 'address'),
    column('city', 'City', 'address'),
    column('notes', 'Notes'),
  ];
  readonly groups: readonly WjGridColumnGroup[] = [
    { id: 'person', header: 'Person', keepTogether: true },
    { id: 'contact', header: 'Contact', parent: 'person' },
    { id: 'address', header: 'Address', parent: 'person' },
  ];
  readonly rows: Item[] = Array.from({ length: 5 }, (_, id) => ({ id }));
  readonly rowId = (row: Item): number => row.id;
  readonly order = signal<readonly string[]>([]);
}

describe('WjGrid group moves (#447)', () => {
  /** The leaf headers: the last header row. */
  function leaves(): string[] {
    return Array.from(
      grid.querySelectorAll<HTMLElement>('[data-wj-grid-cell][data-row="0"]'),
      (cell) => cell.textContent!.trim(),
    );
  }

  it('offers Move group for each group of the chain, innermost first', async () => {
    const fixture = TestBed.createComponent(NestedHost);
    useGrid(fixture);
    await settle();
    grid = gridElement();
    headerCell('Phone').focus();
    await settle();
    await press('{Alt>}{ArrowDown}{/Alt}');

    expect(item(T.menuMoveGroup('Contact'))).toBeTruthy();
    expect(item(T.menuMoveGroup('Person'))).toBeTruthy();
    const labels = Array.from(document.querySelectorAll('[role=menuitem]'), (node) =>
      node.textContent!.trim(),
    );
    expect(labels.indexOf(T.menuMoveGroup('Contact'))).toBeLessThan(
      labels.indexOf(T.menuMoveGroup('Person')),
    );
    await press('{Escape}');
  });

  it('moves a group only inside its nearest kept ancestor (CUJ 5)', async () => {
    const fixture = TestBed.createComponent(NestedHost);
    useGrid(fixture);
    await settle();
    grid = gridElement();
    await startFromMenu('Phone', T.menuMoveGroup('Contact'));

    // Address is not kept: Contact steps one column at a time, across it.
    await press('{ArrowRight}');
    expect(leaves()).toEqual(['Name', 'Street', 'Phone', 'Email', 'City', 'Notes']);
    await press('{ArrowRight}');
    expect(leaves()).toEqual(['Name', 'Street', 'City', 'Phone', 'Email', 'Notes']);
    await press('{End}');
    expect(leaves()).toEqual(['Name', 'Street', 'City', 'Phone', 'Email', 'Notes']);
    await expect.poll(announcement).toContain(T.keptInGroup('Person'));

    await press('{Enter}');
    expect(fixture.componentInstance.order()).toEqual([
      'name',
      'street',
      'city',
      'phone',
      'email',
      'notes',
    ]);
  });

  it('a plain group the user split moves only the fragment of its origin', async () => {
    await setUp();
    await startFromMenu('Phone', T.menuMove);
    await press('{ArrowRight}');
    await press('{ArrowRight}');
    await press('{Enter}');
    expect(leaves()).toEqual(['Name', 'Email', 'Start', 'Phone', 'End']);

    await startFromMenu('Email', T.menuMoveGroup('Contact'));
    await press('{ArrowLeft}');
    await press('{Enter}');

    expect(leaves()).toEqual(['Email', 'Name', 'Start', 'Phone', 'End']);
  });
});

/** #451 PR 2: "Shift" with a label template, a badge after the header; Hours shows when closed. */
@Component({
  imports: [WjGrid],
  template: `
    <ng-template #badge let-header let-open="isOpen">
      {{ header }} <b class="badge" [attr.data-open]="open">3</b>
    </ng-template>
    <ng-template #withButton let-header>
      {{ header }} <button type="button">Go</button>
    </ng-template>
    <wj-grid
      ariaLabel="Shifts"
      [style.height.rem]="20"
      [style.width.rem]="50"
      [columns]="columns"
      [columnGroups]="groups()"
      [rows]="rows"
      [rowId]="rowId"
      [pinColumns]="true"
      [reorderColumns]="true"
    />
  `,
})
class LabelHost {
  readonly badge = viewChild.required<TemplateRef<WjGridColumnGroupLabelContext>>('badge');
  readonly withButton =
    viewChild.required<TemplateRef<WjGridColumnGroupLabelContext>>('withButton');
  readonly columns: readonly WjGridColumn<Item>[] = [
    column('name', 'Name'),
    column('start', 'Start', 'shift'),
    column('end', 'End', 'shift'),
    { ...column('hours', 'Hours', 'shift'), showWhen: 'closed' },
  ];
  readonly groups = signal<readonly WjGridColumnGroup[]>([{ id: 'shift', header: 'Shift' }]);
  readonly rows: Item[] = Array.from({ length: 5 }, (_, id) => ({ id }));
  readonly rowId = (row: Item): number => row.id;
}

describe('WjGrid group label template (#451, D9 to D11)', () => {
  let labelHost: LabelHost;

  async function setUpLabel(template: 'badge' | 'withButton' = 'badge'): Promise<void> {
    const labelFixture = TestBed.createComponent(LabelHost);
    useGrid(labelFixture);
    labelHost = labelFixture.componentInstance;
    await settle();
    labelHost.groups.set([{ id: 'shift', header: 'Shift', label: labelHost[template]() }]);
    await settle();
    grid = gridElement();
  }

  const shift = (): HTMLElement => grid.querySelector<HTMLElement>('[data-wj-grid-group]')!;
  const badge = (): HTMLElement => shift().querySelector<HTMLElement>('.badge')!;

  it('shows the template, and keeps the header as the name screen readers read', async () => {
    await setUpLabel();

    const shown = shift().querySelector<HTMLElement>('.header-text')!;
    expect(shown.textContent!.replace(/\s+/g, ' ').trim()).toBe('Shift 3');
    expect(shown.getAttribute('aria-hidden')).toBe('true');
    expect(shown.inert).toBe(true);
    expect(shift().querySelector('.visually-hidden')!.textContent!.trim()).toBe('Shift');
    expect(badge().dataset['open']).toBe('false');
  });

  it('lets a press on the label reach the group cell', async () => {
    await setUpLabel();

    const box = badge().getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)!;

    expect(hit === shift() || shift().contains(hit)).toBe(true);
    expect(badge().contains(hit)).toBe(false);
  });

  it('keeps the keys of the cell: Enter toggles, Control+Enter resizes, Alt+ArrowDown opens the menu', async () => {
    await setUpLabel();
    const node = badge();
    shift().focus();
    await settle();

    await press('{Enter}');
    expect(shift().getAttribute('aria-expanded')).toBe('true');
    expect(badge()).toBe(node);
    expect(node.dataset['open']).toBe('true');

    await press('{Control>}{Enter}{/Control}');
    expect(inResizeMode()).toBe(true);
    await press('{ArrowRight}{Enter}');
    expect(inResizeMode()).toBe(false);
    expect(badge()).toBe(node);

    await press('{Alt>}{ArrowDown}{/Alt}');
    expect(document.querySelector('[role=menu]')).not.toBeNull();
  });

  it('warns once in development of a label that holds a focusable element', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      await setUpLabel('withButton');

      const messages = warn.mock.calls.map(([message]) => String(message));
      expect(
        messages.filter((message) => message.includes('group "shift" has a label')),
      ).toHaveLength(1);
    } finally {
      warn.mockRestore();
    }
  });
});
