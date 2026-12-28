import { Component, computed, signal, type TemplateRef, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';
import {
  WjGrid,
  type WjGridCellsChange,
  type WjGridColumn,
  type WjGridEditorContext,
  type WjGridFilters,
  WjGridPaginator,
  type WjGridSortKey,
} from '@wojciechjablonski/grid-angular';
import {
  active,
  announcement,
  cell,
  gridElement,
  nextFrame,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { mouseDown, release } from './testing/mouse';

/* What the app says is wrong with a value, before and after it is written (#280). Ada is row 2. */

interface Shift {
  readonly id: number;
  readonly name: string;
  readonly hours: number;
  readonly role: string;
}

const HOURS = 1;
const ROLE = 2;
const TOO_MANY = 'At most 24 hours';
const NAMES = ['Ada', 'Bob', 'Cleo', 'Dan'];

@Component({
  imports: [WjGrid, WjGridPaginator],
  template: `
    <button id="outside" type="button">Outside</button>
    <ng-template #own let-value let-change="change" let-error="error" let-errorId="errorId">
      <input
        class="own"
        [value]="value"
        [attr.aria-invalid]="error() ? 'true' : null"
        [attr.aria-describedby]="error() ? errorId : null"
        (input)="onOwn($event, change)"
      />
    </ng-template>
    <ng-template #shown let-value
      ><b>{{ value }}</b></ng-template
    >
    <wj-grid
      #grid
      ariaLabel="Shifts"
      cellSelection
      [cardBelow]="cards() ? 200 : undefined"
      [dir]="dir()"
      [style.height.rem]="20"
      [style.width.rem]="50"
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId"
      [sort]="sort()"
      [pinnedBottomRows]="pinned()"
      [filters]="filters()"
      (cellsChange)="onChange($event)"
    />
    @if (isPaged()) {
      <wj-grid-paginator [for]="grid" [pageSize]="1" />
    }
  `,
})
class ErrorsHost {
  private readonly own = viewChild.required<TemplateRef<WjGridEditorContext<Shift>>>('own');
  private readonly shown = viewChild.required<TemplateRef<never>>('shown');
  readonly cards = signal(false);
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly pinned = signal<readonly Shift[]>([]);
  readonly isTemplate = signal(false);
  readonly isHoursHidden = signal(false);
  readonly isPaged = signal(false);
  readonly filters = signal<WjGridFilters>({});
  readonly rows = signal<readonly Shift[]>(
    NAMES.map((name, id) => ({ id, name, hours: 8, role: 'nurse' })),
  );
  /** What a server answered, by row id. */
  readonly answers = signal<Readonly<Record<number, string>>>({});
  readonly isStrict = signal(true);
  onSent: () => void = () => undefined;
  change: (value: unknown) => void = () => undefined;
  readonly events: WjGridCellsChange<Shift>[] = [];
  readonly rowId = (row: Shift): number => row.id;
  readonly columns = computed<readonly WjGridColumn<Shift>[]>(() => [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, width: 8 },
    {
      id: 'hours',
      header: 'Hours',
      field: 'hours',
      type: 'number',
      width: 8,
      sortable: true,
      hideable: true,
      visible: !this.isHoursHidden(),
      resizable: true,
      editable: true,
      cell: this.isTemplate() ? this.shown() : undefined,
      validate: (hours) => (this.isStrict() && Number(hours) > 24 ? TOO_MANY : null),
      cellError: (row) => this.answers()[row.id] ?? (row.hours > 24 ? TOO_MANY : null),
    },
    {
      id: 'role',
      header: 'Role',
      field: 'role',
      width: 8,
      editable: true,
      editor: this.own(),
      validate: (role) => (role === 'boss' ? 'Not a role' : null),
    },
    {
      id: 'isDay',
      header: 'Day',
      value: () => true,
      type: 'boolean',
      width: 6,
      editable: true,
      validate: () => 'Always a day',
    },
    {
      id: 'place',
      header: 'Place',
      value: () => 'here',
      width: 8,
      editable: true,
      editor: {
        options: [
          { value: 'here', label: 'Here' },
          { value: 'there', label: 'There' },
        ],
      },
      validate: () => 'Nowhere else',
    },
  ]);

  onOwn(event: Event, change: (value: unknown) => void): void {
    this.change = change;
    change((event.target as HTMLInputElement).value);
  }

  onChange(event: WjGridCellsChange<Shift>): void {
    this.events.push(event);
    this.rows.update((rows) =>
      rows.map((row) => {
        const own = event.changes.filter((change) => change.row.id === row.id);
        return { ...row, ...Object.fromEntries(own.map((c) => [c.columnId, c.value])) };
      }),
    );
    this.onSent();
  }
}

let fixture: ComponentFixture<ErrorsHost>;
let host: ErrorsHost;

async function setUp(configure: (h: ErrorsHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(ErrorsHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

async function on(row: number, column: number): Promise<void> {
  mouseDown(cell(row, column));
  await release();
}

function field(): HTMLInputElement | null {
  return gridElement().querySelector<HTMLInputElement>('wj-grid-cell-editor input');
}

function line(): HTMLElement | null {
  return gridElement().querySelector<HTMLElement>('wj-grid-cell-message .message');
}

function tooltip(): string | null {
  return gridElement().querySelector('.tooltip:popover-open')?.textContent ?? null;
}

function icon(row: number): HTMLElement | null {
  return cell(row, HOURS).querySelector<HTMLElement>('.cell-error');
}

function outside(): HTMLElement {
  return (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('#outside')!;
}

async function said(text: string): Promise<void> {
  await vi.waitFor(() => expect(announcement()).toBe(text));
}

async function paste(text: string): Promise<void> {
  const clipboardData = new DataTransfer();
  clipboardData.setData('text/plain', text);
  const init = { clipboardData, bubbles: true, cancelable: true };
  active().dispatchEvent(new ClipboardEvent('paste', init));
  await settle();
}

async function answer(answers: Readonly<Record<number, string>>): Promise<void> {
  host.answers.set(answers);
  await settle();
}

describe('`validate` (#280, D1 and D2)', () => {
  it('keeps the field open with the message, until the user types', async () => {
    await setUp();
    await on(2, HOURS);
    await press('30{Enter}');
    expect(active()).toBe(field());
    expect(line()?.textContent?.trim()).toBe(TOO_MANY);
    expect(line()?.id).toBe(field()!.getAttribute('aria-describedby'));
    expect(announcement()).toBe(TOO_MANY);
    expect(host.events).toEqual([]);
    await press('{Backspace}');
    expect(line()).toBeNull();
    await press('{Tab}');
    expect(host.events[0].changes[0].value).toBe(3);
  });

  it('keeps the field open on Tab too', async () => {
    await setUp();
    await on(2, HOURS);
    await press('30{Tab}');
    expect(active()).toBe(field());
    expect(line()?.textContent?.trim()).toBe(TOO_MANY);
  });

  it('shows the error the value has when the field opens, until the user types', async () => {
    await setUp((h) => h.answers.set({ 0: 'Closed day' }));
    await on(2, HOURS);
    await press('{F2}');
    expect(line()?.textContent?.trim()).toBe('Closed day');
    expect(field()?.getAttribute('aria-invalid')).toBe('true');
    await press('1');
    expect(line()).toBeNull();
    expect(field()?.getAttribute('aria-invalid')).toBeNull();
  });

  it.each([
    [3, 'input[type="checkbox"]', ' ', 'Always a day'],
    [4, 'select', '{ArrowDown}', 'Nowhere else'],
  ])('tells the control of column %i', async (column, selector, keys, message) => {
    await setUp();
    await on(2, column);
    await press('{F2}');
    const control = cell(2, column).querySelector<HTMLElement>(selector)!;
    await press(`${keys}{Enter}`);
    expect(line()?.textContent?.trim()).toBe(message);
    expect(control.getAttribute('aria-invalid')).toBe('true');
    expect(control.getAttribute('aria-describedby')).toBe(line()?.id);
  });

  it('drops the value when focus leaves, and says why', async () => {
    await setUp();
    await on(2, HOURS);
    await press('30');
    outside().focus();
    await settle();
    expect(field()).toBeNull();
    expect(announcement()).toBe(`Not changed: ${TOO_MANY}`);
    expect(host.events).toEqual([]);
  });

  it('is not asked about a value that was wrong already', async () => {
    await setUp((h) => h.rows.update((rows) => rows.map((row) => ({ ...row, hours: 30 }))));
    await on(2, HOURS);
    await press('{F2}');
    expect(line()?.textContent?.trim()).toBe(TOO_MANY);
    await press('{Enter}');
    expect(field()).toBeNull();
    expect(active()).toBe(cell(2, HOURS));
  });

  it('leaves cells out of a fill and of a paste', async () => {
    await setUp((h) => {
      h.rows.update(([first, ...rest]) => [{ ...first, hours: 30 }, ...rest]);
    });
    await on(2, HOURS);
    await press('{Shift>}{ArrowDown}{ArrowDown}{/Shift}{Control>}d{/Control}');
    expect(announcement()).toBe('Nothing filled, 2 not valid');
    await on(3, HOURS);
    await paste('5\n30');
    expect(host.events).toHaveLength(1);
    expect(host.events[0].changes.map(({ value }) => value)).toEqual([5]);
    expect(announcement()).toBe('1 cell pasted, 1 not');
  });

  describe("with the app's own control", () => {
    async function open(): Promise<HTMLInputElement> {
      await setUp();
      await on(2, ROLE);
      await press('{F2}');
      return gridElement().querySelector<HTMLInputElement>('.own')!;
    }

    it('shows the line under the cell, and tells the control', async () => {
      const own = await open();
      await userEvent.fill(own, 'boss');
      await press('{Enter}');
      expect(active()).toBe(own);
      expect(line()?.textContent?.trim()).toBe('Not a role');
      expect(line()?.id).toBe(own.getAttribute('aria-describedby'));
      const at = cell(2, ROLE).getBoundingClientRect();
      expect(line()!.getBoundingClientRect().top).toBeCloseTo(at.bottom, -1);
      await userEvent.fill(own, 'porter');
      await settle();
      expect(line()).toBeNull();
    });

    it('stays open with focus outside, and is dropped by a press on another cell', async () => {
      const own = await open();
      outside().focus();
      await settle();
      await userEvent.fill(own, 'x');
      outside().focus();
      await settle();
      host.change('boss');
      await settle();
      expect(own.isConnected).toBe(true);
      expect(announcement()).toBe('Not a role');
      expect(host.events).toHaveLength(1);
      await on(3, HOURS);
      expect(own.isConnected).toBe(false);
      expect(announcement()).toBe('Not changed: Not a role');
      expect(host.events).toHaveLength(1);
    });
  });
});

describe('`cellError` (#280, D3 to D8)', () => {
  it('marks the cell with an icon named by the message, and takes it away', async () => {
    await setUp((h) => h.answers.set({ 0: 'Closed day' }));
    expect(cell(2, HOURS).getAttribute('aria-invalid')).toBe('true');
    expect(icon(2)?.getAttribute('role')).toBe('img');
    expect(icon(2)?.getAttribute('aria-label')).toBe('Closed day');
    expect(cell(2, HOURS).textContent?.trim()).toBe('8');
    expect(cell(3, HOURS).getAttribute('aria-invalid')).toBeNull();
    await answer({});
    expect(icon(2)).toBeNull();
  });

  it.each(['ltr', 'rtl'] as const)('the icon is away from the text, %s', async (dir) => {
    await setUp((h) => {
      h.dir.set(dir);
      h.answers.set({ 0: 'Closed day' });
    });
    const at = cell(2, HOURS).getBoundingClientRect();
    const box = icon(2)!.getBoundingClientRect();
    // Numbers are aligned to the end, so the icon is at the start.
    const gap = dir === 'ltr' ? box.left - at.left : at.right - box.right;
    expect(gap).toBeCloseTo(8, 0);
    expect(at.height).toBe(cell(3, HOURS).getBoundingClientRect().height);
  });

  it('has the message in the tooltip, which follows it on the focused cell', async () => {
    await setUp((h) => h.isTemplate.set(true));
    await on(2, HOURS);
    expect(tooltip()).toBeNull();
    await answer({ 0: 'Closed day' });
    expect(tooltip()).toBe('Closed day');
    await answer({ 0: 'Holiday' });
    expect(tooltip()).toBe('Holiday');
    await answer({});
    expect(tooltip()).toBeNull();
  });

  it('has the text that is cut off on a line of its own in the tooltip', async () => {
    await setUp((h) => {
      h.rows.update((rows) => rows.map((row) => ({ ...row, hours: 123_456_789_012_345 })));
      h.answers.set({ 0: 'Closed day' });
    });
    await on(2, HOURS);
    const lines = [...gridElement().querySelectorAll('.tooltip .tooltip-line')];
    expect(lines.map((element) => element.textContent)).toEqual([
      '123,456,789,012,345',
      'Closed day',
    ]);
    const [text, message] = lines.map((element) => element.getBoundingClientRect());
    expect(message.top).toBeGreaterThanOrEqual(text.bottom);
  });

  it('has no tooltip while the cell is edited', async () => {
    await setUp();
    await on(2, HOURS);
    await press('{F2}');
    await answer({ 0: 'Closed day' });
    expect(tooltip()).toBeNull();
    await press('{Escape}');
    expect(tooltip()).toBe('Closed day');
  });

  it('leaves the tooltip that the pointer reads on another cell', async () => {
    await setUp((h) => h.answers.set({ 1: 'Holiday' }));
    await on(2, HOURS);
    // From outside: over a cell where the last test left the mouse, nothing would be told.
    await userEvent.hover(document.getElementById('outside')!);
    await userEvent.hover(cell(3, HOURS));
    // It shows after half a second, and later on a busy machine.
    await vi.waitFor(() => expect(tooltip()).toBe('Holiday'), { timeout: 5000 });
    await answer({ 0: 'Closed day', 1: 'Holiday' });
    expect(tooltip()).toBe('Holiday');
  });

  it('follows on a pinned cell too', async () => {
    await setUp((h) => h.pinned.set([{ id: 9, name: 'All', hours: 9, role: '' }]));
    await on(6, HOURS);
    await answer({ 9: 'Too few' });
    expect(tooltip()).toBe('Too few');
  });

  it('is not in the width that fits the column', async () => {
    await setUp();
    const wide = 'A very long message that would make the column far too wide';
    const fit = async (): Promise<number> => {
      cell(1, HOURS)
        .querySelector('.resize-handle')!
        .dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      await settle();
      return cell(2, HOURS).getBoundingClientRect().width;
    };
    const before = await fit();
    await answer({ 0: wide });
    expect(Math.abs((await fit()) - before)).toBeLessThan(24);
  });

  it('is a text in the default card, and marks a pinned row', async () => {
    await setUp((h) => h.pinned.set([{ id: 9, name: 'All', hours: 99, role: '' }]));
    const invalid = gridElement().querySelectorAll('.pinned-row [aria-invalid="true"]');
    expect(invalid).toHaveLength(1);
    host.cards.set(true);
    await answer({ 0: 'Closed day' });
    await nextFrame();
    expect(gridElement().querySelector('.card-error')?.textContent?.trim()).toBe('Closed day');
  });
});

describe('an error that comes later (#280, D6)', () => {
  it('is said with the name of the cell, after another edit too', async () => {
    await setUp();
    await on(2, HOURS);
    await press('9{Enter}{ArrowDown}7{Enter}');
    await answer({ 0: 'Closed day' });
    await said('Hours, Ada: Closed day');
  });

  it('is said when the app sets it at once', async () => {
    await setUp((h) => (h.onSent = () => h.answers.set({ 0: 'Closed day' })));
    await on(2, HOURS);
    await press('9{Enter}');
    await said('Hours, Ada: Closed day');
  });

  it('is said when a wrong value takes the place of another', async () => {
    await setUp((h) => {
      h.isStrict.set(false);
      h.rows.update(([first, ...rest]) => [{ ...first, hours: 30 }, ...rest]);
    });
    await on(2, HOURS);
    await press('40{Tab}');
    await said(`Hours, Ada: ${TOO_MANY}`);
  });

  it('is said for a row that a sort moved', async () => {
    await setUp((h) => h.sort.set([{ columnId: 'hours', direction: 'asc' }]));
    await on(2, HOURS);
    await press('9{Enter}');
    expect(cell(5, 0).textContent).toContain('Ada');
    await answer({ 0: 'Closed day' });
    await said('Hours, Ada: Closed day');
  });

  const AWAY: readonly [string, () => void][] = [
    ['on another page', () => host.isPaged.set(true)],
    [
      'filtered out',
      () => host.filters.set({ name: { conditions: [{ operator: 'equals', value: 'Ada' }] } }),
    ],
    ['in a hidden column', () => host.isHoursHidden.set(true)],
  ];

  it.each(AWAY)('is said for a cell that is now %s', async (_where, takeAway) => {
    await setUp();
    await on(5, HOURS);
    await press('9{Enter}');
    takeAway();
    await settle();
    await answer({ 3: 'Closed day' });
    await said('Hours, Dan: Closed day');
  });

  it('is forgotten with a row that left, and may come back later', async () => {
    await setUp();
    await on(2, HOURS);
    await press('9{Enter}');
    const rows = host.rows();
    host.rows.set(rows.slice(1));
    await settle();
    host.rows.set(rows);
    await answer({ 0: 'Closed day' });
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(announcement()).not.toContain('Closed day');
  });

  it('counts several, after the number of cells pasted', async () => {
    await setUp((h) => (h.onSent = () => h.answers.set({ 0: 'Closed day', 1: 'Closed day' })));
    await on(2, HOURS);
    await paste('1\n2\n3');
    expect(announcement()).toBe('3 cells pasted');
    await said('2 cells are not valid');
  });

  it('is not said when it went again, nor for a cell the user did not change', async () => {
    await setUp();
    await on(2, HOURS);
    await press('9{Enter}');
    await answer({ 0: 'Closed day', 3: 'Closed day' });
    await answer({ 3: 'Closed day' });
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(announcement()).not.toContain('Closed day');
  });
});
