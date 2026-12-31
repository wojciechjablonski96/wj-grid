import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import { WJ_GRID_CALCULATED_EN } from '../../core/i18n/calculated-texts';
import { WJ_GRID_EN, WJ_GRID_IT } from '../../core/i18n/wj-grid-texts';
import type { WjGridCalculatedColumn } from '../../core/model/wj-grid-calculated-column';
import { WjGridCalculatedDialog } from './wj-grid-calculated-dialog';

/* The dialog alone (#886, D12, D13); on a grid: grid/calculated-writing.spec.ts. */

const COLUMNS: readonly WjGridColumn<{ price: number }>[] = [
  { id: 'price', header: 'Price', field: 'price', type: 'number', groupable: true },
  { id: 'day', header: 'Day', value: () => '2026-03-05', type: 'date' },
];
const DOUBLE: WjGridCalculatedColumn = {
  id: 'double',
  header: 'Double',
  expression: '[price] * 2',
  aggregate: 'sum',
};

let fixture: ComponentFixture<WjGridCalculatedDialog>;
let events: unknown[];
let before: HTMLButtonElement;
const list = signal<readonly WjGridCalculatedColumn[]>([]);
const appColumns = signal(COLUMNS);
const isRemote = signal(false);
const row = signal<{ price: number } | null>(null);

beforeEach(() => {
  events = [];
  list.set([DOUBLE]);
  appColumns.set(COLUMNS);
  isRemote.set(false);
  row.set({ price: 18 });
  before = document.createElement('button');
  document.body.append(before);
  before.focus();
});

afterEach(() => before.remove());

async function show(entry: WjGridCalculatedColumn | null, set = WJ_GRID_EN): Promise<void> {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  fixture = TestBed.createComponent(WjGridCalculatedDialog);
  fixture.componentRef.setInput('entry', entry);
  fixture.componentRef.setInput('options', {
    texts: WJ_GRID_CALCULATED_EN,
    change: (column: WjGridColumn<unknown>) => column,
  });
  fixture.componentRef.setInput('port', {
    list,
    appColumns,
    isRemote,
    isPinnedRow: () => false,
    firstRow: () => row(),
    intl: { locale: signal(set.locale), texts: signal(set.texts) },
    focusCell: () => events.push('focusCell'),
  });
  fixture.componentInstance.saved.subscribe((saved) => events.push(saved));
  fixture.componentInstance.closed.subscribe(() => events.push('closed'));
  await fixture.whenStable();
}

const part = <E extends HTMLElement>(selector: string): E =>
  (fixture.nativeElement as HTMLElement).querySelector<E>(selector)!;
const nameField = (): HTMLInputElement => part('input');
const field = (): HTMLTextAreaElement => part('textarea');
const line = (): string => part('.line').textContent.trim();
const selects = (): HTMLSelectElement[] => [
  ...(fixture.nativeElement as HTMLElement).querySelectorAll('select'),
];
const labels = (select: HTMLSelectElement): string[] =>
  Array.from(select.options, (option) => option.textContent.trim());

function write(target: HTMLInputElement | HTMLTextAreaElement, text: string): void {
  target.value = text;
  target.dispatchEvent(new Event('input'));
}

async function choose(select: HTMLSelectElement, value: string): Promise<void> {
  select.value = value;
  select.dispatchEvent(new Event('change'));
  await fixture.whenStable();
}

async function pass(ms: number): Promise<void> {
  vi.advanceTimersByTime(ms);
  await fixture.whenStable();
}

/** Gives what the dialog said at once: the browser's own `close` comes later, and is `closed` too. */
async function save(): Promise<unknown[]> {
  part<HTMLButtonElement>('[type="submit"]').click();
  const said = [...events];
  await fixture.whenStable();
  return said;
}

async function insert(): Promise<void> {
  part<HTMLButtonElement>('.insert button').click();
  await fixture.whenStable();
}

