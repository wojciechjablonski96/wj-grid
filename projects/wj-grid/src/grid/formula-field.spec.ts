import { WJ_GRID_EN, type WjGridColumn } from '@wojciechjablonski/grid-angular';
import { server, userEvent } from 'vitest/browser';
import { menuLabels, rightClick } from './testing/cell-menu';
import {
  COSTS,
  COST_COLUMNS,
  type CostLine,
  type FormulasHost,
  TOTAL_COLUMN,
  cellOf,
  problemOf,
  rowNumbers,
  showFormulas,
} from './testing/formulas-host';
import {
  active,
  announcement,
  description,
  elapse,
  fakeDelays,
  gridElement,
  item,
  keydown,
  press,
  settle,
} from './testing/grid-dom';
import { compose, endComposition } from './testing/input-method';

/* The field for formulas (#887, D15), on a real grid. Row `i` of the data is `aria-rowindex` `i + 2`. */

const [NUMBER, HANDLE, ITEM, PRICE, QUANTITY] = COST_COLUMNS;
const TEXT: WjGridColumn<CostLine> = { ...ITEM, formulas: true, editable: true };
const OPEN: Partial<WjGridColumn<CostLine>> = { formulas: true, editable: true };
const DUE = { id: 'due', header: 'Due', field: 'due', type: 'date', ...OPEN };
const PAID = { id: 'paid', header: 'Paid', field: 'paid', type: 'boolean', ...OPEN };
const GRADE = { id: 'grade', header: 'Grade', field: 'grade', type: 'number', ...OPEN };
const GRADES = { options: [1, 2].map((value) => ({ value, label: `Grade ${value}` })) };
const COLUMNS = [NUMBER, HANDLE, TEXT, PRICE, QUANTITY, TOTAL_COLUMN, DUE, PAID, GRADE].map(
  (column) => (column === GRADE ? { ...column, editor: GRADES } : column),
) as readonly WjGridColumn<CostLine>[];

const TEXTS = WJ_GRID_EN.texts;

let host: FormulasHost;

async function show(configure: (host: FormulasHost) => void = () => undefined): Promise<void> {
  ({ host } = await showFormulas((created) => {
    created.columns.set(COLUMNS);
    configure(created);
  }));
}

/** Presses keys on a cell; `[[` writes a `[`. */
async function on(header: string, ariaRowIndex: number, keys: string): Promise<void> {
  cellOf(header, ariaRowIndex).focus();
  await press(keys);
}

const area = (): HTMLTextAreaElement | null => gridElement().querySelector('textarea');

function field(): HTMLTextAreaElement {
  const shown = area();
  expect(shown, 'the field of formulas').not.toBeNull();
  expect(active()).toBe(shown);
  return shown!;
}

/** Puts a text in the open field, in place of what it has. */
async function write(text: string): Promise<void> {
  await userEvent.fill(field(), text);
  await settle();
}

/** Waits for the line under the field to follow the text. */
async function line(): Promise<string> {
  await elapse(500);
  return description(field());
}

const written = (): unknown => host.lastChange().value;

