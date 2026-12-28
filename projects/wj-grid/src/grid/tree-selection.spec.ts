import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';
import {
  WjGrid,
  type WjGridColumn,
  type WjGridRowSelection,
  type WjGridSelectAllRows,
  type WjGridTreeSelection,
} from '@wojciechjablonski/grid-angular';
import { findCell, gridElement, liveRegionText, press, settle, useGrid } from './testing/grid-dom';

/* Selecting the rows of a tree (#286, D9), on a real grid. */

interface Unit {
  readonly id: number;
  readonly name: string;
  readonly parentId: number | null;
}

/** Hospital 1 > (Surgery 2 > (Ward 3, Ward 4), Medicine 5), Clinic 6 > Ward 7. */
const UNITS: readonly Unit[] = [
  { id: 1, name: 'Hospital', parentId: null },
  { id: 2, name: 'Surgery', parentId: 1 },
  { id: 3, name: 'Ward A', parentId: 2 },
  { id: 4, name: 'Ward B', parentId: 2 },
  { id: 5, name: 'Medicine', parentId: 1 },
  { id: 6, name: 'Clinic', parentId: null },
  { id: 7, name: 'Ward C', parentId: 6 },
];

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="Units"
      [cardBelow]="cards() ? 100 : undefined"
      [columns]="columns()"
      [parentId]="parentOf"
      [rowId]="rowId"
      [rowSelection]="mode()"
      [rows]="rows()"
      [selectAllRows]="selectAllRows()"
      [selectOnClick]="selectOnClick()"
      [style.height.rem]="30"
      [style.width.rem]="40"
      [treeSelection]="treeSelection()"
      [(openRows)]="open"
      [(quickFilter)]="quick"
      [(selectedKeys)]="selected"
    />
  `,
})
class SelectionHost {
  readonly rows = signal(UNITS);
  readonly rowId = (row: Unit): number => row.id;
  readonly parentOf = (row: Unit): number | null => row.parentId;
  readonly mode = signal<WjGridRowSelection>('multiple');
  readonly treeSelection = signal<WjGridTreeSelection>('descendants');
  readonly selectAllRows = signal<WjGridSelectAllRows>('filtered');
  readonly selectOnClick = signal(false);
  readonly cards = signal(false);
  readonly open = signal<Readonly<Record<string, boolean>>>({ 1: true, 2: true });
  readonly quick = signal('');
  readonly selected = signal<readonly unknown[]>([]);
  readonly columns = computed<readonly WjGridColumn<Unit>[]>(() => [
    { id: 'pick', header: '', rowSelector: true, width: 3 },
    { id: 'name', header: 'Name', field: 'name', rowHeader: true },
  ]);
}

let host: SelectionHost;

async function setUp(configure: (h: SelectionHost) => void = () => undefined): Promise<void> {
  const fixture = TestBed.createComponent(SelectionHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

const rowOf = (id: number): HTMLElement => {
  const { name } = UNITS.find((unit) => unit.id === id)!;
  const rows = gridElement().querySelectorAll<HTMLElement>('.sizer > .row');
  return [...rows].find((row) => row.textContent!.includes(name))!;
};
const boxOf = (id: number): HTMLInputElement => rowOf(id).querySelector('.select > input')!;

/** What a row shows: its checkbox, and `aria-selected`. */
function lookOf(id: number): string {
  const { checked, indeterminate } = boxOf(id);
  const box = indeterminate ? 'some' : String(checked);
  return `${box} ${rowOf(id).getAttribute('aria-selected')}`;
}

const pick = async (id: number): Promise<void> => {
  boxOf(id).click();
  await settle();
};
const shiftPick = async (id: number): Promise<void> => {
  boxOf(id).dispatchEvent(
    new MouseEvent('click', { shiftKey: true, bubbles: true, cancelable: true }),
  );
  await settle();
};
const picked = (): readonly unknown[] => [...host.selected()].sort((a, b) => Number(a) - Number(b));

async function goTo(id: number): Promise<void> {
  findCell(Number(rowOf(id).getAttribute('aria-rowindex')), 1)!.focus();
  await settle();
}

async function search(text: string): Promise<void> {
  host.quick.set(text);
  await settle();
}

describe('selecting rows of a tree (#286, D9)', () => {
  it('selects and unselects a row with all those under it, shown or not', async () => {
    await setUp((h) => h.open.set({}));
    await pick(1);
    expect(picked()).toEqual([1, 2, 3, 4, 5]);
    expect(lookOf(1)).toBe('true true');
    await expect.poll(liveRegionText).toContain('5');
    await pick(1);
    expect(picked()).toEqual([]);
  });

  it('unselects those above too, and selects none of them again', async () => {
    await setUp();
    await pick(1);
    await pick(3);
    expect(picked()).toEqual([4, 5]);
    expect([1, 2, 3, 4].map(lookOf)).toEqual([
      'some false',
      'some false',
      'false false',
      'true true',
    ]);
    await pick(3);
    expect(picked()).toEqual([3, 4, 5]);
    expect(lookOf(2)).toBe('some false');
  });

  it('does the same by Space, on a card too', async () => {
    await setUp((h) => h.cards.set(true));
    const card = rowOf(2).querySelector<HTMLElement>('.card')!;
    card.focus();
    await press(' ');
    expect(picked()).toEqual([2, 3, 4]);
  });

  it('shows what the app selects, a row without those under it', async () => {
    await setUp((h) => h.selected.set([2]));
    expect([1, 2, 3].map(lookOf)).toEqual(['some false', 'some true', 'false false']);
    await pick(2);
    expect(picked()).toEqual([2, 3, 4]);
  });

  it('selects by a click a row with those under it, and drops the rest', async () => {
    await setUp((h) => {
      h.selectOnClick.set(true);
      h.selected.set([7]);
    });
    await userEvent.click(findCell(3, 1)!);
    expect(picked()).toEqual([2, 3, 4]);
  });

  it('selects each row by itself with `self`, and in `single` mode', async () => {
    await setUp((h) => h.treeSelection.set('self'));
    await pick(1);
    expect(picked()).toEqual([1]);
    expect(lookOf(1)).toBe('true true');
    await pick(3);
    await pick(3);
    expect(picked()).toEqual([1]);
    host.treeSelection.set('descendants');
    host.mode.set('single');
    await settle();
    await pick(2);
    expect(picked()).toEqual([2]);
    expect(lookOf(1)).toBe('false false');
  });

  it('selects no other row when the app adds one', async () => {
    await setUp();
    await pick(6);
    host.rows.set([...UNITS, { id: 8, name: 'Ward D', parentId: 6 }]);
    await settle();
    expect(picked()).toEqual([6, 7]);
    expect(lookOf(6)).toBe('some true');
  });
});

describe('selecting rows of a filtered tree (#286, D9)', () => {
  it('selects through a row that does not match those that do', async () => {
    await setUp();
    await search('ward');
    expect(boxOf(1).disabled).toBe(false);
    await pick(1);
    expect(picked()).toEqual([3, 4]);
    expect(lookOf(1)).toBe('some false');
    await pick(1);
    expect(picked()).toEqual([]);
  });

  it('unselects a row above that does not match', async () => {
    await setUp((h) => h.selected.set([1, 2, 3, 4, 5]));
    await search('ward');
    expect(lookOf(2)).toBe('some true');
    await pick(2);
    expect(picked()).toEqual([5]);
  });

  it('takes the rows above out when all are unselected', async () => {
    await setUp((h) => h.selected.set([1, 2, 3, 4, 5]));
    await search('ward');
    await goTo(3);
    await press('{Control>}a{/Control}');
    expect(picked()).toEqual([1, 2, 3, 4, 5, 7]);
    await press('{Control>}a{/Control}');
    expect(picked()).toEqual([5]);
  });

  it('takes every row with `selectAllRows="all"`', async () => {
    await setUp((h) => h.selectAllRows.set('all'));
    await search('ward');
    await goTo(3);
    await press('{Control>}a{/Control}');
    expect(picked()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('has nothing to pick on such a row with `self`', async () => {
    await setUp((h) => h.treeSelection.set('self'));
    await search('ward');
    expect(boxOf(1).disabled).toBe(true);
    await goTo(1);
    await press(' ');
    expect(picked()).toEqual([]);
  });
});

describe('a range of rows of a tree (#286, D9)', () => {
  it('adds the rows under a closed row, and an open one by itself', async () => {
    await setUp((h) => h.open.set({ 1: true }));
    await goTo(1);
    await press('{Shift>}{ArrowDown}{/Shift}');
    expect(picked()).toEqual([1, 2, 3, 4]);
    await press('{Shift>}{ArrowDown}{/Shift}');
    expect(picked()).toEqual([1, 2, 3, 4, 5]);
    await press('{Shift>}{ArrowUp}{ArrowUp}{/Shift}');
    expect(picked()).toEqual([1]);
  });

  it('never shrinks as it grows from a row that was picked', async () => {
    await setUp();
    await goTo(2);
    await press(' ');
    expect(picked()).toEqual([2, 3, 4]);
    await press('{Shift>}{ArrowDown}{/Shift}');
    expect(picked()).toEqual([2, 3, 4]);
    await press('{Shift>}{ArrowDown}{ArrowDown}{/Shift}');
    expect(picked()).toEqual([2, 3, 4, 5]);
    await press('{Shift>}{ArrowUp}{ArrowUp}{ArrowUp}{/Shift}');
    expect(picked()).toEqual([2, 3, 4]);
    await press('{Shift>}{ArrowUp}{/Shift}');
    expect(picked()).toEqual([1, 2, 3, 4]);
  });

  it('goes on by Shift+click from a row that was picked, each key once', async () => {
    await setUp((h) => h.selected.set([7]));
    await pick(2);
    await shiftPick(4);
    expect(host.selected()).toEqual([7, 2, 3, 4]);
    await shiftPick(5);
    expect(host.selected()).toEqual([7, 2, 3, 4, 5]);
    await shiftPick(3);
    expect(host.selected()).toEqual([7, 2, 3, 4]);
    await shiftPick(2);
    expect(host.selected()).toEqual([7, 2, 3, 4]);
  });

  it('starts with all of a row that was unselected, by the arrows and by a click', async () => {
    await setUp();
    await goTo(2);
    await press('  ');
    expect(picked()).toEqual([]);
    await press('{Shift>}{ArrowDown}{/Shift}');
    expect(picked()).toEqual([2, 3, 4]);
    host.selected.set([]);
    await settle();
    await pick(2);
    await pick(2);
    await shiftPick(3);
    expect(picked()).toEqual([2, 3, 4]);
  });

  it('goes on by Shift+click from a row that was clicked', async () => {
    await setUp((h) => h.selectOnClick.set(true));
    await userEvent.click(findCell(3, 1)!);
    await userEvent.click(findCell(4, 1)!, { modifiers: ['Shift'] });
    expect(host.selected()).toEqual([2, 3, 4]);
  });

  it('passes over the rows that do not match', async () => {
    await setUp();
    await search('ward');
    await goTo(1);
    await press('{Shift>}{ArrowDown}{ArrowDown}{/Shift}');
    expect(host.selected()).toEqual([3]);
  });

  it('keeps what was selected before a pick', async () => {
    await setUp((h) => h.selected.set([7]));
    await goTo(3);
    await press(' ');
    await press('{Shift>}{ArrowDown}{/Shift}');
    await press('{Shift>}{ArrowUp}{/Shift}');
    expect(picked()).toEqual([3, 7]);
  });
});
