import type { ComponentFixture } from '@angular/core/testing';
import { type WjGridCalculatedColumn, type WjGridColumn } from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import {
  AMOUNT,
  type CalculatedHost,
  ORDERS,
  ORDER_COLUMNS,
  type Order,
  showCalculated,
  textsOf,
} from './testing/calculated-host';
import {
  active,
  announcement,
  cell,
  description,
  findItem,
  focusHeader,
  gridElement,
  headerCell,
  headers,
  item,
  press,
  settle,
} from './testing/grid-dom';

/* Writing calculated columns on a grid (#886, D11 to D14); the dialog alone has its own spec. */

const TAX: WjGridCalculatedColumn = { id: 'tax', header: 'Tax', expression: '[amount] * 0.2' };
const ADD = 'Add calculated column…';
const EDIT = 'Edit calculation…';
const REMOVE = 'Remove column';

let host: CalculatedHost;
let fixture: ComponentFixture<CalculatedHost>;

async function show(configure?: (host: CalculatedHost) => void): Promise<void> {
  ({ fixture, host } = await showCalculated(configure));
}

const dialog = (): HTMLDialogElement | null =>
  document.querySelector('wj-grid-calculated-dialog dialog');

const glyph = (header: string): HTMLElement | null =>
  headerCell(header).querySelector<HTMLElement>('.menu-glyph');

async function openMenu(header: string): Promise<void> {
  glyph(header)!.click();
  await settle();
}

async function choose(header: string, label: string): Promise<void> {
  await openMenu(header);
  item(label).click();
  await settle();
}

async function write(selector: 'input' | 'textarea', text: string): Promise<void> {
  const field = dialog()!.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
  field.value = text;
  field.dispatchEvent(new Event('input'));
  await settle();
}

async function save(): Promise<void> {
  dialog()!.querySelector<HTMLButtonElement>('[type="submit"]')!.click();
  await settle();
}

async function cancel(): Promise<void> {
  dialog()!.querySelector<HTMLButtonElement>('.actions [type="button"]')!.click();
  await settle();
}

async function focusCell(row: number, column: number): Promise<void> {
  await userEvent.click(cell(row, column));
  await settle();
}

async function announced(text: string): Promise<void> {
  await vi.waitFor(() => expect(announcement()).toContain(text));
}

describe('the menu of the headers (#886, D11)', () => {
  it('adds a column from any header that has a menu, also the one that always stays', async () => {
    await show((h) => {
      h.columns.set(ORDER_COLUMNS.map((column) => ({ ...column, groupable: false })));
    });
    for (const header of ['Product', 'Price', 'Quantity']) {
      await openMenu(header);
      expect(findItem(ADD), header).toBeDefined();
      expect(findItem(EDIT), header).toBeUndefined();
      await press('{Escape}');
    }
  });

  it('has the items after "Columns…"', async () => {
    await show((h) => {
      h.columns.set(ORDER_COLUMNS.map((column) => ({ ...column, hideable: true })));
    });
    await openMenu('Amount');
    const labels = [...gridElement().querySelectorAll<HTMLElement>('[role^=menuitem]')].map(
      (element) => element.textContent!.trim(),
    );
    const at = labels.findIndex((label) => label.startsWith('Columns…'));
    expect(at).toBeGreaterThan(-1);
    expect(labels.slice(at + 1, at + 4)).toEqual([ADD, EDIT, REMOVE]);
  });

  it('gives a menu to a calculated column that can do nothing else', async () => {
    await show((h) => {
      h.columns.set([{ id: 'price', header: 'Price', field: 'price', type: 'number' }]);
      h.calculated.set([{ ...AMOUNT, expression: '[price]' }]);
    });
    await openMenu('Amount');
    expect(findItem(EDIT)).toBeDefined();
    expect(findItem(REMOVE)).toBeDefined();
  });

  it('has none of them with `editable` off, nor without the component', async () => {
    await show((h) => h.editable.set(false));
    await openMenu('Product');
    expect(findItem(ADD)).toBeUndefined();
    expect(textsOf('Amount', 1)).toEqual(['30']);
    await press('{Escape}');
    host.editable.set(true);
    host.place.set('none');
    await settle();
    await openMenu('Product');
    expect(findItem(ADD)).toBeUndefined();
  });

  it('does not remove a column that another uses, and says which', async () => {
    await show((h) => h.calculated.set([AMOUNT, TAX]));
    await openMenu('Amount');
    expect(item(REMOVE).ariaDisabled).toBe('true');
    expect(description(item(REMOVE))).toContain('Used by Tax');
    item(REMOVE).click();
    await settle();
    expect(host.calculated()).toHaveLength(2);
  });
});