describe('the field opens (#887, D15)', () => {
  it.each(['{Enter}', '{F2}'])('on a cell with a formula, by %s', async (key) => {
    await show();
    await on('Total', 2, key);
    expect(field().value).toBe('=[Price] * [Quantity]');
    expect(field().getAttribute('aria-label')).toBe('Total, Lamp');
    expect(field().dir).toBe('ltr');
    expect(field().spellcheck).toBe(false);
    expect(description(field())).toBe('Result: 60');
    expect([field().selectionStart, field().selectionEnd]).toEqual([0, field().value.length]);
  });

  it('by a double click', async () => {
    await show();
    await userEvent.dblClick(cellOf('Total', 2));
    expect(field().value).toBe('=[Price] * [Quantity]');
  });

  it.each(['Item', 'Price', 'Due', 'Paid', 'Grade'])('by the key = on a cell of %s', async (of) => {
    await show();
    await on(of, 3, '=1');
    expect(field().value).toBe('=1');
  });

  it('with the first character of a value that replaces the formula', async () => {
    await show();
    await on('Total', 2, '42{Enter}');
    expect(host.lastChange()).toMatchObject({ value: 42, previous: '=[price] * [quantity]' });
    expect(active()).toBe(cellOf('Total', 2));
  });

  it('not by = in a column without formulas, whose field takes the character', async () => {
    await show(({ columns }) => columns.set([NUMBER, { ...TEXT, formulas: false }, PRICE]));
    await on('Item', 2, '=1');
    expect(area()).toBeNull();
    expect((active() as HTMLInputElement).value).toBe('=1');
  });

  it('from the menu of a cell without a formula, after its sign', async () => {
    await show();
    await rightClick(cellOf('Due', 2));
    item('Write formula…').click();
    await settle();
    expect(field().value).toBe('=');
    expect([field().selectionStart, field().selectionEnd]).toEqual([1, 1]);
    await press('{Enter}');
    expect(area()).toBeNull();
    expect(host.changes).toEqual([]);
  });

  it('from Edit in the menu of a cell with a formula', async () => {
    await show();
    await rightClick(cellOf('Total', 2));
    expect(menuLabels()).not.toContain('Write formula…');
    item('Edit').click();
    await settle();
    expect(field().value).toBe('=[Price] * [Quantity]');
  });

  it('nowhere while formulas are not calculated, but Delete takes one away (D2)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await show(({ hasFormulas }) => hasFormulas.set(false));
    for (const key of ['{Enter}', '=', '5']) {
      await on('Total', 2, key);
      expect(active()).toBe(cellOf('Total', 2));
    }
    await on('Item', 2, '=');
    expect(active()).toBe(cellOf('Item', 2));
    await rightClick(cellOf('Total', 2));
    expect(menuLabels()).not.toContain('Edit');
    expect(menuLabels()).not.toContain('Write formula…');
    await press('{Escape}');
    await on('Total', 2, '{Delete}');
    expect(written()).toBeNull();
  });
});

// Only Chromium lets a test compose a text as an input method does.
describe.skipIf(server.browser !== 'chromium')('the field opened by an input method (#986)', () => {
  it('leaves the formula when the composition is cancelled', async () => {
    await show();
    cellOf('Total', 2).focus();
    keydown({ key: 'Process', keyCode: 229 });
    await compose('n');
    expect(field().value).toBe('n');
    await compose('');
    await press('{Enter}');
    expect(area()).toBeNull();
    expect(host.changes).toEqual([]);
  });

  it('clears the cell when the composed text is deleted again', async () => {
    await show();
    cellOf('Total', 2).focus();
    keydown({ key: 'Process', keyCode: 229 });
    await compose('4');
    await endComposition('4');
    await press('{Backspace}{Enter}');
    expect(written()).toBeNull();
  });
});

