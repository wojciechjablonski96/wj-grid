import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';
import {
  WjGrid,
  type WjGridCellRange,
  type WjGridCellsChange,
  type WjGridColumn,
  WjGridFullWidthRow,
  WjGridRowDetail,
  type WjGridRowSelection,
} from '@wojciechjablonski/grid-angular';
import { clipboardEvent } from './testing/clipboard';
import {
  active,
  cell,
  findItem,
  gridElement,
  headerCell,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { middle, mouseDown, moveTo, release } from './testing/mouse';

/* Rows that are one cell (#288, D9 to D12), on a real grid with real keys. */

interface Shift {
  readonly id: number;
  readonly name: string;
  readonly ward: string;
  readonly hours: number | null;
  readonly notice?: boolean;
}

const shift = (id: number): Shift => ({ id, name: `P${id}`, ward: `W${id}`, hours: id + 1 });
const notice = (id: number): Shift => ({ ...shift(id), hours: null, notice: true });

/** The columns by place, and the rows as `cell` counts: the notice is between two rows. */
const [NAME, WARD, HOURS] = [0, 1, 2];
const [FIRST, ABOVE, NOTICE, BELOW, LAST] = [2, 3, 4, 5, 6];

@Component({
  imports: [WjGrid, WjGridFullWidthRow, WjGridRowDetail],
  template: `
    <wj-grid
      ariaLabel="Shifts"
      flashChanges
      growWithRows
      rowGroupSelection
      undo
      [cardBelow]="cards() ? 100 : undefined"
      [cellMenu]="true"
      [cellSelection]="marks()"
      [columns]="columns()"
      [isFullWidthRow]="isNotice()"
      [groupBy]="groupBy()"
      [parentId]="parentId()"
      [pinnedTopRows]="top()"
      [rowGroupsOpenByDefault]="groupsOpen()"
      [rowId]="rowId"
      [rowMinHeight]="minHeight()"
      [rowSelection]="selection()"
      [rows]="rows()"
      [style.width.rem]="width()"
      [(openRowDetails)]="open"
      [(selectedKeys)]="selected"
      (cellRangeChange)="range = $event"
      (cellsChange)="onCells($event)"
    >
      @if (hasTemplate()) {
        <ng-template let-row [wjGridFullWidthRow]="rows()">
          Notice {{ row.id }} <button type="button">Read</button>
          <button type="button">Close</button>
        </ng-template>
      }
      @if (hasDetails()) {
        <ng-template [wjGridRowDetail]="rows()">Detail</ng-template>
      }
    </wj-grid>
  `,
})
class NoticeHost {
  readonly rows = signal<readonly Shift[]>([shift(0), shift(1), notice(2), shift(3), shift(4)]);
  readonly isNotice = signal<((row: Shift) => boolean) | undefined>((row) => row.notice === true);
  readonly hasTemplate = signal(true);
  readonly hasDetails = signal(false);
  readonly marks = signal(true);
  readonly cards = signal(false);
  readonly groupBy = signal<readonly string[]>([]);
  readonly parentId = signal<((row: Shift) => string | number | null | undefined) | undefined>(
    undefined,
  );
  readonly selection = signal<WjGridRowSelection | undefined>(undefined);
  readonly selected = signal<readonly unknown[]>([]);
  readonly top = signal<readonly Shift[]>([]);
  readonly groupsOpen = signal(true);
  readonly minHeight = signal<((row: Shift) => number) | undefined>(undefined);
  readonly open = signal<Readonly<Record<string, boolean>>>({});
  readonly width = signal(60);
  readonly rowId = (row: Shift): number => row.id;
  readonly columns = signal<readonly WjGridColumn<Shift>[]>([
    { id: 'name', header: 'Name', field: 'name', editable: true, sortable: true },
    { id: 'ward', header: 'Ward', field: 'ward', editable: true, groupable: true },
    {
      id: 'hours',
      header: 'Hours',
      field: 'hours',
      type: 'number',
      editable: true,
      sortable: true,
    },
  ]);
  range: WjGridCellRange<Shift> | null = null;
  readonly sent: string[] = [];

  onCells({ changes }: WjGridCellsChange<Shift>): void {
    this.sent.push(...changes.map(({ row, columnId, value }) => `${row.id}${columnId}=${value}`));
    this.rows.update((rows) =>
      rows.map((row) =>
        changes
          .filter((change) => change.row.id === row.id)
          .reduce((next, { columnId, value }) => ({ ...next, [columnId]: value }), row),
      ),
    );
  }
}

let host: NoticeHost;

async function setUp(configure: (h: NoticeHost) => void = () => undefined): Promise<void> {
  const fixture = TestBed.createComponent(NoticeHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

const notices = (): HTMLElement[] =>
  Array.from(gridElement().querySelectorAll<HTMLElement>('[data-wj-grid-full-row]'));
const theNotice = (): HTMLElement => notices()[0];
const rowOf = (element: HTMLElement): HTMLElement => element.closest<HTMLElement>('[role=row]')!;
const marked = (): string[] =>
  Array.from(gridElement().querySelectorAll<HTMLElement>('[data-wj-grid-range]')).map(
    ({ dataset }) => `${Number(dataset['row']) + 1}:${dataset['col']}`,
  );

async function focusOn(row: number, column: number): Promise<void> {
  cell(row, column).focus();
  await settle();
}

/** On the notice, by Down from the ward above it. */
async function onNotice(column = WARD): Promise<void> {
  await focusOn(ABOVE, column);
  await press('{ArrowDown}');
  expect(active()).toBe(theNotice());
}

function copy(): ClipboardEvent {
  const event = clipboardEvent('copy');
  active().dispatchEvent(event);
  return event;
}

const textOf = (event: ClipboardEvent): string =>
  event.clipboardData!.getData('text/plain').replace(/\r\n/g, '\n');

async function paste(text: string): Promise<void> {
  const clipboardData = new DataTransfer();
  clipboardData.setData('text/plain', text);
  active().dispatchEvent(clipboardEvent('paste', clipboardData));
  await settle();
}

describe('isFullWidthRow: what is drawn (#288, D9, D10)', () => {
  it('draws the template in one cell over all columns', async () => {
    await setUp();
    expect(notices()).toHaveLength(1);
    const only = theNotice();
    expect(only.textContent).toContain('Notice 2');
    expect(only.getAttribute('role')).toBe('gridcell');
    expect(only.getAttribute('aria-colindex')).toBe('1');
    expect(only.getAttribute('aria-colspan')).toBe('3');
    expect(only.hasAttribute('data-col')).toBe(false);
    expect(rowOf(only).querySelectorAll('[role=gridcell]')).toHaveLength(1);
    expect(rowOf(only).getAttribute('aria-rowindex')).toBe(String(NOTICE));
    expect(rowOf(only).offsetHeight).toBe(rowOf(cell(ABOVE, NAME)).offsetHeight);
  });

  it('is as wide as the grid and stays while the columns scroll', async () => {
    await setUp((h) => {
      h.width.set(20);
      h.columns.update((all) => all.map((column) => ({ ...column, width: 15 })));
    });
    const grid = gridElement();
    grid.scrollLeft = 200;
    await settle();
    const box = theNotice().getBoundingClientRect();
    expect(box.left).toBeCloseTo(grid.getBoundingClientRect().left + grid.clientLeft, 0);
    expect(box.width).toBeCloseTo(grid.clientWidth, 0);
  });

  it('is one line in rows of one height, and wraps where the row can be taller', async () => {
    await setUp((h) => h.width.set(8));
    expect(getComputedStyle(theNotice()).whiteSpace).toBe('nowrap');
    const low = theNotice().offsetHeight;
    host.columns.update((all) => all.map((column) => ({ ...column, wrap: true })));
    await settle();
    expect(getComputedStyle(theNotice()).whiteSpace).toBe('normal');
    expect(theNotice().offsetHeight).toBeGreaterThan(low);
    expect(rowOf(theNotice()).offsetHeight).toBeGreaterThanOrEqual(theNotice().offsetHeight);
  });

  it('stays one line in rows of given heights, but in one that is taller', async () => {
    await setUp((h) => {
      h.width.set(8);
      h.minHeight.set((row) => (row.id === 4 ? 6 : 0));
    });
    expect(getComputedStyle(theNotice()).whiteSpace).toBe('nowrap');
    host.minHeight.set((row) => (row.notice ? 6 : 0));
    await settle();
    expect(getComputedStyle(theNotice()).whiteSpace).toBe('normal');
  });

  it('tints its row while it has the focus', async () => {
    await setUp();
    // The mouse tints a row too: not left on this one by another spec.
    await userEvent.hover(headerCell('Hours'));
    const before = getComputedStyle(rowOf(theNotice())).backgroundColor;
    await onNotice();
    expect(getComputedStyle(rowOf(theNotice())).backgroundColor).not.toBe(before);
  });

  it('is not asked for pinned rows', async () => {
    await setUp((h) => h.top.set([notice(9)]));
    expect(notices()).toHaveLength(1);
    expect(gridElement().querySelector('.pinned-row')?.textContent).toContain('P9');
  });

  it('is sorted with the others, blanks last', async () => {
    await setUp();
    headerCell('Hours').click();
    await settle();
    expect(rowOf(theNotice()).getAttribute('aria-rowindex')).toBe(String(LAST));
  });

  it('becomes a row of cells and back under the focus, in the same column', async () => {
    await setUp();
    await focusOn(NOTICE - 1, HOURS);
    host.isNotice.set((row) => row.id === 1);
    await settle();
    expect(active()).toBe(theNotice());
    host.isNotice.set(undefined);
    await settle();
    expect(active()).toBe(cell(ABOVE, HOURS));
  });

  it('is a card with the template in cards', async () => {
    await setUp((h) => h.cards.set(true));
    const card = theNotice();
    expect(card.classList).toContain('card');
    expect(card.textContent).toContain('Notice 2');
    expect(card.hasAttribute('aria-colspan')).toBe(false);
    // Cards have no header row, so each is one place before its row in a table.
    cell(ABOVE - 1, 0).focus();
    await press('{ArrowDown}');
    expect(active()).toBe(card);
    await press('{ArrowDown}');
    expect(active()).toBe(cell(BELOW - 1, 0));
  });

  it('has no detail', async () => {
    await setUp((h) => h.hasDetails.set(true));
    expect(cell(ABOVE, NAME).querySelector('[data-wj-grid-detail-toggle]')).not.toBeNull();
    await onNotice(NAME);
    await press('{Enter}');
    expect(gridElement().querySelector('[data-wj-grid-detail]')).toBeNull();
    expect(active().textContent).toBe('Read');
  });

  it.each([
    ['without a template', '"isFullWidthRow" needs', (h: NoticeHost) => h.hasTemplate.set(false)],
    ['with parentId', 'nothing with "parentId"', (h: NoticeHost) => h.parentId.set(() => null)],
  ])('does nothing %s, with a warning', async (_, message, configure) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp(configure);
    expect(notices()).toHaveLength(0);
    expect(cell(NOTICE, NAME).textContent).toContain('P2');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(message));
    warn.mockRestore();
  });
});

describe('isFullWidthRow: the focus (#288, D10)', () => {
  it('is gone through in the same column', async () => {
    await setUp();
    await onNotice(HOURS);
    expect(theNotice().tabIndex).toBe(0);
    await press('{ArrowDown}');
    expect(active()).toBe(cell(BELOW, HOURS));
    await press('{ArrowUp}{ArrowUp}');
    expect(active()).toBe(cell(ABOVE, HOURS));
  });

  it('does nothing with the keys that go sideways', async () => {
    await setUp();
    await onNotice();
    await press('{ArrowLeft}{ArrowRight}{ArrowRight}{Home}{End}');
    await press('{Shift>}{ArrowLeft}{ArrowRight}{Home}{End}{/Shift}');
    expect(active()).toBe(theNotice());
    expect(marked()).toEqual([]);
    await press('{ArrowDown}');
    expect(active()).toBe(cell(BELOW, WARD));
  });

  it('keeps the column through its widgets, whose Tab cycles', async () => {
    await setUp();
    await onNotice();
    await press('{Enter}');
    expect(active().textContent).toBe('Read');
    await press('{Tab}');
    expect(active().textContent).toBe('Close');
    await press('{Tab}');
    expect(active().textContent).toBe('Read');
    await press('{Escape}');
    expect(active()).toBe(theNotice());
    await press('{ArrowDown}');
    expect(active()).toBe(cell(BELOW, WARD));
  });

  it('keeps the column when it is pressed', async () => {
    await setUp();
    await focusOn(FIRST, HOURS);
    theNotice().focus();
    await settle();
    await press('{ArrowDown}');
    expect(active()).toBe(cell(BELOW, HOURS));
  });
});

describe('isFullWidthRow: marked cells (#288, D10)', () => {
  it('lets a range end on it and go on', async () => {
    await setUp();
    await focusOn(ABOVE, WARD);
    await press('{Shift>}{ArrowDown}{/Shift}');
    expect(active()).toBe(theNotice());
    expect(marked()).toEqual([`${ABOVE}:${WARD}`]);
    expect(host.range?.rows.map(({ id }) => id)).toEqual([1]);
    await press('{Shift>}{ArrowDown}{/Shift}');
    expect(marked()).toEqual([`${ABOVE}:${WARD}`, `${BELOW}:${WARD}`]);
    expect(host.range?.rows.map(({ id }) => id)).toEqual([1, 3]);
    expect(theNotice().hasAttribute('aria-selected')).toBe(false);
  });

  it('ends a range that a press leaves', async () => {
    await setUp();
    await focusOn(ABOVE, WARD);
    await press('{Shift>}{ArrowDown}{/Shift}');
    mouseDown(theNotice());
    release();
    await settle();
    expect(marked()).toEqual([]);
  });

  it('is marked by no press next to a column of numbers (#883)', async () => {
    await setUp((h) => {
      const number: WjGridColumn<Shift> = { id: 'number', header: 'Row number', rowNumber: true };
      h.columns.update((columns) => [number, ...columns]);
    });
    for (const shiftKey of [false, true]) {
      expect(mouseDown(theNotice(), { shiftKey }).defaultPrevented).toBe(false);
      release();
      await settle();
      expect(marked()).toEqual([]);
      expect(active()).toBe(theNotice());
    }
  });

  it('starts no range by a drag', async () => {
    await setUp();
    mouseDown(theNotice());
    moveTo(middle(cell(LAST, HOURS)));
    await settle();
    release();
    await settle();
    expect(marked()).toEqual([]);
  });

  it('keeps the range when the key of the menu is pressed on it, and has no menu', async () => {
    await setUp();
    await focusOn(ABOVE, WARD);
    await press('{Shift>}{ArrowDown}{/Shift}');
    expect(active()).toBe(theNotice());
    await press('{Shift>}{F10}{/Shift}');
    expect(findItem('Copy')).toBeUndefined();
    expect(marked()).toEqual([`${ABOVE}:${WARD}`]);
  });

  it('is a line of empty texts in a copy, and nothing alone', async () => {
    await setUp();
    await focusOn(ABOVE, NAME);
    await press('{Shift>}{ArrowDown}{ArrowDown}{ArrowRight}{/Shift}');
    expect(textOf(copy())).toBe('P1\tW1\n\t\nP3\tW3');
    await press('{Escape}');
    await onNotice();
    const alone = copy();
    expect(alone.defaultPrevented).toBe(false);
    expect(textOf(alone)).toBe('');
  });

  it('has no menu by a right click', async () => {
    await setUp();
    const event = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      ...middle(theNotice()),
    });
    theNotice().dispatchEvent(event);
    await settle();
    expect(event.defaultPrevented).toBe(false);
    expect(findItem('Copy')).toBeUndefined();
  });

  it('ends what goes on in a row that becomes one', async () => {
    await setUp((h) => h.hasDetails.set(true));
    host.open.set({ 3: true });
    await focusOn(ABOVE, WARD);
    await press('{F2}');
    expect(gridElement().querySelector('wj-grid-cell-editor')).not.toBeNull();
    host.isNotice.set((row) => row.id === 1 || row.id === 3);
    await settle();
    expect(gridElement().querySelector('wj-grid-cell-editor')).toBeNull();
    expect(gridElement().querySelector('[data-wj-grid-detail]')).toBeNull();
    expect(active()).toBe(theNotice());
    expect(host.sent).toEqual([]);
  });

  it('closes the menu of a row that becomes one', async () => {
    await setUp();
    await focusOn(ABOVE, WARD);
    await press('{Shift>}{F10}{/Shift}');
    expect(findItem('Copy')).toBeDefined();
    host.isNotice.set((row) => row.id === 1);
    await settle();
    expect(findItem('Copy')).toBeUndefined();
  });

  it('gets back what the user changed before it became one', async () => {
    await setUp();
    await focusOn(ABOVE, WARD);
    await press('{Delete}');
    host.sent.length = 0;
    host.isNotice.set((row) => row.id === 1);
    await settle();
    await press('{Control>}z{/Control}');
    expect(host.sent).toEqual(['1ward=W1']);
    expect(active()).toBe(theNotice());
  });

  it('is passed by when cells are pasted, filled, emptied or typed in', async () => {
    await setUp();
    await onNotice();
    await paste('x');
    await press('{Delete}a{F2}{Escape}');
    expect(host.sent).toEqual([]);
    await focusOn(ABOVE, WARD);
    await press('{Shift>}{ArrowDown}{ArrowDown}{/Shift}');
    await paste('x');
    expect(host.sent).toEqual(['1ward=x', '3ward=x']);
    host.sent.length = 0;
    await press('{Delete}');
    expect(host.sent).toEqual(['1ward=', '3ward=']);
  });

  it('is not the row that Ctrl+D repeats', async () => {
    await setUp();
    await onNotice();
    await press('{Shift>}{ArrowDown}{ArrowDown}{/Shift}{Control>}d{/Control}');
    expect(host.sent).toEqual(['4ward=W3']);
  });
});