describe('a new column (#886, D12, D14)', () => {
  it('is added at the end, with its header focused and an announcement', async () => {
    await show();
    await choose('Price', ADD);
    expect(dialog()!.matches(':modal')).toBe(true);
    await write('input', 'Tax');
    await write('textarea', '[Amount] * 0.2');
    host.states.length = 0;
    await save();
    expect(dialog()).toBeNull();
    expect(headers()).toEqual(['Product', 'Price', 'Quantity', 'Amount', 'Tax']);
    expect(textsOf('Tax')).toEqual(['6', '10', '8', '']);
    expect(host.calculated()[1]).toMatchObject({ header: 'Tax', expression: '[amount] * 0.2' });
    expect(host.states).toHaveLength(1);
    expect(host.states[0].calculatedColumns).toEqual(host.calculated());
    expect(active()).toBe(headerCell('Tax'));
    await announced('Column Tax added');
  });

  it('scrolls into view', async () => {
    await show((h) =>
      h.columns.set(ORDER_COLUMNS.map((column) => ({ ...column, flex: undefined, width: 20 }))),
    );
    await choose('Product', ADD);
    await write('input', 'One');
    await write('textarea', '1');
    await save();
    const header = headerCell('One').getBoundingClientRect();
    expect(active()).toBe(headerCell('One'));
    expect(header.right).toBeLessThanOrEqual(gridElement().getBoundingClientRect().right + 1);
  });

  it('is written with the keyboard alone', async () => {
    await show();
    await choose('Price', ADD);
    await userEvent.keyboard('Half{Tab}[[Price]{Shift>}{Tab}{/Shift}{Tab}{End} / 2');
    await press('{Control>}{Enter}{/Control}');
    expect(textsOf('Half', 2)).toEqual(['15', '2.5']);
  });

  it('shows the first row in view, as it is sorted', async () => {
    await show((h) => h.sort.set([{ columnId: 'price', direction: 'asc' }]));
    host.component().edit('amount');
    await settle();
    expect(dialog()!.querySelector('.line')!.textContent!.trim()).toBe('First row: 50');
  });

  it('shows the first row of a group', async () => {
    await show((h) => h.groupBy.set(['product']));
    host.component().edit('amount');
    await settle();
    expect(dialog()!.querySelector('.line')!.textContent!.trim()).toMatch(/^First row: \d+$/);
  });

  it('leaves the focus on the active cell with cards', async () => {
    await show((h) => h.cards.set(true));
    expect(host.component().add()).toBe(true);
    await settle();
    await write('input', 'One');
    await write('textarea', '1');
    await save();
    expect(host.calculated()).toHaveLength(2);
    expect(gridElement().contains(document.activeElement)).toBe(true);
    await announced('Column One added');
  });
});

