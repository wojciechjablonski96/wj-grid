import { Component, ErrorHandler, computed, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';
import {
  WjGrid,
  type WjGridCellsChange,
  type WjGridColumn,
  type WjGridEditorOption,
  type WjGridEditorOptionsLoad,
} from '@wojciechjablonski/grid-angular';
import {
  active,
  announcement,
  cell,
  description,
  elapse,
  fakeDelays,
  gridElement,
  keydown,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { mouseDown, release } from './testing/mouse';
import { finishTransitions } from './testing/transitions';

/* A cell edited by searching options that a function of the app loads (#786). Ada is row 2. */

interface Person {
  readonly id: number;
  readonly name: string;
  readonly city: unknown;
}

const CITY = 1;
const NAMES: Readonly<Record<number, string>> = { 1: 'Ancona', 2: 'Milan', 3: 'Rome' };
const CITIES: readonly WjGridEditorOption[] = [1, 2, 3].map((value) => ({
  value,
  label: NAMES[value],
}));
const MILAN = [CITIES[1]];

const LOADING = 'The options are loading';
const FAILED = 'The options did not load';

interface Question {
  readonly search: string;
  readonly abortSignal: AbortSignal;
  answer(options: readonly WjGridEditorOption[]): void;
  fail(reason: unknown): void;
}

@Component({
  imports: [WjGrid],
  template: `
    <button id="outside" type="button">Outside</button>
    <wj-grid
      ariaLabel="People"
      [cellSelection]="cellSelection()"
      [style.height.rem]="20"
      [style.width.rem]="30"
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId"
      (cellsChange)="onChange($event)"
    />
  `,
})
class LoadingHost {
  readonly questions: Question[] = [];
  readonly events: WjGridCellsChange<Person>[] = [];
  readonly cellSelection = signal(false);
  readonly load = signal<WjGridEditorOptionsLoad>(
    ({ search }, abortSignal) =>
      new Promise((answer, fail) => this.questions.push({ search, abortSignal, answer, fail })),
  );
  readonly rows = signal<readonly Person[]>(
    ['Ada', 'Bob', 'Cleo'].map((name, id) => ({ id, name, city: 3 - id })),
  );
  readonly columns = computed<readonly WjGridColumn<Person>[]>(() => [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, editable: true, width: 8 },
    {
      id: 'city',
      header: 'City',
      field: 'city',
      editable: true,
      width: 8,
      format: (city) => NAMES[city as number] ?? '',
      editor: { options: this.load() },
    },
    { id: 'again', header: 'Again', field: 'name', editable: true, width: 8 },
  ]);
  readonly rowId = (row: Person): number => row.id;

  onChange(event: WjGridCellsChange<Person>): void {
    this.events.push(event);
    this.rows.update((rows) =>
      rows.map((row) =>
        event.changes
          .filter((change) => change.row === row)
          .reduce((next, { columnId, value }) => ({ ...next, [columnId]: value }), row),
      ),
    );
  }
}

let fixture: ComponentFixture<LoadingHost>;
let host: LoadingHost;
let errors: unknown[];

async function setUp(configure: (h: LoadingHost) => void = () => undefined): Promise<void> {
  errors = [];
  TestBed.configureTestingModule({
    providers: [
      { provide: ErrorHandler, useValue: { handleError: (error: unknown) => errors.push(error) } },
    ],
  });
  fixture = TestBed.createComponent(LoadingHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

async function on(row: number, column: number): Promise<void> {
  mouseDown(cell(row, column));
  await release();
}

/** The city of Ada, which is Rome, is edited, with fake delays. */
async function open(configure?: (h: LoadingHost) => void): Promise<void> {
  await setUp(configure);
  await on(2, CITY);
  fakeDelays();
  await press('{F2}');
}

/** The same, with the answer to no text. */
async function openAnswered(): Promise<void> {
  await open();
  await answer(CITIES);
}

/** Answers the last question. */
async function answer(options: readonly WjGridEditorOption[]): Promise<void> {
  host.questions.at(-1)!.answer(options);
  await settle();
}

async function fail(): Promise<void> {
  host.questions.at(-1)!.fail('down');
  await settle();
}

function field(): HTMLInputElement | null {
  return gridElement().querySelector<HTMLInputElement>('[role=combobox]');
}

function popover(): HTMLElement {
  return gridElement().querySelector<HTMLElement>('wj-grid-option-search [popover]')!;
}

function labels(): string[] {
  return Array.from(gridElement().querySelectorAll('[role=option]'), (option) =>
    option.textContent!.trim(),
  );
}

function tryAgain(): HTMLButtonElement | null {
  return popover().querySelector('button');
}

const asked = (): string[] => host.questions.map(({ search }) => search);
const values = (): unknown[] => host.events.map(({ changes }) => changes[0].value);

async function write(text: string, init: InputEventInit = {}): Promise<void> {
  field()!.value = text;
  field()!.dispatchEvent(new InputEvent('input', { bubbles: true, ...init }));
  await settle();
}

/** Typed, and typing has rested. */
async function search(text: string): Promise<void> {
  await write(text);
  await elapse(300);
}

describe('options that a function loads (#786): asking', () => {
  it('asks for no text on opening, with the text of the cell in the field', async () => {
    await open();
    expect(asked()).toEqual(['']);
    expect(field()!.value).toBe('Rome');
    expect(popover().textContent).toContain(LOADING);
    expect(description(field()!)).toBe(LOADING);
    expect(field()!.getAttribute('aria-expanded')).toBe('false');
    expect(field()!.hasAttribute('aria-controls')).toBe(false);

    await answer(CITIES);
    expect(labels()).toEqual(['Ancona', 'Milan', 'Rome']);
    expect(field()!.getAttribute('aria-expanded')).toBe('true');
    expect(gridElement().querySelector('[aria-selected=true]')!.textContent).toContain('Rome');
  });

  it('asks for the first character at once, when typing opens the cell', async () => {
    await setUp();
    await on(2, CITY);
    await userEvent.keyboard('m');
    await settle();
    expect(asked()).toEqual(['m']);
  });

  it('asks when typing rests, and gives up the question before', async () => {
    await openAnswered();
    await write('m');
    expect(labels()).toEqual([]);
    await elapse(200);
    await write('mi');
    await elapse(299);
    expect(asked()).toEqual(['']);
    await elapse(1);
    expect(asked()).toEqual(['', 'mi']);
    await write('mil');
    expect(host.questions[1].abortSignal.aborted).toBe(true);
  });

  it('shows the last answer again when its text comes back', async () => {
    await openAnswered();
    await write('mi');
    await write('');
    expect(labels()).toHaveLength(3);
    await elapse(1000);
    expect(asked()).toEqual(['']);
  });

  it('lets what an input method composes rest, and asks for nothing when it is cancelled', async () => {
    await setUp();
    await on(2, CITY);
    fakeDelays();
    keydown({ key: 'Process' });
    await settle();
    expect(field()!.value).toBe('');
    expect(popover().textContent).toContain(LOADING);
    await write('n', { isComposing: true });
    expect(asked()).toEqual([]);
    await write('', { isComposing: true });
    field()!.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    await elapse(300);
    expect(asked()).toEqual(['']);
  });

  it('gives up the question when the editing ends', async () => {
    await open();
    await press('{Escape}');
    expect(host.questions[0].abortSignal.aborted).toBe(true);
    await answer(CITIES);
    expect(field()).toBeNull();
  });

  it('gives up the question when the row goes', async () => {
    await open();
    host.rows.set([]);
    await settle();
    expect(host.questions[0].abortSignal.aborted).toBe(true);
  });

  it('gives up the question when the grid goes', async () => {
    await open();
    fixture.destroy();
    expect(host.questions[0].abortSignal.aborted).toBe(true);
    host.questions[0].fail('down');
    await vi.advanceTimersByTimeAsync(1000);
    expect(errors).toEqual([]);
  });

  it('asks for nothing when the grid goes before typing rests', async () => {
    await openAnswered();
    await write('mil');
    fixture.destroy();
    await vi.advanceTimersByTimeAsync(1000);
    expect(asked()).toEqual(['']);
  });
});

describe('options that a function loads (#786): the end', () => {
  it('keeps the option that Enter finds', async () => {
    await openAnswered();
    await search('mil');
    await answer(MILAN);
    await press('{Enter}');
    expect(values()).toEqual([2]);
    expect(active()).toBe(cell(2, CITY));
    expect(cell(2, CITY).textContent).toContain('Milan');
  });

  it('sends nothing when nothing is searched, also while they load', async () => {
    await open();
    await press('{Enter}');
    expect(field()).toBeNull();
    expect(host.events).toEqual([]);
  });

  it.each(['{Enter}', '{Tab}'])('%s while they load says so, and asks at once', async (key) => {
    await openAnswered();
    await write('mil');
    await press(key);
    expect(field()).not.toBeNull();
    expect(announcement()).toBe(LOADING);
    // The line in place of the options says it already.
    expect(popover().textContent!.split(LOADING)).toHaveLength(2);
    expect(field()!.hasAttribute('aria-invalid')).toBe(false);
    expect(asked()).toEqual(['', 'mil']);
  });

  it('an answer within the same key press is shown, not kept', async () => {
    await open((h) =>
      h.load.set(() => ({
        subscribe: (observer) => {
          observer.next(MILAN);
          return { unsubscribe: () => undefined };
        },
      })),
    );
    await write('mil');
    await press('{Enter}');
    expect(host.events).toEqual([]);
    expect(labels()).toEqual(['Milan']);
    await press('{Enter}');
    expect(values()).toEqual([2]);
  });

  it('focus that leaves while they load changes nothing, and says why', async () => {
    await openAnswered();
    await write('mil');
    document.getElementById('outside')!.focus();
    await settle();
    expect(field()).toBeNull();
    expect(host.events).toEqual([]);
    expect(announcement()).toContain(LOADING);
  });
});

describe('options that a function loads (#786): failures and words', () => {
  it('shows and says a failure, and hands it to the app', async () => {
    await open();
    await fail();
    expect(description(field()!)).toBe(FAILED);
    expect(announcement()).toBe(FAILED);
    expect(errors).toEqual(['down']);
  });

  it('Enter asks again also when the first question failed, and Tab goes on', async () => {
    await open();
    await fail();
    await press('{Enter}');
    expect(asked()).toEqual(['', '']);
    expect(active()).toBe(field());
    await fail();
    await press('{Tab}');
    expect(field()).toBeNull();
    expect(active().getAttribute('aria-label')).toBe('Again, Ada');
    expect(asked()).toEqual(['', '']);
    expect(host.events).toEqual([]);
  });

  it('focus that leaves after a failure changes nothing, and says why', async () => {
    await openAnswered();
    await search('mil');
    await fail();
    document.getElementById('outside')!.focus();
    await settle();
    expect(field()).toBeNull();
    expect(host.events).toEqual([]);
    expect(announcement()).toContain(FAILED);
  });

  it('Enter asks again after a failure, a held one does not', async () => {
    await openAnswered();
    await search('mil');
    await fail();
    expect(keydown({ key: 'Enter', repeat: true }).defaultPrevented).toBe(true);
    await settle();
    expect(asked()).toEqual(['', 'mil']);
    await press('{Enter}');
    expect(asked()).toEqual(['', 'mil', 'mil']);
    await answer(MILAN);
    expect(labels()).toEqual(['Milan']);
    expect(host.events).toEqual([]);
  });

  it('Tab after a failure stays, and asks nothing', async () => {
    await openAnswered();
    await search('mil');
    await fail();
    await press('{Tab}');
    expect(field()).not.toBeNull();
    expect(asked()).toEqual(['', 'mil']);
    expect(popover().textContent!.split(FAILED)).toHaveLength(2);
  });

  it('"Try again" asks again, and leaves the focus in the field', async () => {
    await open();
    await fail();
    expect(tryAgain()!.textContent!.trim()).toBe('Try again');
    await userEvent.click(tryAgain()!);
    await settle();
    expect(asked()).toEqual(['', '']);
    expect(tryAgain()).toBeNull();
    expect(active()).toBe(field());
  });

  it('"Try again" has a background under the mouse', async () => {
    await open();
    await fail();
    await userEvent.hover(field()!); // away from the button, where the test before left the mouse
    finishTransitions();
    const rest = getComputedStyle(tryAgain()!).backgroundColor;
    await userEvent.hover(tryAgain()!);
    finishTransitions();
    expect(getComputedStyle(tryAgain()!).backgroundColor).not.toBe(rest);
  });

  it('typing after a failure asks for the new text', async () => {
    await openAnswered();
    await search('mil');
    await fail();
    await search('mila');
    expect(asked()).toEqual(['', 'mil', 'mila']);
  });

  it('says the number found, "No options", and that an answer is slow', async () => {
    await openAnswered();
    await search('mil');
    await elapse(500);
    expect(announcement()).toBe(LOADING);
    await answer(MILAN);
    await elapse(300);
    expect(announcement()).toBe('1 option found');

    await search('zzz');
    await answer([]);
    await elapse(300);
    expect(announcement()).toBe('No options');
    expect(popover().textContent).toContain('No options');
  });

  it('keeps its height while it loads', async () => {
    await openAnswered();
    const height = popover().offsetHeight;
    await write('mil');
    expect(popover().offsetHeight).toBe(height);
    await elapse(300);
    await answer(MILAN);
    expect(popover().offsetHeight).toBeLessThan(height);
  });
});
