import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { WjGrid, type WjGridCellsChange, type WjGridColumn } from '@wojciechjablonski/grid-angular';
import { clipboardEvent } from './testing/clipboard';
import {
  active,
  announcement,
  cell,
  gridElement,
  keydown,
  settle,
  useGrid,
} from './testing/grid-dom';
import { middle, mouseDown, moveTo, release } from './testing/mouse';
import { type Person, people } from './testing/people';

/* Copying and pasting cells (#277). P0 is row 2; ages are 0, 1, 2… */

const COLUMNS: readonly WjGridColumn<Person>[] = [
  { id: 'name', header: 'Name', field: 'name', width: 10 },
  {
    id: 'age',
    header: 'Age',
    field: 'age',
    type: 'number',
    width: 10,
    format: (value) => `${value} y`,
  },
  { id: 'city', header: 'City', field: 'city', width: 10 },
];

@Component({
  imports: [WjGrid],
  template: `
    <input id="outside" value="mine" />
    <wj-grid
      ariaLabel="People"
      [cellSelection]="on()"
      [rowSelection]="rowSelection()"
      [cardBelow]="cards() ? 60 : undefined"
      [dir]="dir()"
      [style.height.rem]="30"
      [style.width.rem]="50"
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId"
      (cellsChange)="apply($event)"
    />
  `,
})
class ClipboardHost {
  readonly on = signal(true);
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly cards = signal(false);
  readonly rowSelection = signal<'multiple' | undefined>(undefined);
  readonly columns = signal(COLUMNS);
  readonly rows = signal<readonly Person[]>(people(8));
  readonly rowId = (row: Person): number => row.id;
  readonly events: WjGridCellsChange<Person>[] = [];

  apply(event: WjGridCellsChange<Person>): void {
    this.events.push(event);
    this.rows.update((rows) =>
      rows.map((row) =>
        event.changes
          .filter((change) => change.row === row)
          .reduce((next, change) => ({ ...next, [change.columnId]: change.value }), row),
      ),
    );
  }
}

let fixture: ComponentFixture<ClipboardHost>;
let host: ClipboardHost;