describe('with the keyboard (#886, D11)', () => {
  async function chooseByKey(header: string, keys: string, label: string): Promise<void> {
    await focusHeader(headers().indexOf(header));
    await press('{Alt>}{ArrowDown}{/Alt}');
    await press(keys);
    expect(active()).toBe(item(label));
    await press('{Enter}');
  }

  it('a column is changed', async () => {
    await show();
    await chooseByKey('Amount', '{End}{ArrowUp}', EDIT);
    await userEvent.keyboard(' + 1');
    await press('{Control>}{Enter}{/Control}');
    expect(host.calculated()[0].expression).toBe('[price] * [quantity] + 1');
    expect(active()).toBe(headerCell('Amount'));
  });

  it('a column is removed', async () => {
    await show();
    await chooseByKey('Amount', '{End}', REMOVE);
    expect(host.calculated()).toEqual([]);
    expect(active()).toBe(headerCell('Quantity'));
  });
});

describe('a change (#886, D12, D14)', () => {
  it('is of the entry in its place, with the focus back on the header', async () => {
    await show((h) => h.calculated.set([AMOUNT, TAX]));
    await choose('Amount', EDIT);
    await write('input', 'Gross');
    await write('textarea', '[Price]');
    await save();
    expect(host.calculated()).toEqual([
      { id: 'amount', header: 'Gross', expression: '[price]' },
      TAX,
    ]);
    expect(active()).toBe(headerCell('Gross'));
    await announced('Column Gross changed');
  });

  it('goes into the list as it is when it is saved', async () => {
    await show();
    await choose('Amount', EDIT);
    await write('textarea', '1');
    host.calculated.set([TAX, AMOUNT]);
    await settle();
    await save();
    expect(host.calculated()).toEqual([TAX, { ...AMOUNT, expression: '1' }]);
  });

  it.each([
    ['Escape', () => press('{Escape}')],
    ['Cancel', cancel],
    ['Save with nothing changed', save],
  ])('writes nothing with %s, and the focus goes back', async (_, close) => {
    await show();
    await choose('Amount', EDIT);
    await close();
    expect(dialog()).toBeNull();
    expect(host.calculated()).toEqual([AMOUNT]);
    expect(active()).toBe(headerCell('Amount'));
  });
});

describe('a removal (#886, D14)', () => {
  it('gives the focus to the header that takes its place', async () => {
    await show((h) => h.calculated.set([AMOUNT, { ...TAX, expression: '1' }]));
    await choose('Amount', REMOVE);
    expect(headers()).toEqual(['Product', 'Price', 'Quantity', 'Tax']);
    expect(active()).toBe(headerCell('Tax'));
    await announced('Column Amount removed');
    await choose('Tax', REMOVE);
    expect(active()).toBe(headerCell('Quantity'));
    expect(host.calculated()).toEqual([]);
    expect(host.states.at(-1)!.calculatedColumns).toEqual([]);
  });
});