describe('what the field keeps (#887, D15)', () => {
  it('a formula, with the keys of the rows', async () => {
    await show();
    await on('Total', 2, '{Enter}');
    await write('=[Total]2 + 1');
    await press('{Enter}');
    expect(written()).toBe('=[total]"R-2" + 1');
    expect(cellOf('Total', 2).textContent!.trim()).toBe('51');
    expect(active()).toBe(cellOf('Total', 2));
  });

  it('nothing with Escape', async () => {
    await show();
    await on('Total', 2, '{Enter}');
    await write('=1');
    await press('{Escape}');
    expect(area()).toBeNull();
    expect(host.changes).toEqual([]);
    expect(active()).toBe(cellOf('Total', 2));
  });

  it('the text with Tab, which goes on to the next cell', async () => {
    await show(({ columns }) => columns.set([NUMBER, QUANTITY, PRICE, TOTAL_COLUMN]));
    await on('Price', 2, '=6*7{Tab}');
    expect(written()).toBe('=6*7');
    expect(field().value).toBe('=[Price] * [Quantity]');
  });

  it('what is right when focus leaves', async () => {
    await show();
    await on('Price', 2, '=6*7');
    cellOf('Item', 4).focus();
    await settle();
    expect(written()).toBe('=6*7');
  });

  it('no change for the text it started with, although it is wrong', async () => {
    await show();
    await on('Total', 4, '{Enter}');
    expect(field().value).toBe('=[Price]"R-9"');
    expect(description(field())).toBe('There is no row “R-9”; texts are joined with &');
    expect(field().getAttribute('aria-invalid')).toBe('true');
    await press('{Enter}');
    expect(area()).toBeNull();
    expect(host.changes).toEqual([]);
  });

  it('values of every kind', async () => {
    await show();
    const values: readonly [string, string, unknown][] = [
      ['Item', 'Desk', 'Desk'],
      ['Price', '1,250.5', 1250.5],
      ['Due', '2026-12-31', '2026-12-31'],
      ['Paid', 'yes', true],
      ['Grade', '2', 2],
      ['Grade', '', null],
    ];
    for (const [header, text, value] of values) {
      await on(header, 2, '=');
      await write(text);
      await press('{Enter}');
      expect(written(), header).toBe(value);
    }
  });

  it.each([
    ['Price', 'a lot', TEXTS.notANumber],
    ['Due', '2026-02-31', TEXTS.notADate],
    ['Grade', '3', TEXTS.notReadable],
  ])('no value that %s cannot have', async (header, text, why) => {
    await show();
    await on(header, 2, '=');
    await write(text);
    await press('{Enter}');
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(description(field())).toBe(why);
    expect(host.changes).toEqual([]);
  });

  it('a formula written in the field of a number too', async () => {
    await show();
    await on('Price', 2, '{F2}{Home}=2*');
    expect((active() as HTMLInputElement).value).toBe('=2*30');
    await press('{Enter}');
    expect(written()).toBe('=2*30');
    expect(cellOf('Price', 2).textContent!.trim()).toBe('60');
  });

  it('no line breaks', async () => {
    await show();
    await on('Price', 2, '=');
    await write('=1 +\n2');
    await press('{Enter}');
    expect(written()).toBe('=1 + 2');
  });

  it('a formula in place of a wrong one that `validate` refuses by its result (D16)', async () => {
    const validate = vi.fn((value: unknown) => (Number(value) < 0 ? 'Not below zero' : null));
    await show(({ columns }) =>
      columns.set([NUMBER, ITEM, PRICE, QUANTITY, { ...TOTAL_COLUMN, validate }]),
    );
    await on('Total', 2, '=0-1{Enter}');
    expect(validate).toHaveBeenLastCalledWith(-1, expect.objectContaining({ id: 'R-1' }));
    expect(description(field())).toBe('Not below zero');
    validate.mockClear();
    await write('=1/0');
    await press('{Enter}');
    expect(written()).toBe('=1/0');
    expect(validate).not.toHaveBeenCalled();
  });
});

describe('something wrong (#887, D13, D15)', () => {
  it('keeps the field open, with the wrong part marked', async () => {
    await show();
    await on('Total', 2, '{Enter}');
    await write('=[Price] + [Cost]');
    await press('{Enter}');
    const { selectionStart, selectionEnd, value } = field();
    expect(value.slice(selectionStart, selectionEnd)).toBe('[Cost]');
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(description(field())).toContain('Cost');
    expect(host.changes).toEqual([]);
    // The line is a status: it speaks by itself, but only when it changes.
    expect(announcement()).toBe('');
    await press('{Enter}');
    await vi.waitFor(() => expect(announcement()).toBe(description(field())));
  });

  it('marks the part in the field of a number too', async () => {
    await show();
    await on('Price', 2, '{F2}');
    await userEvent.fill(active(), '=2 * [Cost]');
    await press('{Enter}');
    const input = active() as HTMLInputElement;
    expect(input.value.slice(input.selectionStart!, input.selectionEnd!)).toBe('[Cost]');
  });

  it('is said when the text is lost', async () => {
    await show();
    await on('Price', 2, '=[[Cost]');
    cellOf('Item', 4).focus();
    await settle();
    expect(area()).toBeNull();
    expect(host.changes).toEqual([]);
    await vi.waitFor(() => expect(announcement()).toMatch(/^Not changed.*Cost/));
  });

  it('accepts a formula that reads a wrong cell, which the cell shows', async () => {
    await show();
    await on('Price', 2, '=[[Total]3{Enter}');
    expect(area()).toBeNull();
    expect(written()).toBe('=[total]"R-3"');
    expect(problemOf(cellOf('Price', 2))).toContain('[Total]3 cannot be calculated');
    await vi.waitFor(() => expect(announcement()).toContain('[Total]3 cannot be calculated'));
  });
});