describe('WjGridCalculatedDialog (#886, D12)', () => {
  it('starts a new column with an empty name, which has the focus', async () => {
    await show(null);
    expect(part('h2').textContent).toBe('Add calculated column');
    expect(document.activeElement).toBe(nameField());
    expect([nameField().value, field().value, line()]).toEqual(['', '', '']);
  });

  it('shows a column with the headers people know, and the cursor at the end', async () => {
    await show(DOUBLE);
    expect(part('h2').textContent).toBe('Edit calculation');
    expect(nameField().value).toBe('Double');
    expect(field().value).toBe('[Price] * 2');
    expect(document.activeElement).toBe(field());
    expect(field().selectionStart).toBe(field().value.length);
    expect(line()).toBe('First row: 36');
  });

  it('inserts what the list shows, before anything is chosen', async () => {
    await show(null);
    expect(selects()[0].selectedOptions[0].textContent.trim()).toBe('Price');
    await insert();
    expect(field().value).toBe('[Price]');
  });

  it('gives the column once it is closed, with the focus back', async () => {
    await show(null);
    write(nameField(), ' Margin ');
    write(field(), '[Price] - [double]');
    expect(await save()).toEqual([
      {
        id: expect.stringMatching(/^calculated-\w+$/),
        header: 'Margin',
        expression: '[price] - [double]',
      },
    ]);
    expect(part<HTMLDialogElement>('dialog').open).toBe(false);
    expect(document.activeElement).toBe(before);
  });

  it('gives a changed column its id and its total', async () => {
    await show(DOUBLE);
    write(field(), '[Price] * 3');
    expect(await save()).toEqual([{ ...DOUBLE, expression: '[price] * 3' }]);
  });

  it('gives nothing without a change', async () => {
    await show(DOUBLE);
    expect(await save()).toEqual(['closed']);
  });

  it('gives nothing when it is cancelled', async () => {
    await show(DOUBLE);
    write(field(), '1');
    part<HTMLButtonElement>('.actions [type="button"]').click();
    expect(events).toEqual(['closed']);
    expect(document.activeElement).toBe(before);
  });

  it('saves with Ctrl+Enter, from any field, and not while a word is composed', async () => {
    await show(null);
    write(nameField(), 'Margin');
    write(field(), '1');
    const keydown = (init: KeyboardEventInit) =>
      nameField().dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, ...init }));
    keydown({ key: 'Enter', ctrlKey: true, isComposing: true });
    expect(events).toEqual([]);
    keydown({ key: 'Enter', ctrlKey: true });
    expect(events).toHaveLength(1);
  });

  it('asks once before Escape discards a change, of the total too', async () => {
    await show(DOUBLE);
    const escape = (): boolean =>
      part('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
    await choose(selects()[1], 'max');
    expect(escape()).toBe(false);
    await fixture.whenStable();
    expect(part('.status').textContent).toContain('not saved');
    await choose(selects()[1], 'min');
    expect(part('.status').textContent).toBe('');
    expect(escape()).toBe(false);
    expect(escape()).toBe(true);
  });

  it('lets Escape close it when nothing changed', async () => {
    await show(DOUBLE);
    expect(part('dialog').dispatchEvent(new Event('cancel', { cancelable: true }))).toBe(true);
  });
});

describe('the app changes while people write (#886, D13)', () => {
  it('keeps what is written when a header changes', async () => {
    await show(DOUBLE);
    write(field(), '[Price] * 3');
    appColumns.set(COLUMNS.map((column) => ({ ...column, header: `${column.header} (1)` })));
    await fixture.whenStable();
    expect(field().value).toBe('[Price] * 3');
  });
});

describe('the line under the expression (#886, D13)', () => {
  it('changes half a second after the last key', async () => {
    await show(null);
    write(field(), '[Price]');
    await pass(400);
    write(field(), '[Price] / 4');
    await pass(400);
    expect(line()).toBe('');
    await pass(100);
    expect(line()).toBe('First row: 4.5');
    write(field(), '[Prise]');
    await pass(500);
    expect(line()).toBe('There is no column “Prise”');
    expect(field().ariaInvalid).toBeNull();
    write(field(), ' ');
    await pass(500);
    expect(line()).toBe('');
  });

  it('describes the field, and speaks', async () => {
    await show(null);
    expect(part('.line').matches(':empty')).toBe(true);
    expect(part('.line').id).toBe(field().getAttribute('aria-describedby'));
    expect(part('.line').getAttribute('role')).toBe('status');
  });

  it('is empty without rows', async () => {
    row.set(null);
    await show(DOUBLE);
    expect(line()).toBe('');
  });
});