describe('add() and edit() (#886, D11)', () => {
  it('open the dialog, and give the focus back to the button of the app', async () => {
    await show();
    const button = document.createElement('button');
    document.body.append(button);
    onTestFinished(() => button.remove());
    button.focus();
    expect(host.component().edit('amount')).toBe(true);
    await settle();
    expect(dialog()!.querySelector('input')!.value).toBe('Amount');
    await press('{Escape}');
    expect(document.activeElement).toBe(button);
  });

  it('gives the focus to the new column, not back to the button', async () => {
    await show();
    const button = document.createElement('button');
    document.body.append(button);
    onTestFinished(() => button.remove());
    button.focus();
    host.component().add();
    await settle();
    await write('input', 'One');
    await write('textarea', '1');
    await save();
    expect(active()).toBe(headerCell('One'));
  });

  it('give false for a second component of the grid', async () => {
    await show((h) => h.hasSecond.set(true));
    expect(host.second()!.add()).toBe(false);
    expect(host.second()!.edit('amount')).toBe(false);
  });

  it('do not end the row that is changed', async () => {
    await show((h) => {
      h.rowEditing.set(true);
      h.columns.set(ORDER_COLUMNS.map((column) => ({ ...column, editable: true })));
    });
    await focusCell(2, 0);
    await press('Desk{Tab}');
    host.component().edit('amount');
    await settle();
    expect(dialog()!.contains(document.activeElement)).toBe(true);
    await press('{Escape}');
    expect(host.ended).toEqual([]);
    await focusCell(3, 0);
    expect(host.ended).toEqual([1]);
  });

  it('give false for an id that is not there', async () => {
    await show();
    expect(host.component().edit('gone')).toBe(false);
    expect(host.component().edit('price')).toBe(false);
  });

  it('give false with `editable` off', async () => {
    await show((h) => h.editable.set(false));
    expect(host.component().add()).toBe(false);
    expect(host.component().edit('amount')).toBe(false);
  });

  it('give false without a grid', async () => {
    await show((h) => h.target.set({}));
    expect(host.component().add()).toBe(false);
  });

  it('give false with a dialog open, of the component or of the grid', async () => {
    await show((h) =>
      h.columns.set(ORDER_COLUMNS.map((column) => ({ ...column, hideable: true }))),
    );
    host.api.openColumnChooser();
    await settle();
    expect(host.component().add()).toBe(false);
    await press('{Escape}');
    expect(host.component().add()).toBe(true);
    expect(host.component().add()).toBe(false);
    await settle();
    expect(host.component().edit('amount')).toBe(false);
  });

  it('keep the dialogs of the grid closed while theirs is open (#991)', async () => {
    await show((h) =>
      h.columns.set(
        ORDER_COLUMNS.map((column) => ({ ...column, hideable: true, filterable: true })),
      ),
    );
    expect(host.component().add()).toBe(true);
    host.api.openColumnChooser();
    host.api.openColumnFilter('price');
    await settle();
    expect(document.querySelectorAll('dialog[open]')).toHaveLength(1);
    await press('{Escape}');
    host.api.openColumnFilter('price');
    await settle();
    expect(document.querySelector('wj-grid-filter-dialog dialog[open]')).not.toBeNull();
  });

  it('give false for a new column at the limit', async () => {
    await show((h) =>
      h.calculated.set(Array.from({ length: 50 }, (_, i) => ({ ...AMOUNT, id: `c${i}` }))),
    );
    expect(host.component().add()).toBe(false);
    expect(host.component().edit('c0')).toBe(true);
  });

  it('give false at the limit also when the app took the id of one', async () => {
    await show((h) =>
      h.calculated.set(
        Array.from({ length: 50 }, (_, i) => ({ ...AMOUNT, id: i ? `c${i}` : 'price' })),
      ),
    );
    expect(host.component().add()).toBe(false);
  });
});

describe('what goes with the dialog open (#886, D13)', () => {
  const NONE: readonly WjGridColumn<Order>[] = [...ORDER_COLUMNS, { id: 'amount', header: 'A' }];

  it.each([
    ['the entry', () => host.calculated.set([])],
    ['its place, taken by the app', () => host.columns.set(NONE)],
    ['`for`', () => host.target.set(host.other())],
    ['the component', () => host.place.set('none')],
  ])('%s: it closes and writes nothing', async (_, change) => {
    await show((h) => h.hasOther.set(true));
    await focusCell(2, 1);
    host.component().edit('amount');
    await settle();
    await write('input', 'Changed');
    host.states.length = 0;
    change();
    await settle();
    expect(dialog()).toBeNull();
    expect(host.calculated().some(({ header }) => header === 'Changed')).toBe(false);
    expect(host.states).toEqual([]);
    expect(document.activeElement).toBe(cell(2, 1));
  });

  it('leaves the dialog of a new column open when the list changes', async () => {
    await show();
    host.component().add();
    await settle();
    host.calculated.set([]);
    await settle();
    expect(dialog()).not.toBeNull();
  });

  it('stays open when the rows change, and closes with the page', async () => {
    await show();
    host.component().edit('amount');
    await settle();
    host.rows.set(ORDERS.slice(1));
    await settle();
    expect(dialog()!.open).toBe(true);
    const opened = dialog()!;
    fixture.destroy();
    expect(opened.open).toBe(false);
  });
});