describe('the line under the field (#887, D15)', () => {
  it('follows the text half a second after the last key', async () => {
    fakeDelays();
    await show();
    await on('Price', 2, '=1/');
    const status = gridElement().querySelector('wj-grid-formula-field [role=status]')!;
    expect(status.textContent).toBe('');
    await elapse(499);
    expect(status.textContent).toBe('');
    await elapse(1);
    expect(status.textContent).not.toBe('');
    expect(field().getAttribute('aria-invalid')).toBe('true');
    await press('0');
    expect(await line()).toBe('Result: blank');
    expect(field().hasAttribute('aria-invalid')).toBe(false);
    await press('{Backspace}4');
    expect(await line()).toBe('Result: 0.25');
  });

  it('says a result as the cell would show it', async () => {
    fakeDelays();
    const format = (value: unknown) => `€${Number(value).toFixed(2)}`;
    await show(({ columns }) => columns.set([NUMBER, ITEM, { ...PRICE, format }]));
    await on('Price', 2, '=42');
    expect(await line()).toBe('Result: €42.00');
  });

  it('is empty for a value, and for the sign alone', async () => {
    fakeDelays();
    await show();
    await on('Price', 2, '=');
    expect(await line()).toBe('');
    await press('{Backspace}12');
    expect(await line()).toBe('');
  });

  it('begins with what the app says of the cell', async () => {
    const cellError = () => 'Over budget';
    await show(({ columns }) =>
      columns.set([...COST_COLUMNS.slice(0, -1), { ...TOTAL_COLUMN, cellError }]),
    );
    await on('Total', 5, '{Enter}');
    expect(description(field())).toBe('Over budget');
    expect(field().getAttribute('aria-invalid')).toBe('true');
  });
});

describe('the addresses while the field is open (#887, D15)', () => {
  const NEW: CostLine = { id: 'R-0', item: 'Sofa', price: 7, quantity: 1, total: 700 };

  it('stay as they were, also on the screen', async () => {
    await show();
    await on('Price', 2, '=');
    host.rows.update((rows) => [NEW, ...rows]);
    await settle();
    expect(rowNumbers().slice(0, 4)).toEqual(['', '1', '2', '3']);
    await write('=[Total]2');
    await press('{Enter}');
    expect(written()).toBe('=[total]"R-2"');
    expect(rowNumbers().slice(0, 3)).toEqual(['1', '2', '3']);
  });

  it('go with the field when nothing calculates any longer', async () => {
    await show();
    await on('Price', 2, '=');
    await write('=[Quantity] * 2');
    host.hasFormulas.set(false);
    await settle();
    expect(area()).toBeNull();
    expect(announcement()).toBe(TEXTS.cellNotChanged(null));
    expect(host.changes).toEqual([]);
  });

  it('leave a field of the grid, which takes no formula then', async () => {
    await show();
    await on('Price', 2, '{F2}');
    host.hasFormulas.set(false);
    await settle();
    await press('{Control>}a{/Control}=[[Quantity] * 2{Enter}');
    expect(host.changes).toEqual([]);
    expect(announcement()).toBe(TEXTS.notReadable);
    await press('{Control>}a{/Control}7{Enter}');
    expect(host.changes).toMatchObject([{ changes: [{ value: 7 }] }]);
  });

  it('are live again when the row goes away', async () => {
    await show();
    await on('Price', 2, '=5');
    host.rows.update((rows) => [NEW, ...rows.slice(1)]);
    await settle();
    expect(area()).toBeNull();
    expect(rowNumbers()).toEqual(['1', '2', '3', '4']);
    await vi.waitFor(() => expect(announcement()).toBe('Not changed'));
  });

  it('are live again when formulas are no longer calculated', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await show();
    await on('Total', 2, '{Enter}');
    host.hasFormulas.set(false);
    await settle();
    expect(area()).toBeNull();
    expect(COSTS).toBe(host.rows());
  });
});
