import { Component, TemplateRef, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridCellChange,
  type WjGridCellContext,
  type WjGridCellsChange,
  type WjGridColumn,
  type WjGridPin,
  WjGridRowDetail,
} from '@wojciechjablonski/grid-angular';
import {
  active,
  cell,
  findCell,
  gridElement,
  headerCell,
  findItem,
  item,
  liveRegionText,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { middle, mouseDown, moveTo, release } from './testing/mouse';

/* Cells over several columns (#288, D4 to D8), on a real grid with real keys. */

interface Week {
  readonly id: number;
  readonly name: string;
  readonly mon: string;
  readonly tue: string;
  readonly wed: string;
  readonly thu: string;
}

const DAYS = ['mon', 'tue', 'wed', 'thu'] as const;
const LEAVE = 'leave';
const week = (id: number, mon = `mon${id}`): Week => ({
  id,
  name: `P${id}`,
  mon,
  tue: `tue${id}`,
  wed: `wed${id}`,
  thu: `thu${id}`,
});
/** Monday covers Tuesday and Wednesday in the row of the leave. */
const spanColumns = (row: Week): readonly string[] => (row.mon === LEAVE ? ['tue', 'wed'] : []);

/** The columns by place: `cell(row, TUE)`. */
const [NAME, MON, TUE, WED, THU] = [0, 1, 2, 3, 4];
/** The row of the leave as `cell` counts, and those around it. */
const [ABOVE, WIDE, BELOW] = [3, 4, 5];

@Component({
  imports: [WjGrid, WjGridRowDetail],
  template: `
    <wj-grid
      ariaLabel="Weeks"
      growWithRows
      pinColumns
      undo
      [dir]="isRtl() ? 'rtl' : 'ltr'"
      [cardBelow]="cards() ? 100 : undefined"
      [cellMenu]="true"
      [cellSelection]="marks()"
      [columns]="columns()"
      [flashChanges]="flash()"
      [pinnedBottomRows]="bottom()"
      [rowId]="rowId"
      [rows]="rows()"
      [style.width.rem]="width()"
      [(openRowDetails)]="open"
      [(order)]="order"
      [(pinning)]="pinning"
      [(visibility)]="visibility"
      (cellsChange)="onCells($event)"
    >
      @if (hasDetails()) {
        <ng-template [wjGridRowDetail]="rows()">Detail</ng-template>
      }
    </wj-grid>
    <ng-template #button><button type="button">Go</button></ng-template>
  `,
})
class SpansHost {
  readonly rows = signal<readonly Week[]>([
    week(0),
    week(1),
    week(2, LEAVE),
    week(3),
    week(4),
    week(5),
  ]);
  readonly bottom = signal<readonly Week[]>([]);
  readonly rowId = (row: Week): number => row.id;
  readonly button = viewChild<TemplateRef<WjGridCellContext<Week>>>('button');
  readonly marks = signal(true);
  readonly cards = signal(false);
  readonly flash = signal(false);
  readonly hasDetails = signal(false);
  readonly isRtl = signal(false);
  readonly width = signal(60);
  readonly open = signal<Readonly<Record<string, boolean>>>({});
  readonly order = signal<readonly string[]>([]);
  readonly pinning = signal<Readonly<Record<string, WjGridPin>>>({});
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  readonly columns = signal<readonly WjGridColumn<Week>[]>([
    { id: 'name', header: 'Name', field: 'name' },
    ...DAYS.map((day): WjGridColumn<Week> => ({
      id: day,
      header: day,
      field: day,
      width: 10,
      editable: true,
      hideable: true,
      ...(day === 'mon' ? { spanColumns } : {}),
    })),
  ]);
  readonly sent: (readonly WjGridCellChange<Week>[])[] = [];

  onCells({ changes }: WjGridCellsChange<Week>): void {
    this.sent.push(changes);
    this.rows.update((rows) =>
      rows.map((row) =>
        changes
          .filter((change) => change.row.id === row.id)
          .reduce((next, { columnId, value }) => ({ ...next, [columnId]: value }), row),
      ),
    );
  }
}

let host: SpansHost;

async function setUp(configure: (h: SpansHost) => void = () => undefined): Promise<void> {
  const fixture = TestBed.createComponent(SpansHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

async function focusOn(row: number, column: number): Promise<void> {
  cell(row, column).focus();
  await settle();
}

/** On the wide cell, by Down from a column that it covers. */
async function onCovered(column = TUE): Promise<void> {
  await focusOn(ABOVE, column);
  await press('{ArrowDown}');
  expect(active()).toBe(cell(WIDE, MON));
}

/** The marked cells, as `row:column`. */
const marked = (): string[] =>
  Array.from(gridElement().querySelectorAll<HTMLElement>('[data-wj-grid-range]')).map(
    ({ dataset }) => `${Number(dataset['row']) + 1}:${dataset['col']}`,
  );
const widthOf = (element: HTMLElement): number => element.getBoundingClientRect().width;
const written = (): string[] =>
  host.sent.flat().map(({ row, columnId, value }) => `${row.id}${columnId}=${value}`);

function copy(): string {
  const clipboardData = new DataTransfer();
  active().dispatchEvent(
    new ClipboardEvent('copy', { clipboardData, bubbles: true, cancelable: true }),
  );
  return clipboardData.getData('text/plain').replace(/\r\n/g, '\n');
}

async function paste(text: string): Promise<void> {
  const clipboardData = new DataTransfer();
  clipboardData.setData('text/plain', text);
  active().dispatchEvent(
    new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
  );
  await settle();
}

describe('spanColumns: what is drawn (#288, D4 to D6)', () => {
  it('draws one cell as wide as the columns it covers', async () => {
    await setUp();
    const wide = cell(WIDE, MON);
    expect(wide.getAttribute('aria-colspan')).toBe('3');
    expect(wide.getAttribute('aria-colindex')).toBe('2');
    expect(findCell(WIDE, TUE)).toBeNull();
    expect(findCell(WIDE, WED)).toBeNull();
    expect(widthOf(wide)).toBeCloseTo(3 * widthOf(cell(ABOVE, MON)), 0);
    expect(cell(WIDE, THU).getBoundingClientRect().left).toBeCloseTo(
      cell(ABOVE, THU).getBoundingClientRect().left,
      0,
    );
    expect(cell(ABOVE, MON).hasAttribute('aria-colspan')).toBe(false);
  });

  it('ends where a column is moved, hidden or pinned away', async () => {
    await setUp();
    host.order.set(['name', 'mon', 'thu', 'tue', 'wed']);
    await settle();
    expect(gridElement().querySelector('[role=gridcell][aria-colspan]')).toBeNull();
    host.order.set([]);
    host.visibility.set({ tue: false });
    await settle();
    expect(cell(WIDE, MON).getAttribute('aria-colspan')).toBe('2');
    host.visibility.set({});
    host.pinning.set({ wed: 'end' });
    await settle();
    expect(cell(WIDE, MON).getAttribute('aria-colspan')).toBe('2');
    expect(findCell(WIDE, THU)).not.toBeNull();
  });

  it('sticks to the end by the last column it covers', async () => {
    await setUp((h) => {
      h.width.set(65);
      h.columns.update((columns) => columns.map((one) => ({ ...one, width: 7 })));
      h.pinning.set({ mon: 'end', tue: 'end', wed: 'end' });
    });
    const wide = gridElement().querySelector<HTMLElement>('[role=gridcell][aria-colspan]')!;
    expect(wide.dataset['pin']).toBe('end');
    expect(wide.style.insetInlineEnd).toBe('0rem');
  });

  it('works in pinned rows, not in cards nor in the column with the toggles', async () => {
    const firstCovers = (h: SpansHost): void =>
      h.columns.update(([name, ...days]) => [
        { ...name, spanColumns: () => ['mon'] },
        ...days.map((day) => ({ ...day, spanColumns: undefined })),
      ]);
    await setUp((h) => {
      firstCovers(h);
      h.hasDetails.set(true);
      h.bottom.set([week(9)]);
    });
    const spans = Array.from(gridElement().querySelectorAll<HTMLElement>('[aria-colspan]'));
    expect(spans.map((one) => one.closest('.pinned-row') !== null)).toEqual([true]);
    host.cards.set(true);
    await settle();
    expect(gridElement().querySelector('[aria-colspan]')).toBeNull();
  });

  it('is drawn while a column it covers is, and not when none is', async () => {
    await setUp((h) => {
      h.width.set(20);
      h.columns.update((columns) => columns.map((one) => ({ ...one, width: 30 })));
    });
    const grid = gridElement();
    expect(findCell(WIDE, MON)).not.toBeNull();
    grid.scrollLeft = 95 * 16;
    await settle();
    expect(findCell(ABOVE, MON)).toBeNull();
    expect(findCell(WIDE, MON)).not.toBeNull();
    expect(cell(WIDE, THU).getBoundingClientRect().left).toBeCloseTo(
      cell(ABOVE, THU).getBoundingClientRect().left,
      0,
    );
  });
});

describe('spanColumns: the focus (#288, D7)', () => {
  it('keeps the column across a wide cell', async () => {
    await setUp();
    await onCovered(WED);
    expect(cell(WIDE, MON).tabIndex).toBe(0);
    await press('{ArrowDown}');
    expect(active()).toBe(cell(BELOW, WED));
    await press('{ArrowUp}{ArrowUp}');
    expect(active()).toBe(cell(ABOVE, WED));
  });

  it('goes on from its sides, and keeps the column when the cell is pressed again', async () => {
    await setUp();
    await onCovered();
    await press('{ArrowRight}');
    expect(active()).toBe(cell(WIDE, THU));
    await press('{ArrowLeft}');
    expect(active()).toBe(cell(WIDE, MON));
    await press('{ArrowDown}');
    expect(active()).toBe(cell(BELOW, MON));
    await onCovered();
    await press('{ArrowLeft}');
    expect(active()).toBe(cell(WIDE, NAME));
    await onCovered();
    active().blur();
    await focusOn(WIDE, MON);
    await press('{ArrowDown}');
    expect(active()).toBe(cell(BELOW, TUE));
  });

  it('stays on a column that comes out from under the cell', async () => {
    await setUp();
    await onCovered();
    host.rows.update((rows) => rows.map((row) => (row.id === 2 ? week(2) : row)));
    await settle();
    expect(active()).toBe(cell(WIDE, TUE));
    host.rows.update((rows) => rows.map((row) => (row.id === 2 ? week(2, LEAVE) : row)));
    await settle();
    expect(active()).toBe(cell(WIDE, MON));
  });

  it('goes through the detail of its row in the same column', async () => {
    await setUp((h) => {
      h.hasDetails.set(true);
      h.open.set({ 2: true });
    });
    await onCovered();
    await press('{ArrowDown}');
    expect(active().dataset['wjGridDetail']).toBeDefined();
    await press('{ArrowDown}');
    expect(active().dataset['col']).toBe(String(TUE));
  });
});

describe('spanColumns: marked cells (#288, D7, D8)', () => {
  it('marks one column down from a covered place', async () => {
    await setUp();
    await onCovered();
    await press('{Shift>}{ArrowDown}{/Shift}');
    expect(marked()).toEqual([`${WIDE}:${MON}`, `${BELOW}:${MON}`]);
  });

  it('marks a wide cell with Shift+Left onto it, with the end line on its end', async () => {
    await setUp();
    await focusOn(WIDE, THU);
    await press('{Shift>}{ArrowLeft}{/Shift}');
    expect(active()).toBe(cell(WIDE, MON));
    expect(marked()).toEqual([`${WIDE}:${MON}`, `${WIDE}:${THU}`]);
    await focusOn(WIDE, NAME);
    await press('{Shift>}{ArrowRight}{/Shift}');
    expect(cell(WIDE, MON).dataset['wjGridRange']).toContain('end');
  });

  it('holds a range that ends on a covered place, and goes on from it', async () => {
    await setUp();
    await focusOn(ABOVE, TUE);
    await press('{Shift>}{ArrowDown}{/Shift}');
    expect(active()).toBe(cell(WIDE, MON));
    expect(marked()).toEqual([`${ABOVE}:${TUE}`]);
    await press('{Shift>}{ArrowDown}{/Shift}');
    expect(marked()).toEqual([`${ABOVE}:${TUE}`, `${BELOW}:${TUE}`]);
  });

  it('marks all with Ctrl+A when the last cell is covered', async () => {
    await setUp((h) => {
      h.columns.update((columns) => columns.slice(0, 4));
      h.rows.set([week(0), week(1, LEAVE)]);
    });
    await focusOn(2, NAME);
    await press('{Control>}a{/Control}');
    expect(marked()).toHaveLength(6);
    expect(copy()).toBe('P0\tmon0\ttue0\twed0\nP1\tleave\t\t');
  });

  it('is no drag while the pointer stays on the wide cell', async () => {
    await setUp();
    const box = cell(WIDE, MON).getBoundingClientRect();
    mouseDown(cell(WIDE, MON), { clientX: box.left + 8, clientY: box.top + 8 });
    cell(WIDE, MON).focus();
    await moveTo({ clientX: box.right - 8, clientY: box.top + 8 });
    expect(marked()).toEqual([]);
    await moveTo(middle(cell(WIDE, THU)));
    await release();
    expect(marked()).toEqual([`${WIDE}:${MON}`, `${WIDE}:${THU}`]);
  });

  it('stays in one column when dragged down past a wide cell', async () => {
    await setUp();
    mouseDown(cell(ABOVE, TUE), middle(cell(ABOVE, TUE)));
    cell(ABOVE, TUE).focus();
    await moveTo(middle(cell(BELOW, TUE)));
    await release();
    expect(marked()).toEqual([`${ABOVE}:${TUE}`, `${BELOW}:${TUE}`]);
  });

  it('widens a range to the first column from a covered place of the first cell', async () => {
    await setUp((h) => h.order.set(['mon', 'tue', 'wed', 'thu', 'name']));
    await focusOn(ABOVE, 1);
    await press('{Shift>}{ArrowDown}{/Shift}');
    expect(marked()).toEqual([`${ABOVE}:1`]);
    await press('{Shift>}{Home}{/Shift}');
    expect(marked()).toEqual([`${ABOVE}:0`, `${ABOVE}:1`, `${WIDE}:0`]);
  });

  it('keeps a covered column when the menu of the cell opens and closes', async () => {
    await setUp();
    await onCovered();
    await press('{Shift>}{F10}{/Shift}');
    expect(findItem('Edit')).toBeDefined();
    await press('{Escape}{ArrowDown}');
    expect(active()).toBe(cell(BELOW, TUE));
  });

  it('goes to the start and the end from right to left too', async () => {
    await setUp((h) => h.isRtl.set(true));
    await onCovered();
    expect(cell(WIDE, MON).getBoundingClientRect().left).toBeCloseTo(
      cell(ABOVE, WED).getBoundingClientRect().left,
      0,
    );
    await press('{ArrowLeft}');
    expect(active()).toBe(cell(WIDE, THU));
    await press('{Shift>}{ArrowRight}{/Shift}');
    expect(marked()).toEqual([`${WIDE}:${MON}`, `${WIDE}:${THU}`]);
  });

  it('opens the menu of the range on its end', async () => {
    await setUp();
    await focusOn(ABOVE, TUE);
    await press('{Shift>}{ArrowDown}{/Shift}');
    await press('{Shift>}{F10}{/Shift}');
    expect(item('Copy')).toBeDefined();
    // The cell is not marked: what is for it alone would end the range.
    expect(findItem('Edit')).toBeUndefined();
    expect(marked()).toEqual([`${ABOVE}:${TUE}`]);
    await press('{Escape}');
    expect(active()).toBe(cell(WIDE, MON));
  });
});

describe('spanColumns: reading and writing (#288, D8)', () => {
  it('copies nothing of a covered cell, and pastes it as empty', async () => {
    await setUp();
    await focusOn(WIDE, MON);
    await press('{Shift>}{ArrowRight}{/Shift}');
    const text = copy();
    expect(text).toBe('leave\t\t\tthu2');
    await focusOn(BELOW, MON);
    await paste(text);
    expect(written()).toEqual(['3mon=leave', '3tue=', '3wed=', '3thu=thu2']);
  });

  it('acts on the wide cell from a covered place', async () => {
    await setUp();
    await onCovered();
    expect(copy()).toBe(LEAVE);
    await press('{Delete}');
    expect(written()).toEqual(['2mon=']);
  });

  it('passes by covered cells when it clears, pastes and fills', async () => {
    await setUp();
    await focusOn(ABOVE, TUE);
    await press('{Shift>}{ArrowDown}{ArrowDown}{/Shift}{Delete}');
    expect(written()).toEqual(['1tue=', '3tue=']);
    host.sent.length = 0;
    await paste('x\nx\nx');
    expect(written()).toEqual(['1tue=x', '3tue=x']);
    host.sent.length = 0;
    await focusOn(2, TUE);
    await press('{Shift>}{ArrowDown}{ArrowDown}{ArrowDown}{/Shift}{Control>}d{/Control}');
    expect(written()).toEqual(['1tue=tue0', '3tue=tue0']);
  });

  it('repeats nothing of a covered cell', async () => {
    await setUp();
    await focusOn(WIDE, MON);
    await press('{Shift>}{ArrowRight}{ArrowDown}{/Shift}{Control>}d{/Control}');
    expect(written()).toEqual(['3mon=leave', '3thu=thu2']);
  });

  it('undoes a paste that made the span, whole', async () => {
    await setUp();
    await focusOn(BELOW, MON);
    await paste('leave\tx');
    expect(cell(BELOW, MON).getAttribute('aria-colspan')).toBe('3');
    await press('{Control>}z{/Control}');
    expect(host.rows()[3]).toEqual(week(3));
  });

  it('edits the wide cell from a covered place, and goes on to the next that is drawn', async () => {
    await setUp();
    await onCovered();
    await press('{F2}');
    expect(cell(WIDE, MON).querySelector('input')!.value).toBe(LEAVE);
    await press('{Escape}{ArrowDown}');
    expect(active()).toBe(cell(BELOW, TUE));
    await focusOn(WIDE, MON);
    await press('{Enter}{Tab}');
    expect(cell(WIDE, THU).querySelector('input')).not.toBeNull();
  });

  it('ends on the wide cell when Tab leaves a value that makes the span', async () => {
    await setUp();
    await focusOn(BELOW, MON);
    await press('{F2}{Control>}a{/Control}leave{Tab}');
    await settle();
    expect(cell(BELOW, MON).getAttribute('aria-colspan')).toBe('3');
    expect(active()).toBe(cell(BELOW, MON));
  });

  it('keeps a covered column through the widgets of the wide cell', async () => {
    await setUp();
    host.columns.update((columns) =>
      columns.map((one) => (one.id === 'mon' ? { ...one, cell: host.button() } : one)),
    );
    await settle();
    await onCovered();
    await press('{Enter}');
    expect(active().tagName).toBe('BUTTON');
    await press('{Escape}{ArrowDown}');
    expect(active()).toBe(cell(BELOW, TUE));
  });

  it('follows a signal of the app under the focus', async () => {
    const isOn = signal(true);
    await setUp((h) =>
      h.columns.update((columns) =>
        columns.map((one) =>
          one.id === 'mon'
            ? { ...one, spanColumns: (row) => (isOn() ? spanColumns(row) : []) }
            : one,
        ),
      ),
    );
    await onCovered();
    isOn.set(false);
    await settle();
    expect(active()).toBe(cell(WIDE, TUE));
  });

  it('asks the app once a row for a copy', async () => {
    await setUp();
    const asked = vi.fn(spanColumns);
    host.columns.update((columns) =>
      columns.map((one) => (one.id === 'mon' ? { ...one, spanColumns: asked } : one)),
    );
    await settle();
    await focusOn(2, NAME);
    await press('{Control>}a{/Control}');
    asked.mockClear();
    copy();
    // Before the copy, only the row of the active cell is asked, to find its element.
    const rows = asked.mock.calls.map(([row]) => row.id);
    expect(rows.slice(-6)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(new Set(rows.slice(0, -6))).toEqual(new Set([5]));
  });

  it('is ignored on the checkboxes, with a warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) =>
      h.columns.update((columns) => [
        { id: 'pick', header: 'Pick', rowSelector: true, spanColumns: () => ['name'] },
        ...columns,
      ]),
    );
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"spanColumns" is ignored'));
    warn.mockRestore();
  });

  it('ends an edit whose cell gets covered', async () => {
    await setUp();
    await focusOn(BELOW, TUE);
    await press('{F2}');
    host.rows.update((rows) => rows.map((row) => (row.id === 3 ? week(3, LEAVE) : row)));
    await settle();
    expect(gridElement().querySelector('input')).toBeNull();
    expect(active()).toBe(cell(BELOW, MON));
  });

  it('has a handle to fill only on a marked cell', async () => {
    await setUp();
    await focusOn(ABOVE, TUE);
    await press('{Shift>}{ArrowDown}{/Shift}');
    expect(gridElement().querySelector('[data-wj-grid-fill]')).toBeNull();
    await press('{Escape}');
    expect(cell(WIDE, MON).querySelector('[data-wj-grid-fill]')).not.toBeNull();
  });

  it('says no error of a covered cell, and does not flash it', async () => {
    await setUp((h) => {
      h.flash.set(true);
      h.columns.update((columns) =>
        columns.map((one) => ({
          ...one,
          cellError: (row: Week) => (row.tue === 'x' ? 'Bad' : null),
        })),
      );
    });
    host.rows.update((rows) => rows.map((row) => (row.id === 2 ? { ...row, wed: 'new' } : row)));
    await settle();
    expect(gridElement().querySelector('[data-wj-grid-flash]')).toBeNull();
    expect(liveRegionText()).not.toContain('Bad');
  });

  it('does not make a column as wide as a cell that covers others when it fits', async () => {
    await setUp((h) => {
      h.columns.update((columns) => columns.map((one) => ({ ...one, resizable: true })));
      h.rows.update((rows) =>
        rows.map((row) => (row.id === 4 ? { ...row, name: 'A longer name' } : row)),
      );
    });
    const handle = headerCell('mon').querySelector('.resize-handle')!;
    handle.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await settle();
    expect(widthOf(cell(ABOVE, MON))).toBeLessThan(160);
  });

  it('joins the runs of rows whose cells cover the same columns only', async () => {
    await setUp((h) => {
      h.columns.update((columns) =>
        columns.map((one) =>
          one.id === 'mon' || one.id === 'tue' ? { ...one, spanRows: true } : one,
        ),
      );
      h.rows.set([week(0, LEAVE), week(1, LEAVE), { ...week(2), tue: 'tue1' }]);
    });
    expect(cell(3, MON).querySelector('.repeated')).not.toBeNull();
    expect(cell(4, TUE).querySelector('.repeated')).toBeNull();
  });
});