async function setUp(configure: (h: ClipboardHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(ClipboardHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

async function mark(from: [number, number], to: [number, number]): Promise<void> {
  mouseDown(cell(...from));
  await settle();
  mouseDown(cell(...to), { shiftKey: true });
  await release();
}

/** The event of Ctrl+C, which some browsers send to the page; `null` when the grid leaves it. */
async function copy(
  target: Element = document.body,
): Promise<{ text: string; html: string } | null> {
  const clipboardData = new DataTransfer();
  const event = clipboardEvent('copy', clipboardData);
  target.dispatchEvent(event);
  await settle();
  return event.defaultPrevented
    ? { text: clipboardData.getData('text/plain'), html: clipboardData.getData('text/html') }
    : null;
}

describe('copying cells (#277)', () => {
  it('gives the texts shown, as text and as a table', async () => {
    await setUp();
    await mark([3, 0], [4, 1]);
    expect(await copy()).toEqual({
      text: 'P1\t1 y\r\nP2\t2 y',
      html:
        `<table style="white-space:pre-wrap"><tbody><tr><td style="mso-number-format:'\\@'">P1</td><td>1 y</td></tr>` +
        `<tr><td style="mso-number-format:'\\@'">P2</td><td>2 y</td></tr></tbody></table>`,
    });
    expect(announcement()).toBe('2 rows, 2 columns copied');
  });

  it('gives the active cell without a range', async () => {
    await setUp();
    cell(3, 2).focus();
    await settle();
    expect((await copy(cell(3, 2)))!.text).toBe('C1');
    expect(announcement()).toBe('Cell copied');
  });

  it('keeps the order of the screen in RTL, and leaves out a column of checkboxes', async () => {
    await setUp((h) => {
      h.dir.set('rtl');
      h.rowSelection.set('multiple');
      h.columns.set([
        COLUMNS[2],
        { id: 'pick', header: 'Pick', rowSelector: true },
        { id: 'open', header: 'Open' },
        COLUMNS[0],
      ]);
    });
    await mark([3, 0], [3, 3]);
    expect((await copy())!.text).toBe('C1\t\tP1');
    expect(announcement()).toBe('1 row, 3 columns copied');
  });

  it('leaves the copy to others elsewhere', async () => {
    await setUp();
    await mark([3, 0], [4, 1]);
    document.getElementById('outside')!.focus();
    await settle();
    expect(await copy(document.getElementById('outside')!)).toBeNull();
    cell(1, 0).focus();
    await settle();
    expect(await copy()).toBeNull();
  });

  it('leaves a copy somebody handled already', async () => {
    await setUp();
    cell(3, 0).focus();
    await settle();
    const taken = (event: Event): void => event.preventDefault();
    gridElement().addEventListener('copy', taken);
    await copy(cell(3, 0));
    expect(announcement()).toBe('');
  });

  it('leaves the text marked in the active cell, but not one marked elsewhere', async () => {
    await setUp();
    cell(3, 0).focus();
    await settle();
    document.getSelection()!.selectAllChildren(cell(3, 0));
    expect(await copy()).toBeNull();
    keydown({ key: 'ArrowDown' });
    await settle();
    expect((await copy())!.text).toBe('P2');
    keydown({ key: 'ArrowDown', shiftKey: true });
    await settle();
    document.getSelection()!.selectAllChildren(cell(5, 0));
    expect((await copy())!.text).toBe('P2\r\nP3');
    document.getSelection()!.removeAllRanges();
  });

  it('waits for a drag to end', async () => {
    await setUp();
    mouseDown(cell(3, 0));
    await moveTo(middle(cell(5, 0)));
    expect(await copy()).toBeNull();
    await release();
    expect((await copy())!.text).toBe('P1\r\nP2\r\nP3');
  });

  it.each([
    ['without cellSelection', () => host.on.set(false)],
    ['in cards', () => host.cards.set(true)],
    ['once the grid is gone', () => fixture.destroy()],
  ])('listens no more %s', async (_name, change) => {
    const listen = vi.spyOn(document, 'addEventListener');
    await setUp();
    const signals = listen.mock.calls
      .filter(([type]) => type === 'copy' || type === 'paste')
      .map(([, , options]) => (options as AddEventListenerOptions).signal!);
    expect(signals.map((signal) => signal.aborted)).toEqual([false, false]);
    change();
    await fixture.whenStable();
    expect(signals.map((signal) => signal.aborted)).toEqual([true, true]);
  });

  it('gives the cells just marked, before the focus has followed the key', async () => {
    await setUp();
    cell(3, 0).focus();
    await settle();
    keydown({ key: 'ArrowDown' });
    expect(document.activeElement).toBe(cell(3, 0));
    expect((await copy(cell(3, 0)))!.text).toBe('P2');
    keydown({ key: 'ArrowDown', shiftKey: true });
    expect((await copy(cell(4, 0)))!.text).toBe('P2\r\nP3');
  });

  it('gives a cell that is not drawn yet', async () => {
    await setUp((h) => h.rows.set(people(10_000)));
    cell(3, 0).focus();
    await settle();
    keydown({ key: 'End', ctrlKey: true });
    expect((await copy(cell(3, 0)))!.text).toBe('C9999');
  });

  it('leaves the copy of a widget in a cell to the widget', async () => {
    await setUp();
    const field = document.createElement('input');
    cell(3, 0).append(field);
    field.focus();
    await settle();
    expect(await copy(field)).toBeNull();
  });

  it('is only for the grid with the focus', async () => {
    const other = TestBed.createComponent(ClipboardHost);
    await other.whenStable();
    await setUp();
    cell(3, 0).focus();
    await settle();
    expect((await copy())!.text).toBe('P1');
    const spoken = other.nativeElement.querySelector('[aria-live=polite][aria-atomic=true]');
    expect(spoken.textContent.trim()).toBe('');
    expect(announcement()).toBe('Cell copied');
  });

  it('copies the rows that are not drawn too', async () => {
    await setUp((h) => {
      h.rows.set(people(10_000));
      h.columns.set(
        Array.from({ length: 10 }, (_, index) => ({ ...COLUMNS[index % 3], id: `c${index}` })),
      );
    });
    cell(2, 0).focus();
    await settle();
    keydown({ key: 'a', ctrlKey: true });
    await settle();
    const copied = await copy();
    expect(copied!.text.split('\r\n')).toHaveLength(10_000);
  });
});

const EDITABLE: readonly WjGridColumn<Person>[] = [
  { ...COLUMNS[0], editable: true },
  { id: 'age', header: 'Age', field: 'age', type: 'number', width: 10, editable: true },
  { ...COLUMNS[2], editable: (row) => row.id !== 3 },
];

/** The event of Ctrl+V; says whether the grid took it. */
async function paste(text: string, target: Element = document.body): Promise<boolean> {
  const clipboardData = new DataTransfer();
  clipboardData.setData('text/plain', text);
  const event = clipboardEvent('paste', clipboardData);
  target.dispatchEvent(event);
  await settle();
  return event.defaultPrevented;
}

function markedCells(): number {
  return gridElement().querySelectorAll('[data-wj-grid-range]').length;
}

describe('pasting cells (#277)', () => {
  const setUpEditable = (configure: (h: ClipboardHost) => void = () => undefined): Promise<void> =>
    setUp((h) => {
      h.columns.set(EDITABLE);
      configure(h);
    });

  it('tells the app in one event, and marks the cells', async () => {
    await setUpEditable();
    cell(3, 1).focus();
    await settle();
    expect(await paste('70\tX\r\nold\tY\r\n72\tZ\r\n', cell(3, 1))).toBe(true);
    expect(host.events).toHaveLength(1);
    expect(host.events[0].source).toBe('paste');
    expect(host.rows().map((row) => `${row.age}${row.city}`)).toEqual(
      '0C0 70X 2Y 72C3 4C4 5C5 6C6 7C7'.split(' '),
    );
    expect(markedCells()).toBe(6);
    expect(active()).toBe(cell(5, 2));
    expect(announcement()).toBe('4 cells pasted, 2 not');
  });

  it('gives back exact values in their column', async () => {
    await setUpEditable((h) =>
      h.rows.update((all) => all.map((row) => ({ ...row, age: row.id + 0.12345 }))),
    );
    cell(3, 1).focus();
    await settle();
    const { text } = (await copy())!;
    expect(text).toBe('1.123');
    host.rows.update((all) => all.map((row) => (row.id === 1 ? { ...row, age: 50 } : row)));
    await settle();
    await mark([4, 1], [6, 1]);
    await paste(text);
    expect(
      host
        .rows()
        .map((row) => row.age)
        .slice(1, 5),
    ).toEqual([50, 1.12345, 1.12345, 1.12345]);
    expect(announcement()).toBe('3 cells pasted');
    await paste('1.5');
    expect(host.rows()[2].age).toBe(1.5);
  });

  it('leaves everything as it is when nothing can be pasted', async () => {
    await setUpEditable();
    await mark([3, 1], [4, 1]);
    expect(await paste('a\nb\nc')).toBe(true);
    expect(host.events).toEqual([]);
    expect(announcement()).toBe('Nothing pasted');
    expect(markedCells()).toBe(2);
    expect(active()).toBe(cell(4, 1));
  });

  it('leaves to others an empty clipboard, a field of the page and a header', async () => {
    await setUpEditable();
    cell(3, 0).focus();
    await settle();
    expect(await paste('')).toBe(false);
    document.getElementById('outside')!.focus();
    expect(await paste('a', document.getElementById('outside')!)).toBe(false);
    cell(1, 0).focus();
    await settle();
    expect(await paste('a')).toBe(false);
    expect(host.events).toEqual([]);
  });

  it('writes on the cell just made active, before the focus has followed the key', async () => {
    await setUpEditable();
    cell(3, 0).focus();
    await settle();
    keydown({ key: 'ArrowDown' });
    expect(await paste('X', cell(3, 0))).toBe(true);
    expect(host.rows().map((row) => row.name)).toEqual(
      people(8).map((row, index) => (index === 2 ? 'X' : row.name)),
    );
  });

  it('stops the repeats of a held Ctrl+V', async () => {
    await setUpEditable();
    cell(3, 0).focus();
    await settle();
    expect(keydown({ key: 'v', ctrlKey: true }).defaultPrevented).toBe(false);
    expect(keydown({ key: 'v', ctrlKey: true, repeat: true }).defaultPrevented).toBe(true);
    host.on.set(false);
    await settle();
    expect(keydown({ key: 'v', ctrlKey: true, repeat: true }).defaultPrevented).toBe(false);
  });

  it.each([
    { key: 'м', code: 'KeyV', ctrlKey: true },
    { key: 'v', code: 'KeyV', metaKey: true },
    { key: 'Insert', code: 'Insert', shiftKey: true },
  ])('knows every way to hold a paste: $key', async (init) => {
    await setUpEditable();
    cell(3, 0).focus();
    await settle();
    expect(keydown({ ...init, repeat: true }).defaultPrevented).toBe(true);
  });

  it('asks the column with its own parse, over a column of checkboxes, in RTL', async () => {
    await setUpEditable((h) => {
      h.dir.set('rtl');
      h.rowSelection.set('multiple');
      h.columns.set([
        { ...EDITABLE[0], format: () => 'x', parse: (text, row) => `${text}${row.id}` },
        { id: 'pick', header: 'Pick', rowSelector: true },
        EDITABLE[1],
      ]);
    });
    cell(3, 0).focus();
    await settle();
    await paste('N\t9');
    expect(host.rows()[1]).toMatchObject({ name: 'N1', age: 9 });
  });

  it('keeps exact values when the clipboard changes the line breaks', async () => {
    await setUpEditable((h) => {
      h.columns.set([{ ...EDITABLE[1], format: () => 'same' }]);
    });
    await mark([3, 0], [4, 0]);
    const { text } = (await copy())!;
    cell(6, 0).focus();
    await settle();
    await paste(text.replaceAll('\r\n', '\n'));
    expect(host.rows().map((row) => row.age)).toEqual([0, 1, 2, 3, 1, 2, 6, 7]);
  });

  it('waits for a drag to end, and leaves a widget its paste', async () => {
    await setUpEditable();
    mouseDown(cell(3, 0));
    await moveTo(middle(cell(5, 0)));
    expect(await paste('a')).toBe(false);
    await release();
    const field = document.createElement('input');
    cell(3, 0).append(field);
    field.focus();
    await settle();
    expect(await paste('a', field)).toBe(false);
  });

  it('ends the range when the answer of the app sorts the rows', async () => {
    await setUpEditable();
    cell(3, 1).focus();
    await settle();
    host.apply = (event) => {
      host.events.push(event);
      host.rows.update((rows) => [...rows].reverse());
    };
    await paste('70\n71');
    expect(host.events).toHaveLength(1);
    expect(markedCells()).toBe(0);
    expect(announcement()).toBe('2 cells pasted');
  });
});
