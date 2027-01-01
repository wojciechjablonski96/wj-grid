import { Component, computed, signal, type TemplateRef, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { server, userEvent } from 'vitest/browser';
import {
  WjGrid,
  type WjGridCellContext,
  type WjGridCellsChange,
  type WjGridColumn,
  type WjGridEditorContext,
} from '@wojciechjablonski/grid-angular';
import {
  active,
  announcement,
  cell,
  gridElement,
  keydown,
  nextFrame,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { compose, endComposition } from './testing/input-method';
import { mouseDown, release } from './testing/mouse';

/* Editing a cell (#279). Ada is row 2, Bob row 3, Cleo row 4. */

interface Shift {
  readonly id: number;
  readonly name: string;
  readonly hours: number | null;
  readonly day: Date | string | null;
  readonly night: boolean | null;
  readonly role: string;
  readonly notes: string;
  readonly code: string;
}

const NAME = 0;
const HOURS = 1;
const DAY = 2;
const NIGHT = 3;
const ROLE = 4;
const NOTES = 5;
const CODE = 6;
const ACTIONS = 7;

const SHIFTS: readonly Shift[] = ['Ada', 'Bob', 'Cleo'].map((name, id) => ({
  id,
  name,
  hours: 0.1234 + id,
  day: new Date(2026, 11, 10 + id, 8, 30),
  night: null,
  role: 'nurse',
  notes: 'one\ntwo',
  code: `#${id}`,
}));

@Component({
  imports: [WjGrid],
  template: `
    <button id="outside" type="button">Outside</button>
    <ng-template #actions let-row="row"><button type="button">Open</button></ng-template>
    <ng-template #own let-value let-label="label" let-change="change" let-commit="commit">
      <input
        class="own"
        [value]="value"
        [attr.aria-label]="label"
        (input)="onOwn($event, change)"
      />
      <button class="commit" type="button" (click)="commit()">Save</button>
    </ng-template>
    <wj-grid
      ariaLabel="Shifts"
      [cellMenu]="true"
      [cellSelection]="cellSelection()"
      [cardBelow]="cards() ? 200 : undefined"
      [dir]="dir()"
      [style.height.rem]="20"
      [style.width.rem]="70"
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId"
      (cellsChange)="onChange($event)"
    />
  `,
})
class EditingHost {
  private readonly actions = viewChild.required<TemplateRef<WjGridCellContext<Shift>>>('actions');
  private readonly own = viewChild.required<TemplateRef<WjGridEditorContext<Shift>>>('own');
  readonly cellSelection = signal(false);
  readonly cards = signal(false);
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly rows = signal(SHIFTS);
  readonly writes = signal(true);
  readonly isOwn = signal(false);
  readonly patch = signal<Partial<WjGridColumn<Shift>>>({});
  change: (value: unknown) => void = () => undefined;
  readonly events: WjGridCellsChange<Shift>[] = [];
  readonly columns = computed<readonly WjGridColumn<Shift>[]>(() => {
    const columns: WjGridColumn<Shift>[] = [
      { id: 'name', header: 'Name', field: 'name', rowHeader: true, editable: true },
      {
        id: 'hours',
        header: 'Hours',
        field: 'hours',
        type: 'number',
        editable: true,
        format: (hours) => (typeof hours === 'number' ? hours.toFixed(2) : ''),
      },
      { id: 'day', header: 'Day', field: 'day', type: 'date', editable: true },
      { id: 'night', header: 'Night', field: 'night', type: 'boolean', editable: true },
      {
        id: 'role',
        header: 'Role',
        field: 'role',
        editable: true,
        editor: this.isOwn()
          ? this.own()
          : {
              options: [
                { value: 'nurse', label: 'Nurse' },
                { value: 'doctor', label: 'Doctor' },
              ],
            },
      },
      { id: 'notes', header: 'Notes', field: 'notes', editable: true, editor: 'largeText' },
      { id: 'code', header: 'Code', field: 'code' },
      {
        id: 'actions',
        header: 'Actions',
        value: () => 'x',
        editable: true,
        cell: this.actions(),
      },
    ];
    return columns.map((column) => ({ width: 8, ...column, ...this.patchOf(column) }));
  });
  readonly rowId = (row: Shift): number => row.id;

  private patchOf({ id }: WjGridColumn<Shift>): Partial<WjGridColumn<Shift>> {
    return this.patch().id === id ? this.patch() : {};
  }

  onOwn(event: Event, change: (value: unknown) => void): void {
    this.change = change;
    change((event.target as HTMLInputElement).value);
  }

  onChange(event: WjGridCellsChange<Shift>): void {
    this.events.push(event);
    if (this.writes()) {
      const [{ row, columnId, value }] = event.changes;
      this.rows.update((rows) =>
        rows.map((other) => (other.id === row.id ? { ...other, [columnId]: value } : other)),
      );
    }
  }
}

let fixture: ComponentFixture<EditingHost>;
let host: EditingHost;

async function setUp(configure: (h: EditingHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(EditingHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

/** The cell has focus, as after a press. */
async function on(row: number, column: number): Promise<void> {
  mouseDown(cell(row, column));
  await release();
}

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function field(): Control | null {
  return gridElement().querySelector<Control>('wj-grid-cell-editor :is(input, select, textarea)');
}

function message(): string | undefined {
  return gridElement().querySelector('wj-grid-cell-editor .message')?.textContent?.trim();
}

function values(): unknown[] {
  return host.events.map(({ changes }) => changes[0].value);
}

/** Puts `value` in the field as a picker does. */
async function pick(value: string): Promise<void> {
  field()!.value = value;
  field()!.dispatchEvent(
    new Event(field()!.matches('select') ? 'change' : 'input', { bubbles: true }),
  );
  await settle();
}

function outside(): HTMLElement {
  return (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('#outside')!;
}

describe('editing a cell (#279): starting', () => {
  it.each(['{Enter}', '{F2}'])('%s opens the value, all of it marked', async (key) => {
    await setUp();
    await on(2, HOURS);
    await press(key);
    const input = field() as HTMLInputElement;
    expect(active()).toBe(input);
    expect(input.value).toBe('0.1234');
    expect(input.selectionEnd! - input.selectionStart!).toBe(6);
    expect(input.getAttribute('aria-label')).toBe('Hours, Ada');
  });

  it('typing takes the place of the value, its first character included', async () => {
    await setUp();
    await on(2, NAME);
    await press('Zoe');
    expect((field() as HTMLInputElement).value).toBe('Zoe');
    await press('{Enter}');
    expect(values()).toEqual(['Zoe']);
    expect(active()).toBe(cell(2, NAME));
  });

  it.each([DAY, NIGHT, ROLE])('typing starts nothing in column %i', async (column) => {
    await setUp();
    await on(2, column);
    await press('a');
    expect(field()).toBeNull();
  });

  it.each([
    { key: ' ' },
    { key: 'x', ctrlKey: true },
    { key: 'x', metaKey: true },
    { key: 'Shift' },
    { key: 'F2', shiftKey: true },
  ])('$key does not start it', async (init) => {
    await setUp();
    await on(2, NAME);
    keydown(init);
    await settle();
    expect(field()).toBeNull();
  });

  it('AltGr writes; it comes as Ctrl+Alt on Windows', async () => {
    await setUp();
    await on(2, NAME);
    keydown({ key: '€', ctrlKey: true, altKey: true, modifierAltGraph: true });
    expect(field()).not.toBeNull();
  });

  it('a held Enter or F2 does nothing', async () => {
    await setUp();
    await on(2, NAME);
    keydown({ key: 'F2', repeat: true });
    const enter = keydown({ key: 'Enter', repeat: true });
    expect(field()).toBeNull();
    expect(enter.defaultPrevented).toBe(true);
  });

  it('a double click edits, not on a widget', async () => {
    await setUp();
    await userEvent.dblClick(cell(3, NAME));
    await settle();
    expect(active()).toBe(field());
    await press('{Escape}');
    await userEvent.dblClick(cell(3, ACTIONS).querySelector('button')!);
    await settle();
    expect(field()).toBeNull();
  });

  it('Enter goes to the widgets of a cell, F2 edits it', async () => {
    await setUp();
    await on(2, ACTIONS);
    await press('{Enter}');
    expect(active().tagName).toBe('BUTTON');
    await press('{Escape}{F2}');
    expect(active()).toBe(field());
  });

  it('Edit is in the menu of a cell that can be edited', async () => {
    await setUp();
    await on(2, HOURS);
    await press('{Shift>}{F10}{/Shift}');
    expect(active().textContent).toContain('Edit');
    await press('{Enter}');
    expect(active()).toBe(field());
  });

  it('a cell that is not editable, or that no control can carry, stays as it is', async () => {
    await setUp((h) => {
      h.patch.set({ id: 'name', field: 'day' });
    });
    for (const column of [CODE, NAME]) {
      await on(2, column);
      await press('{F2}');
      expect(field()).toBeNull();
      expect(cell(2, column).getAttribute('aria-readonly')).toBeNull();
    }
    expect(cell(2, HOURS).getAttribute('aria-readonly')).toBe('false');
  });

  it('ends the marked range, and the handle that fills is not over the field', async () => {
    await setUp((h) => h.cellSelection.set(true));
    await on(2, HOURS);
    expect(gridElement().querySelector('.fill-handle')).not.toBeNull();
    await press('{Shift>}{ArrowDown}{/Shift}');
    const marked = '[role="gridcell"][aria-selected="true"]';
    expect(gridElement().querySelectorAll(marked)).toHaveLength(2);
    await press('{F2}');
    expect(gridElement().querySelectorAll(marked)).toHaveLength(0);
    expect(gridElement().querySelector('.fill-handle')).toBeNull();
  });

  it('starts in a grid from right to left, over its cell', async () => {
    await setUp((h) => h.dir.set('rtl'));
    await on(2, NAME);
    await press('Z');
    const box = gridElement().querySelector('wj-grid-cell-editor')!.getBoundingClientRect();
    const at = cell(2, NAME).getBoundingClientRect();
    expect([box.left, box.right]).toEqual([at.left, at.right]);
  });

  it('the row keeps its height', async () => {
    await setUp();
    const { height } = cell(2, NAME).getBoundingClientRect();
    await on(2, NAME);
    await press('{F2}');
    expect(cell(2, NAME).getBoundingClientRect().height).toBe(height);
  });
});

describe('editing a cell (#279): ending', () => {
  it('Enter sends the change with the row of now', async () => {
    await setUp();
    await on(2, HOURS);
    await press('{F2}7.5');
    host.rows.update((rows) => rows.map((row) => ({ ...row })));
    await settle();
    await press('{Enter}');
    expect(host.events).toEqual([
      {
        source: 'edit',
        changes: [
          { row: expect.any(Object), columnId: 'hours', value: 7.5, previous: expect.any(Number) },
        ],
      },
    ]);
    expect(cell(2, HOURS).textContent).toContain('7.50');
    expect(active()).toBe(cell(2, HOURS));
  });

  it('Escape gives up', async () => {
    await setUp();
    await on(2, NAME);
    await press('{F2}Zoe{Escape}');
    expect(host.events).toEqual([]);
    expect(active()).toBe(cell(2, NAME));
  });

  it('a field not changed sends nothing, whatever the cell has by now', async () => {
    await setUp();
    await on(2, HOURS);
    await press('{F2}');
    host.rows.update((rows) => rows.map((row) => ({ ...row, hours: 9 })));
    await settle();
    await press('{Enter}');
    expect(host.events).toEqual([]);
  });

  it('a composition that is cancelled writes nothing', async () => {
    await setUp();
    await on(2, NAME);
    keydown({ key: 'Dead' });
    expect(active()).toBe(field());
    await press('{Enter}');
    expect(host.events).toEqual([]);
  });

  it.each(['Process', 'Dead', 'a'])(
    'the key %s of an input method starts to write',
    async (key) => {
      await setUp();
      await on(2, NAME);
      keydown({ key, keyCode: 229 });
      expect(field()).not.toBeNull();
      expect(active()).toBe(field());
    },
  );

  it('a typed text that is deleted again clears the cell', async () => {
    await setUp();
    await on(2, HOURS);
    await press('5{Backspace}{Enter}');
    expect(values()).toEqual([null]);
  });

  it('keys of a composition are its own', async () => {
    await setUp();
    await on(2, NAME);
    await press('{F2}');
    keydown({ key: 'Enter', isComposing: true });
    keydown({ key: 'Escape', isComposing: true });
    // Safari: the Enter that ends a composition comes after it.
    keydown({ key: 'Enter', keyCode: 229 });
    keydown({ key: 'Escape', keyCode: 229 });
    await settle();
    expect(field()).not.toBeNull();
  });

  it('Tab goes on to the next cell that has an editor, and back', async () => {
    await setUp();
    await on(2, NOTES);
    await press('{F2}new{Tab}');
    expect(values()).toEqual(['new']);
    expect(cell(2, ACTIONS).contains(field())).toBe(true);
    await press('{Tab}');
    expect(active()).toBe(cell(2, ACTIONS));
    await press('{F2}{Shift>}{Tab}{/Shift}');
    expect(cell(2, NOTES).contains(active())).toBe(true);
  });

  it('focus that leaves keeps the value and stays where it went', async () => {
    await setUp();
    await on(2, NAME);
    await press('{F2}Zoe');
    outside().focus();
    await settle();
    expect(values()).toEqual(['Zoe']);
    expect(field()).toBeNull();
    expect(active()).toBe(outside());
  });

  it('a press on another cell keeps the value', async () => {
    await setUp();
    await on(2, NAME);
    await press('{F2}Zoe');
    await on(3, HOURS);
    expect(values()).toEqual(['Zoe']);
    expect(active()).toBe(cell(3, HOURS));
  });

  it('focus on the grid or on the cell itself goes back to the field', async () => {
    await setUp();
    await on(2, NAME);
    await press('{F2}Zoe');
    gridElement().tabIndex = -1;
    gridElement().focus();
    await settle();
    expect(active()).toBe(field());
    cell(2, NAME).focus();
    await settle();
    expect(active()).toBe(field());
    expect((field() as HTMLInputElement).value).toBe('Zoe');
  });

  it('the row moves: the field stays with what it has', async () => {
    await setUp();
    await on(2, NAME);
    await press('{F2}Zoe');
    host.rows.update((rows) => [...rows].reverse());
    await settle();
    expect(cell(4, NAME).contains(field())).toBe(true);
    expect((field() as HTMLInputElement).value).toBe('Zoe');
    expect(active()).toBe(field());
    await press('{Enter}');
    expect(host.events[0].changes[0].row.id).toBe(0);
  });

  it('the row goes: gives up, and says it only when something is lost', async () => {
    await setUp();
    await on(2, NAME);
    await press('{F2}');
    host.rows.update((rows) => rows.slice(1));
    await settle();
    expect(field()).toBeNull();
    expect(announcement()).not.toContain('Not changed');
    await on(2, NAME);
    await press('{F2}Zoe');
    host.rows.update((rows) => rows.slice(1));
    await settle();
    expect(field()).toBeNull();
    expect(announcement()).toBe('Not changed');
    expect(host.events).toEqual([]);
  });

  it('the cell may not be edited any longer: focus stays on it', async () => {
    await setUp();
    await on(2, NAME);
    await press('{F2}Zoe');
    host.patch.set({ id: 'name', editable: false });
    await settle();
    expect(field()).toBeNull();
    expect(active()).toBe(cell(2, NAME));
    expect(announcement()).toBe('Not changed');
  });

  it('the column goes', async () => {
    await setUp();
    await on(2, HOURS);
    await press('{F2}5');
    host.patch.set({ id: 'hours', hideable: true, visible: false });
    await settle();
    expect(field()).toBeNull();
    expect(gridElement().contains(active())).toBe(true);
    expect(host.events).toEqual([]);
  });

  it('the table that turns to cards ends it', async () => {
    await setUp();
    await on(2, NAME);
    await press('{F2}Zoe');
    host.cards.set(true);
    await settle();
    await nextFrame();
    expect(field()).toBeNull();
    expect(host.events).toEqual([]);
  });

  it('"Changed" is said when the cell does not show the value', async () => {
    await setUp((h) => h.writes.set(false));
    await on(2, NAME);
    await press('{F2}Zoe{Enter}');
    await vi.waitFor(() => expect(announcement()).toBe('Changed'));
  });
});

// Only Chromium lets a test compose a text as an input method does.
describe.skipIf(server.browser !== 'chromium')('editing a cell (#986): an input method', () => {
  it.each([
    ['a text', NAME],
    ['a number', HOURS],
    ['a large text', NOTES],
  ])('a composition that is cancelled after some letters leaves %s', async (_, column) => {
    await setUp();
    await on(2, column);
    keydown({ key: 'Process', keyCode: 229 });
    await compose('n');
    expect(field()!.value).toBe('n');
    await compose('');
    outside().focus();
    await settle();
    expect(host.events).toEqual([]);
  });

  it('a composed text is written', async () => {
    await setUp();
    await on(2, NAME);
    keydown({ key: 'Process', keyCode: 229 });
    await compose('n');
    await endComposition('に');
    await press('{Enter}');
    expect(values()).toEqual(['に']);
  });

  it('a composed text that is deleted again clears the cell', async () => {
    await setUp();
    await on(2, NAME);
    keydown({ key: 'Process', keyCode: 229 });
    await compose('n');
    await endComposition('に');
    await press('{Backspace}{Enter}');
    expect(values()).toEqual(['']);
  });

  it('a composition that is cancelled after a text was deleted clears the cell', async () => {
    await setUp();
    await on(2, NAME);
    await press('a{Backspace}');
    await compose('n');
    await compose('');
    await press('{Enter}');
    expect(values()).toEqual(['']);
  });
});

describe('editing a cell (#279): what cannot be read', () => {
  it('keeps the field open, says why, and lets the user go on', async () => {
    await setUp();
    await on(2, HOURS);
    await press('{F2}lots{Enter}');
    expect(active()).toBe(field());
    expect(message()).toBe('Not a number');
    expect(announcement()).toBe('Not a number');
    expect(field()!.getAttribute('aria-invalid')).toBe('true');
    const described = field()!.getAttribute('aria-describedby')!;
    expect(document.getElementById(described)?.textContent?.trim()).toBe('Not a number');
    await press('{Backspace}');
    expect(message()).toBeUndefined();
    expect(host.events).toEqual([]);
  });

  it('is dropped when focus leaves', async () => {
    await setUp();
    await on(2, HOURS);
    await press('{F2}lots');
    outside().focus();
    await settle();
    expect(field()).toBeNull();
    expect(announcement()).toBe('Not changed: Not a number');
    expect(host.events).toEqual([]);
  });

  it('`parse` that refuses says so', async () => {
    await setUp((h) => h.patch.set({ id: 'name', parse: () => undefined }));
    await on(2, NAME);
    await press('{F2}Zoe{Enter}');
    expect(message()).toBe('Cannot be read');
  });
});

describe('editing a cell (#279): the other controls', () => {
  it('a date keeps its time of day', async () => {
    await setUp();
    await on(2, DAY);
    await press('{F2}');
    expect(field()!.value).toBe('2026-12-10');
    await pick('2026-12-24');
    await press('{Enter}');
    expect(values()).toEqual([new Date(2026, 11, 24, 8, 30)]);
  });

  it('a date that hears of its focus twice stays open, with what was typed (#789, D6)', async () => {
    await setUp();
    await on(2, DAY);
    await press('{F2}');
    await pick('2026-12-24');
    field()!.dispatchEvent(new FocusEvent('focus'));
    await settle();
    expect(field()!.value).toBe('2026-12-24');
    expect(host.events).toEqual([]);
    await press('{Enter}');
    expect(values()).toHaveLength(1);
  });

  it('a day that does not exist stays until another is given (#742)', async () => {
    await setUp((h) => {
      h.rows.update((rows) => rows.map((row) => ({ ...row, day: '2026-02-31' })));
    });
    await on(2, DAY);
    await press('{Enter}');
    expect(field()!.value).toBe('');
    await press('{Enter}');
    expect(host.events).toEqual([]);

    await press('{Enter}');
    await pick('2026-02-28');
    await press('{Enter}');
    expect(values()).toEqual(['2026-02-28']);
  });

  it('half a date in an empty cell cannot be read', async () => {
    await setUp((h) => h.rows.set(SHIFTS.map((row) => ({ ...row, day: null }))));
    await on(2, DAY);
    await press('{F2}12');
    expect(field()!.validity.badInput).toBe(true);
    await press('{Enter}');
    expect(message()).toBe('Not a date');
  });

  it('a checkbox starts as neither, and Space says yes', async () => {
    await setUp();
    await on(2, NIGHT);
    await press('{F2}');
    expect((field() as HTMLInputElement).indeterminate).toBe(true);
    await press('{Enter}');
    expect(host.events).toEqual([]);
    await press('{F2}');
    await userEvent.keyboard(' ');
    await press('{Enter}');
    expect(values()).toEqual([true]);
  });

  it('a list gives the value of the option', async () => {
    await setUp();
    await on(2, ROLE);
    await press('{F2}');
    expect((field() as HTMLSelectElement).selectedOptions[0].label).toBe('Nurse');
    await pick('1');
    await press('{Tab}');
    expect(values()).toEqual(['doctor']);
  });

  it('an option may stand for no value', async () => {
    const options = [{ value: undefined, label: 'None' }];
    await setUp((h) => h.patch.set({ id: 'role', editor: { options } }));
    await on(2, ROLE);
    await press('{F2}');
    await pick('0');
    await press('{Enter}');
    expect(values()).toEqual([undefined]);
  });

  it('a value that no option has stays unless another is chosen', async () => {
    await setUp((h) => h.rows.set(SHIFTS.map((row) => ({ ...row, role: 'porter' }))));
    await on(2, ROLE);
    await press('{F2}');
    expect((field() as HTMLSelectElement).selectedOptions[0].label).toBe('porter');
    await press('{Enter}');
    expect(host.events).toEqual([]);
  });

  it('a large text takes Enter; Ctrl+Enter keeps it', async () => {
    await setUp();
    await on(2, NOTES);
    await press('{F2}{End}{Enter}three');
    const { value } = field()!;
    expect(value).toContain('\nthree');
    await press('{Control>}{Enter}{/Control}');
    expect(values()).toEqual([value]);
    expect(active()).toBe(cell(2, NOTES));
  });

  it('a large text is shown over the grid, on its cell', async () => {
    await setUp((h) => h.dir.set('rtl'));
    await on(2, NOTES);
    await press('{F2}');
    const panel = field()!.closest<HTMLElement>('.panel')!;
    expect(panel.matches(':popover-open')).toBe(true);
    const box = panel.getBoundingClientRect();
    const at = cell(2, NOTES).getBoundingClientRect();
    expect(box.top).toBeCloseTo(at.top, 0);
    expect(box.right).toBeCloseTo(at.right, 0);
  });
});

describe("editing a cell (#279): the app's own control", () => {
  async function open(): Promise<HTMLInputElement> {
    await setUp((h) => h.isOwn.set(true));
    await on(2, ROLE);
    await press('{F2}');
    return gridElement().querySelector<HTMLInputElement>('.own')!;
  }

  it('has focus and the context, and Enter keeps what it says', async () => {
    const own = await open();
    expect(active()).toBe(own);
    expect(own.value).toBe('nurse');
    expect(own.getAttribute('aria-label')).toBe('Role, Ada');
    await userEvent.fill(own, 'porter');
    expect(host.events).toEqual([]);
    await press('{Enter}');
    expect(values()).toEqual(['porter']);
    expect(active()).toBe(cell(2, ROLE));
  });

  it('`commit` ends it', async () => {
    const own = await open();
    await userEvent.fill(own, 'porter');
    gridElement().querySelector<HTMLElement>('.commit')!.click();
    await settle();
    expect(values()).toEqual(['porter']);
    expect(active()).toBe(cell(2, ROLE));
  });

  it('stays open while focus is outside, where each value is sent, the first one again too', async () => {
    const own = await open();
    await userEvent.fill(own, 'porter');
    outside().focus();
    await settle();
    expect(own.isConnected).toBe(true);
    expect(values()).toEqual(['porter']);
    host.change('nurse');
    host.change('nurse');
    expect(values()).toEqual(['porter', 'nurse']);
    await on(3, HOURS);
    expect(own.isConnected).toBe(false);
    expect(values()).toEqual(['porter', 'nurse']);
  });

  it('a late value does not reach the cell edited by then', async () => {
    const own = await open();
    await userEvent.fill(own, 'porter');
    const { change } = host;
    await press('{Escape}{ArrowDown}{F2}');
    expect(cell(3, ROLE).contains(active())).toBe(true);
    change('driver');
    await press('{Enter}');
    expect(host.events).toEqual([]);
  });

  it('a sort while focus is outside leaves it open, and focus where it is', async () => {
    const own = await open();
    await userEvent.fill(own, 'porter');
    outside().focus();
    await settle();
    host.rows.update((rows) => [...rows].reverse());
    await settle();
    expect(active()).toBe(outside());
    host.change('driver');
    expect(host.events.at(-1)!.changes[0]).toMatchObject({ value: 'driver', row: { id: 0 } });
  });

  it('a value said after the end does nothing', async () => {
    const own = await open();
    await userEvent.fill(own, 'porter');
    await press('{Escape}');
    host.change('driver');
    await settle();
    expect(host.events).toEqual([]);
  });
});