describe('Save with something wrong (#886, D13)', () => {
  it('stops at the name first', async () => {
    await show(null);
    field().focus();
    expect(await save()).toEqual([]);
    expect(document.activeElement).toBe(nameField());
    expect(nameField().ariaInvalid).toBe('true');
    expect(field().ariaInvalid).toBeNull();
    const problem = part(`#${nameField().getAttribute('aria-describedby')}`);
    expect(problem.textContent).toBe('Write a name');
    // The focus may be there already, and then nothing else would say it.
    expect(problem.getAttribute('role')).toBe('alert');
    write(nameField(), 'price');
    await fixture.whenStable();
    expect(nameField().ariaInvalid).toBeNull();
    await save();
    expect(part('.problem').textContent).toBe('There is already a column “price”');
  });

  it('selects the wrong part of the expression', async () => {
    await show(null);
    write(nameField(), 'Margin');
    write(field(), '[Price] * [Prise]');
    expect(await save()).toEqual([]);
    expect(document.activeElement).toBe(field());
    expect(field().ariaInvalid).toBe('true');
    expect(line()).toBe('There is no column “Prise”');
    expect([field().selectionStart, field().selectionEnd]).toEqual([10, 17]);
    write(field(), '[Price]');
    await fixture.whenStable();
    expect(field().ariaInvalid).toBeNull();
  });

  it('puts the cursor where something is missing', async () => {
    await show(null);
    write(nameField(), 'Margin');
    await save();
    expect(line()).toBe('The expression is empty');
    write(field(), '([Price] + ) * 2');
    await save();
    expect(line()).toBe('A value is missing after “+”');
    expect(field().selectionStart).toBe(field().selectionEnd);
  });

  it('does not let a column go as it was when it is wrong', async () => {
    const wrong = { ...DOUBLE, expression: '[gone]' };
    list.set([wrong]);
    await show(wrong);
    expect(line()).toBe('There is no column “gone”');
    expect(await save()).toEqual([]);
  });
});

describe('Insert (#886, D12)', () => {
  it('has the other columns and the functions', async () => {
    await show(DOUBLE);
    const groups = [...selects()[0].querySelectorAll('optgroup')];
    expect(groups.map(({ label }) => label)).toEqual(['Columns', 'Functions']);
    expect(labels(selects()[0]).slice(0, 3)).toEqual(['Price', 'Day', 'IF']);
  });

  it('puts what is chosen in place of the selection, with the cursor after it', async () => {
    await show(DOUBLE);
    field().setSelectionRange(10, 11);
    await choose(selects()[0], 'column:day');
    expect(field().value).toBe('[Price] * 2');
    await insert();
    expect(field().value).toBe('[Price] * [Day]');
    expect(document.activeElement).toBe(field());
    expect(field().selectionStart).toBe(15);
    await pass(500);
    expect(line()).toContain('Day');
  });

  it('puts the cursor in the brackets of a function, which has a line of its own', async () => {
    await show(null);
    expect(selects()[0].hasAttribute('aria-describedby')).toBe(false);
    await choose(selects()[0], 'function:ABS');
    const help = part(`#${selects()[0].getAttribute('aria-describedby')}`);
    expect(help.textContent).toBe('ABS(number): the number without its sign');
    await insert();
    expect(field().value).toBe('ABS()');
    expect(field().selectionStart).toBe(4);
  });

  it('starts at the first of the list', async () => {
    await show(null);
    await insert();
    expect(field().value).toBe('[Price]');
  });
});

describe('Total (#886, D12)', () => {
  it('has those that suit the kind, and drops one that no longer does', async () => {
    await show(DOUBLE);
    expect(selects()[1].value).toBe('sum');
    write(field(), '[Day]');
    await pass(500);
    expect(labels(selects()[1])).toEqual(['None', 'Minimum', 'Maximum', 'Count']);
    expect(selects()[1].value).toBe('');
    expect(await save()).toEqual([{ id: 'double', header: 'Double', expression: '[day]' }]);
  });

  it('stays as it is while the expression is wrong', async () => {
    await show(DOUBLE);
    write(field(), '[Day');
    await pass(500);
    expect(labels(selects()[1])).toHaveLength(6);
    expect(selects()[1].value).toBe('sum');
  });

  it('is not there without groups, or with the rows of a server, and is kept', async () => {
    isRemote.set(true);
    await show(DOUBLE);
    expect(selects()).toHaveLength(1);
    write(field(), '1');
    expect(await save()).toEqual([{ ...DOUBLE, expression: '1' }]);
  });

  it('is not there when no column can be grouped', async () => {
    appColumns.set(COLUMNS.map((column) => ({ ...column, groupable: false })));
    await show(null);
    expect(selects()).toHaveLength(1);
  });
});

it('writes as the language does', async () => {
  await show({ ...DOUBLE, expression: 'ROUND([price] * 1.5, 1)' }, WJ_GRID_IT);
  expect(field().value).toBe('ROUND([Price] * 1,5; 1)');
});
