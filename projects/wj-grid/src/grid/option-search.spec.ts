import { Component, computed, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';
import {
  WjGrid,
  type WjGridCellsChange,
  type WjGridColumn,
  type WjGridEditorOption,
  type WjGridRowEditEnd,
} from '@wojciechjablonski/grid-angular';
import {
  active,
  announcement,
  cell,
  description,
  elapse,
  fakeDelays,
  frames,
  gridElement,
  keydown,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { mouseDown, release } from './testing/mouse';
import { iconIn } from './testing/icons';

/* A cell edited by searching a list of options (#786). Ada is row 2, Bob row 3, Cleo row 4. */

interface Person {
  readonly id: number;
  readonly name: string;
  readonly city: unknown;
  readonly code: string;
}

const NAME = 0;
const CITY = 1;

const CITIES: readonly WjGridEditorOption[] = [
  { value: 1, label: 'Ancona' },
  { value: 2, label: 'Milan' },
  { value: 3, label: 'Rome' },
  { value: 4, label: 'Rome North' },
];

const CODES: readonly WjGridEditorOption[] = [
  { value: '#0', label: 'Zero' },
  { value: '#1', label: 'One' },
];

const PEOPLE: readonly Person[] = ['Ada', 'Bob', 'Cleo'].map((name, id) => ({
  id,
  name,
  city: 3,
  code: `#${id}`,
}));

function numbered(count: number): WjGridEditorOption[] {
  return Array.from({ length: count }, (_, index) => ({ value: index, label: `Option ${index}` }));
}

@Component({
  imports: [WjGrid],
  template: `
    <button id="outside" type="button">Outside</button>
    <div [style.padding-block-start.px]="offset()">
      <wj-grid
        ariaLabel="People"
        [cellMenu]="true"
        [undo]="true"
        [rowEditing]="true"
        [cellSelection]="cellSelection()"
        [rowSelection]="selects() ? 'multiple' : undefined"
        [selectOnClick]="selects()"
        [dir]="dir()"
        [style.height.rem]="height()"
        [style.width.rem]="30"
        [columns]="columns()"
        [rows]="rows()"
        [rowId]="rowId"
        [(selectedKeys)]="selection"
        (cellsChange)="onChange($event)"
        (rowEditEnd)="ends.push($event)"
      />
    </div>
  `,
})
class SearchHost {
  readonly offset = signal(0);
  readonly height = signal(20);
  readonly cellSelection = signal(false);
  readonly selects = signal(false);
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly rows = signal(PEOPLE);
  readonly writes = signal(true);
  readonly options = signal(CITIES);
  readonly patch = signal<Partial<WjGridColumn<Person>>>({});
  readonly next = signal<Partial<WjGridColumn<Person>>>({});
  readonly selection = signal<readonly unknown[]>([]);
  readonly events: WjGridCellsChange<Person>[] = [];
  readonly ends: WjGridRowEditEnd<Person>[] = [];
  whenChanged: () => void = () => undefined;
  readonly columns = computed<readonly WjGridColumn<Person>[]>(() => [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, editable: true, width: 8 },
    {
      id: 'city',
      header: 'City',
      field: 'city',
      editable: true,
      width: 8,
      format: (city) => this.options().find(({ value }) => value === city)?.label ?? `(${city})`,
      editor: { options: this.options(), searchable: true },
      ...this.patch(),
    },
    { id: 'code', header: 'Code', field: 'code', editable: true, width: 8, ...this.next() },
  ]);
  readonly rowId = (row: Person): number => row.id;

  onChange(event: WjGridCellsChange<Person>): void {
    this.events.push(event);
    if (this.writes()) {
      const [{ row, columnId, value }] = event.changes;
      this.rows.update((rows) =>
        rows.map((other) => (other.id === row.id ? { ...other, [columnId]: value } : other)),
      );
    }
    this.whenChanged();
  }
}

let fixture: ComponentFixture<SearchHost>;
let host: SearchHost;

async function setUp(configure: (h: SearchHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(SearchHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

async function on(row: number, column: number): Promise<void> {
  mouseDown(cell(row, column));
  await release();
}

/** The city of Ada is edited. */
async function open(configure?: (h: SearchHost) => void): Promise<void> {
  await setUp(configure);
  await on(2, CITY);
  await press('{F2}');
  await frames(2);
  await settle();
}

function field(): HTMLInputElement | null {
  return gridElement().querySelector<HTMLInputElement>('[role=combobox]');
}

function popover(): HTMLElement {
  return gridElement().querySelector<HTMLElement>('wj-grid-option-search [popover]')!;
}

function listbox(): HTMLElement | null {
  return gridElement().querySelector<HTMLElement>('[role=listbox]');
}

function options(): HTMLElement[] {
  return Array.from(gridElement().querySelectorAll<HTMLElement>('[role=option]'));
}

function labels(): string[] {
  return options().map((option) => option.textContent!.trim());
}

function option(label: string): HTMLElement {
  return options().find((element) => element.textContent!.trim() === label)!;
}

function activeOption(): HTMLElement | null {
  return document.getElementById(field()!.getAttribute('aria-activedescendant') ?? '');
}

function values(): unknown[] {
  return host.events.map(({ changes }) => changes[0].value);
}

/** Takes the place of the text, as typing over it does. */
async function write(text: string): Promise<void> {
  field()!.value = text;
  field()!.dispatchEvent(new InputEvent('input', { bubbles: true }));
  await settle();
  await settle();
}

function outside(): HTMLElement {
  return (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('#outside')!;
}

const REFUSAL = 'Choose one of the options';

describe('a searchable list (#786): starting', () => {
  it.each(['{Enter}', '{F2}'])(
    '%s opens the label, all of it marked, and the list',
    async (key) => {
      await setUp();
      await on(2, CITY);
      await press(key);
      expect(active()).toBe(field());
      expect(field()!.value).toBe('Rome');
      expect(field()!.selectionEnd! - field()!.selectionStart!).toBe(4);
      expect(popover().matches(':popover-open')).toBe(true);
      expect(labels()).toEqual(['Ancona', 'Milan', 'Rome', 'Rome North']);
      expect(activeOption()).toBe(option('Rome'));
    },
  );

  it('a double click opens it', async () => {
    await setUp();
    await userEvent.dblClick(cell(2, CITY));
    expect(active()).toBe(field());
  });

  it('typing takes the place of the value, its first character included', async () => {
    await setUp();
    await on(2, CITY);
    await userEvent.keyboard('mi');
    await settle();
    expect(field()!.value).toBe('mi');
    expect(labels()).toEqual(['Milan']);
    await press('{Enter}');
    expect(values()).toEqual([2]);
    expect(active()).toBe(cell(2, CITY));
  });

  it('searches what an input method composes, and leaves it its keys', async () => {
    await open();
    field()!.value = 'mi';
    field()!.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
    await settle();
    expect(labels()).toEqual(['Milan']);
    expect(field()!.value).toBe('mi');
    expect(keydown({ key: 'ArrowDown', isComposing: true }).defaultPrevented).toBe(false);
    keydown({ key: 'Enter', isComposing: true });
    await settle();
    expect(field()).not.toBeNull();
  });

  it('Edit in the menu of the cell opens it', async () => {
    await setUp();
    await on(2, CITY);
    await press('{Shift>}{F10}{/Shift}');
    expect(active().textContent).toContain('Edit');
    await press('{Enter}');
    expect(active()).toBe(field());
    expect(popover().matches(':popover-open')).toBe(true);
  });

  it('a wrong value has its reason in the popover from the start', async () => {
    await open((h) => h.patch.set({ cellError: () => 'Closed' }));
    expect(popover().textContent).toContain('Closed');
    expect(description(field()!)).toBe('Closed');
    expect(gridElement().querySelector('wj-grid-cell-message')).toBeNull();
  });

  it('a list that is not searchable stays the select of the browser', async () => {
    await setUp((h) => h.patch.set({ editor: { options: CITIES } }));
    await on(2, CITY);
    await press('{F2}');
    expect(field()).toBeNull();
    expect(active().localName).toBe('select');
  });
});

describe('a searchable list (#786): keys', () => {
  it('marks the option of the value, also when another is active', async () => {
    await open();
    await press('{ArrowDown}');
    const marked = [...popover().querySelectorAll('[role=option]')].filter((item) => iconIn(item));
    expect(marked).toEqual([option('Rome')]);
    expect(iconIn(option('Rome')!)).toBe('check');
    const [mark, text] = ['wj-grid-icon', '.label'].map((part) =>
      option('Rome')!.querySelector(part)!.getBoundingClientRect(),
    );
    expect(mark.right).toBeLessThanOrEqual(text.left);
  });

  it('arrows move the active option, and leave the text and the focus', async () => {
    await open();
    await press('{ArrowDown}');
    expect(activeOption()).toBe(option('Rome North'));
    await press('{ArrowDown}');
    expect(activeOption()).toBe(option('Rome North'));
    await press('{PageUp}');
    expect(activeOption()).toBe(option('Ancona'));
    expect(field()!.value).toBe('Rome');
    expect(active()).toBe(field());
    await press('{Enter}');
    expect(values()).toEqual([1]);
  });

  it.each(['Home', 'End', 'ArrowLeft', 'ArrowRight'])('%s is of the text', async (key) => {
    await open();
    expect(keydown({ key }).defaultPrevented).toBe(false);
    expect(activeOption()).toBe(option('Rome'));
  });

  it('Escape gives up at the first press', async () => {
    await open();
    await write('mi');
    await press('{Escape}');
    expect(field()).toBeNull();
    expect(active()).toBe(cell(2, CITY));
    expect(host.events).toEqual([]);
  });

  it('Tab keeps the option and edits the next cell', async () => {
    await open();
    await write('mi');
    await press('{Tab}');
    expect(values()).toEqual([2]);
    expect(active().getAttribute('aria-label')).toBe('Code, Ada');
  });

  it('Shift+Tab edits the cell before', async () => {
    await open();
    await press('{Shift>}{Tab}{/Shift}');
    expect(active().getAttribute('aria-label')).toBe('Name');
  });

  it('Tab stays on a text that finds nothing', async () => {
    await open();
    await write('zzz');
    await press('{Tab}');
    expect(active()).toBe(field());
    expect(announcement()).toBe(REFUSAL);
  });

  it('Tab goes from one list to the next', async () => {
    await open((h) => h.next.set({ editor: { options: CODES, searchable: true } }));
    await write('mi');
    await press('{Tab}');
    expect(values()).toEqual([2]);
    expect(field()!.getAttribute('aria-label')).toBe('Code, Ada');
    expect(field()!.value).toBe('Zero');
    expect(labels()).toEqual(['Zero', 'One']);
    expect(gridElement().querySelectorAll('wj-grid-option-search')).toHaveLength(1);
  });

  it('a text that is confirmed as it is leaves the reason', async () => {
    await open();
    await write('zzz');
    await press('{Enter}');
    await write('zzz');
    expect(popover().textContent).toContain(REFUSAL);
  });

  it('a key that moves to no other option leaves the reason', async () => {
    await open();
    await write('zzz');
    await press('{Enter}');
    await press('{ArrowDown}');
    expect(popover().textContent).toContain(REFUSAL);
  });

  it('a held Enter does nothing', async () => {
    await open();
    await write('mi');
    keydown({ key: 'Enter', repeat: true });
    await settle();
    expect(field()).not.toBeNull();
    expect(host.events).toEqual([]);
  });
});

describe('a searchable list (#786): the end', () => {
  it.each(['', 'Rome'])('"%s" sends nothing', async (text) => {
    await open();
    await write('mi');
    await write(text);
    await press('{Enter}');
    expect(field()).toBeNull();
    expect(host.events).toEqual([]);
  });

  it('a text that finds nothing stays, with the reason in the popover', async () => {
    await open();
    await write('zzz');
    await press('{Enter}');
    expect(active()).toBe(field());
    expect(popover().textContent).toContain(REFUSAL);
    expect(field()!.getAttribute('aria-invalid')).toBe('true');
    expect(description(field()!)).toBe(`${REFUSAL} | No options`);
    expect(gridElement().querySelector('wj-grid-cell-message')).toBeNull();
    expect(announcement()).toBe(REFUSAL);
    await write('mi');
    expect(popover().textContent).not.toContain(REFUSAL);
    expect(field()!.getAttribute('aria-invalid')).toBeNull();
  });

  it('focus that leaves does not keep an option that is only the first found', async () => {
    await open();
    await write('m');
    outside().focus();
    await settle();
    expect(field()).toBeNull();
    expect(host.events).toEqual([]);
    expect(announcement()).toContain(REFUSAL);
  });

  it.each(['milan', '{ArrowUp}'])('focus that leaves keeps what is chosen by "%s"', async (how) => {
    await open();
    await (how.startsWith('{') ? press(how) : write(how));
    outside().focus();
    await settle();
    expect(values()).toEqual([2]);
    expect(announcement()).not.toContain(REFUSAL);
  });

  it('an app that moves the focus when it hears of the change gets it once', async () => {
    await open((h) => (h.whenChanged = () => outside().focus()));
    await write('m');
    await press('{Enter}');
    expect(values()).toEqual([2]);
    expect(announcement()).not.toContain(REFUSAL);
  });

  it('what `validate` refuses stays, and another option takes the reason away', async () => {
    const validate = (value: unknown) => (value === 4 ? 'Not there' : null);
    await open((h) => h.patch.set({ validate }));
    await press('{ArrowDown}');
    await press('{Enter}');
    expect(host.events).toEqual([]);
    expect(description(field()!)).toBe('Not there');
    await press('{ArrowUp}');
    await press('{ArrowUp}');
    expect(field()!.getAttribute('aria-invalid')).toBeNull();
    await press('{Enter}');
    expect(values()).toEqual([2]);
  });

  it.each([null, undefined])('the value of an option may be %s', async (none) => {
    await open((h) => h.options.set([{ value: none, label: 'None' }, ...CITIES]));
    await write('none');
    await press('{Enter}');
    expect(values()).toEqual([none]);
  });

  it('a value that no option has shows the text of the cell, and stays', async () => {
    await open((h) => h.rows.set([{ ...PEOPLE[0], city: 9 }]));
    expect(field()!.value).toBe('(9)');
    expect(activeOption()).toBeNull();
    await press('{Enter}');
    expect(host.events).toEqual([]);
  });

  it.each([
    ['Rome', ''],
    ['mi', 'Not changed'],
  ])('a row that goes ends it: "%s" says "%s"', async (text, said) => {
    await open();
    await write(text);
    host.rows.set(PEOPLE.slice(1));
    await settle();
    expect(field()).toBeNull();
    expect(announcement()).toContain(said);
    expect(host.events).toEqual([]);
  });

  it('is one change of the row', async () => {
    await open();
    await press('{ArrowUp}');
    await press('{Enter}');
    await on(3, NAME);
    expect(host.events).toHaveLength(1);
    expect(host.ends).toHaveLength(1);
  });

  it('is one step of undo', async () => {
    await open();
    await press('{ArrowUp}');
    await press('{Enter}');
    expect(host.rows()[0].city).toBe(2);
    await press('{Control>}z{/Control}');
    expect(host.rows()[0].city).toBe(3);
  });
});

describe('a searchable list (#786): the pointer', () => {
  it('a click keeps the option, and selects no row', async () => {
    await open((h) => h.selects.set(true));
    const selected = host.selection();
    await userEvent.click(option('Milan'));
    await settle();
    expect(values()).toEqual([2]);
    expect(active()).toBe(cell(2, CITY));
    expect(host.selection()).toEqual(selected);
  });

  it('a press on the list leaves the focus in the field, and starts no range', async () => {
    await open((h) => h.cellSelection.set(true));
    const down = mouseDown(option('Milan'), { shiftKey: true });
    await release();
    expect(down.defaultPrevented).toBe(true);
    expect(active()).toBe(field());
    expect(gridElement().querySelectorAll('[data-wj-grid-cell][aria-selected=true]')).toHaveLength(
      0,
    );
  });

  it('a right click on the list does not open the menu of the cell', async () => {
    await open();
    await userEvent.click(option('Milan'), { button: 'right' });
    await settle();
    expect(gridElement().querySelector('[role=menu]:popover-open')).toBeNull();
    expect(field()).not.toBeNull();
  });

  it('a double click keeps the option and opens no cell', async () => {
    await open();
    await userEvent.dblClick(option('Ancona'));
    await settle();
    expect(values()).toEqual([1]);
    expect(gridElement().querySelector('wj-grid-cell-editor, wj-grid-option-search')).toBeNull();
    // The next one opens again.
    await userEvent.dblClick(cell(4, NAME));
    expect(gridElement().querySelector('wj-grid-cell-editor')).not.toBeNull();
  });

  it('what `validate` refuses stays, with focus in the field', async () => {
    await open((h) => h.patch.set({ validate: () => 'No' }));
    await userEvent.click(option('Milan'));
    await settle();
    expect(active()).toBe(field());
    expect(description(field()!)).toBe('No');
    expect(activeOption()).toBe(option('Milan'));
  });
});

describe('a searchable list (#786): what it draws and says', () => {
  it('names the field and the list, and points at the active option', async () => {
    await open();
    expect(field()!.getAttribute('aria-label')).toBe('City, Ada');
    expect(listbox()!.getAttribute('aria-label')).toBe('City, Ada');
    expect(field()!.getAttribute('aria-controls')).toBe(listbox()!.id);
    expect(field()!.getAttribute('aria-expanded')).toBe('true');
    await press('{ArrowUp}');
    const states = options().map((element) => [element.ariaSelected, element.ariaChecked]);
    expect(states).toEqual([
      ['false', 'false'],
      ['true', 'false'],
      ['false', 'true'],
      ['false', 'false'],
    ]);
  });

  it('follows the value the cell has now', async () => {
    await open();
    host.rows.update((rows) => rows.map((row) => ({ ...row, city: 1 })));
    await settle();
    expect(option('Ancona').ariaChecked).toBe('true');
    expect(activeOption()).toBe(option('Ancona'));
    await press('{Enter}');
    expect(host.events).toEqual([]);
  });

  it('has no listbox without options', async () => {
    await open();
    await write('zzz');
    expect(listbox()).toBeNull();
    expect(field()!.getAttribute('aria-controls')).toBeNull();
    expect(field()!.getAttribute('aria-expanded')).toBe('false');
    expect(field()!.getAttribute('aria-activedescendant')).toBeNull();
    expect(description(field()!)).toBe('No options');
  });

  it('says how many it found once typing rests', async () => {
    await open();
    fakeDelays();
    await write('rome');
    expect(announcement()).not.toContain('found');
    await elapse(300);
    expect(announcement()).toBe('2 options found');
  });

  it('says nothing about them after the end', async () => {
    await open();
    fakeDelays();
    await write('rome');
    await press('{Escape}');
    await elapse(300);
    expect(announcement()).not.toContain('found');
  });

  it('draws only the options in view of a long list, and the active one', async () => {
    await open((h) => {
      h.options.set(numbered(10_000));
      h.rows.set([{ ...PEOPLE[0], city: 5000 }]);
    });
    expect(options().length).toBeLessThan(40);
    const chosen = activeOption()!;
    expect(chosen.textContent!.trim()).toBe('Option 5000');
    expect(chosen.ariaSetSize).toBe('10000');
    expect(chosen.ariaPosInSet).toBe('5001');
    const { top, bottom } = listbox()!.getBoundingClientRect();
    expect(chosen.getBoundingClientRect().top).toBeGreaterThanOrEqual(top - 1);
    expect(chosen.getBoundingClientRect().bottom).toBeLessThanOrEqual(bottom + 1);

    listbox()!.scrollTop = 0;
    await frames(2);
    await settle();
    expect(option('Option 0')).toBeDefined();
    expect(activeOption()!.textContent!.trim()).toBe('Option 5000');
    await write('option 77');
    expect(activeOption()!.textContent!.trim()).toBe('Option 77');
    expect(listbox()!.scrollTop).toBe(0);
  });

  it('shows the whole label of the active option when three lines cannot', async () => {
    const label = 'A very long label '.repeat(80).trim();
    await open((h) => h.options.set([...CITIES, { value: 5, label }]));
    expect(popover().querySelector('.cut')).toBeNull();
    await write('very');
    await settle();
    expect(popover().querySelector('.cut')!.textContent).toBe(label);
    expect(listbox()!.clientHeight).toBeGreaterThan(activeOption()!.offsetHeight / 2);
    await write('mil');
    await settle();
    expect(popover().querySelector('.cut')).toBeNull();
  });
});

describe('a searchable list (#786): two labels that are cut', () => {
  it('shows the second one from its start', async () => {
    const long = (value: number) => ({ value, label: `${value} very long label `.repeat(80) });
    await open((h) => h.options.set([long(3), long(4)]));
    await frames(2);
    const line = (): HTMLElement => popover().querySelector<HTMLElement>('.cut')!;
    line().scrollTop = 50;
    expect(line().scrollTop).toBe(50);
    await press('{ArrowDown}');
    await settle();
    expect(line().textContent).toContain('4 very');
    expect(line().scrollTop).toBe(0);
  });
});

describe('a searchable list (#786): its place', () => {
  const box = (element: HTMLElement): DOMRect => element.getBoundingClientRect();

  it('is under the cell, and as wide as the cell at least', async () => {
    await open();
    expect(box(popover()).top).toBeCloseTo(box(cell(2, CITY)).bottom, 0);
    expect(box(popover()).left).toBeCloseTo(box(cell(2, CITY)).left, 0);
    expect(box(popover()).width).toBeGreaterThanOrEqual(box(cell(2, CITY)).width - 1);
  });

  it('starts at the right edge of the cell from right to left', async () => {
    await open((h) => h.dir.set('rtl'));
    expect(box(popover()).right).toBeCloseTo(box(cell(2, CITY)).right, 0);
  });

  it('is above a cell at the bottom, and its lower edge stays still', async () => {
    await open((h) => {
      h.options.set(numbered(100));
      h.offset.set(window.innerHeight - 160);
    });
    const { top } = box(cell(2, CITY));
    expect(box(popover()).bottom).toBeCloseTo(top, 0);
    await write('option 42');
    expect(labels()).toEqual(['Option 42']);
    expect(box(popover()).bottom).toBeCloseTo(top, 0);
  });

  /** `open`, with so much of the window under the cell. */
  async function openWithRoom(room: number, list: readonly WjGridEditorOption[]): Promise<void> {
    await open((h) => h.options.set(list));
    host.offset.set(window.innerHeight - room - box(cell(2, CITY)).bottom);
    await settle();
    await frames(2);
  }

  it('is above when the line without options has no room below', async () => {
    await openWithRoom(20, []);
    expect(popover().textContent).toContain('No options');
    expect(box(popover()).bottom).toBeCloseTo(box(cell(2, CITY)).top, 0);
  });

  it('has room for the reason on the side it chose', async () => {
    await openWithRoom(80, CITIES.slice(2));
    await write('zzz');
    await press('{Enter}');
    await write('rome');
    host.patch.set({ validate: () => 'No' });
    await settle();
    await press('{ArrowDown}{Enter}');
    expect(popover().textContent).toContain('No');
    expect(listbox()!.scrollHeight).toBe(listbox()!.clientHeight);
  });

  it('is not wider than the window under a wider cell', async () => {
    await open((h) => h.patch.set({ width: 200 }));
    expect(box(popover()).width).toBeLessThanOrEqual(document.documentElement.clientWidth);
  });

  it('is shown again, with its scroll, after a render that moves the row', async () => {
    await open((h) => h.options.set(numbered(1000)));
    listbox()!.scrollTop = 2000;
    await frames(2);
    await settle();
    host.rows.set([PEOPLE[2], PEOPLE[1], PEOPLE[0]]);
    await settle();
    await frames(2);
    expect(popover().matches(':popover-open')).toBe(true);
    expect(active()).toBe(field());
    expect(listbox()!.scrollTop).toBe(2000);
    expect(box(popover()).top).toBeCloseTo(box(cell(4, CITY)).bottom, 0);
  });

  it('stays at the edge of the grid when its cell is scrolled out', async () => {
    const people = numbered(200).map(({ label }, id) => ({ id, name: label, city: 3, code: '' }));
    await open((h) => {
      h.rows.set(people);
      h.height.set(12);
    });
    gridElement().scrollTop = 1500;
    await frames(3);
    await settle();
    expect(field()).not.toBeNull();
    expect(popover().matches(':popover-open')).toBe(true);
    const list = box(popover());
    const grid = box(gridElement());
    expect(list.top).toBeGreaterThanOrEqual(grid.top - 1);
    expect(list.top).toBeLessThanOrEqual(grid.bottom + 1);
  });

  it('follows the part of the window that is seen', async () => {
    await open((h) => h.options.set(numbered(100)));
    const seen = vi.spyOn(window.visualViewport!, 'height', 'get');
    seen.mockReturnValue(box(cell(2, CITY)).bottom + 150);
    window.visualViewport!.dispatchEvent(new Event('resize'));
    await settle();
    expect(box(popover()).height).toBeLessThanOrEqual(151);
    seen.mockRestore();
  });

  it('is under the cell also in a window that is zoomed in and moved', async () => {
    await open();
    const seen = window.visualViewport!;
    const spies = [
      vi.spyOn(seen, 'offsetTop', 'get').mockReturnValue(10),
      vi.spyOn(seen, 'offsetLeft', 'get').mockReturnValue(10),
    ];
    seen.dispatchEvent(new Event('scroll'));
    await settle();
    expect(box(popover()).top).toBeCloseTo(box(cell(2, CITY)).bottom, 0);
    expect(box(popover()).left).toBeCloseTo(box(cell(2, CITY)).left, 0);
    spies.forEach((spy) => spy.mockRestore());
  });
});