describe('isFullWidthRow: selected rows (#288, D9)', () => {
  const rowsMode = (h: NoticeHost): void => {
    h.marks.set(false);
    h.selection.set('multiple');
  };

  it('is never selected, and a range of rows goes across it', async () => {
    await setUp(rowsMode);
    await onNotice();
    await press(' ');
    expect(host.selected()).toEqual([]);
    expect(rowOf(theNotice()).hasAttribute('aria-selected')).toBe(false);
    await press('{ArrowUp} {Shift>}{ArrowDown}{ArrowDown}{/Shift}');
    expect(host.selected()).toEqual([1, 3]);
  });

  it('is left out of all the rows', async () => {
    await setUp(rowsMode);
    await focusOn(FIRST, NAME);
    await press('{Control>}a{/Control}');
    expect(host.selected()).toEqual([0, 1, 3, 4]);
    await press('{Control>}a{/Control}');
    expect(host.selected()).toEqual([]);
  });

  it('asks for no more than it draws when the rows are in closed groups', async () => {
    const isNotice = vi.fn((row: Shift) => row.notice === true);
    await setUp((h) => {
      rowsMode(h);
      h.rows.set(Array.from({ length: 500 }, (_, id) => ({ ...shift(id), ward: 'A' })));
      h.groupsOpen.set(false);
      h.groupBy.set(['ward']);
      h.isNotice.set(isNotice);
    });
    await focusOn(FIRST, NAME);
    isNotice.mockClear();
    await press('{ArrowUp}{ArrowDown}');
    expect(isNotice.mock.calls.length).toBeLessThan(50);
  });

  it('is left out of the rows of a group, and gives one of its own no checkbox', async () => {
    await setUp((h) => {
      rowsMode(h);
      h.rows.update((rows) => [
        ...rows.map((row) => ({ ...row, ward: 'A' })),
        { ...notice(9), ward: 'B' },
      ]);
      h.columns.update((all) => [{ id: 'pick', header: 'Pick', rowSelector: true }, ...all]);
      h.groupBy.set(['ward']);
    });
    const boxes = gridElement().querySelectorAll<HTMLElement>(
      '[data-wj-grid-row-group] input[type=checkbox]',
    );
    expect(boxes).toHaveLength(1);
    boxes[0].click();
    await settle();
    expect([...host.selected()].sort()).toEqual([0, 1, 3, 4]);
  });
});
