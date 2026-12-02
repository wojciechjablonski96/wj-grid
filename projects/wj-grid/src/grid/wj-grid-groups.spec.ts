import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_EN,
  WjGrid,
  WjGridColumn,
  WjGridColumnGroup,
  WjGridPin,
} from '@wojciechjablonski/grid';
import { userEvent } from 'vitest/browser';
import {
  active,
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

  it('draws no group row without groups', async () => {
    await setUp();

    host.groups.set([]);
    await settle();

    expect(groupTexts()).toEqual([]);
    expect(headerRow(1).contains(headerCell('Name'))).toBe(true);
  });

  describe('a press on a group header confirms a mode (D10)', () => {
    async function startFromMenu(name: string, label: string): Promise<void> {
      headerCell(name).focus();
      await settle();
      await press('{Alt>}{ArrowDown}{/Alt}');
      await userEvent.click(item(label));
      await settle();
    }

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
