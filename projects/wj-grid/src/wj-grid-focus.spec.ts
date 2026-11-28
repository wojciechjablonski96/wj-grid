import { Component, TemplateRef, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WjGrid, WjGridColumn, WjGridDensity } from '@wojciechjablonski/grid';
import { userEvent } from 'vitest/browser';
import {
  nextFrame,
  settle,
  cell,
  active,
  press,
  gridElement,
  fakeDelays,
  elapse,
  useGrid,
} from './testing/grid-dom';

/*
 * Focus and keyboard in a real browser: layout, scrolling and DOM focus
 * (docs/designs/wj-grid-258-aria-keyboard-texts.md, CUJ 1-3, WCAG 2.1.1, 2.4.3, 2.4.11).
 * The grid is 27.5 rem = 440 px tall; comfortable rows are 2.5 rem = 40 px, so a page is 9 rows.
 */

interface Person {
  id: number;
  name: string;
  age: number;
}

function people(count: number): Person[] {
  return Array.from({ length: count }, (_, i) => ({ id: i, name: `P${i}`, age: i }));
}

@Component({
  imports: [WjGrid],
  template: `
    <ng-template #actions let-row="row">
      <button type="button" class="edit">Edit {{ row.name }}</button>
      <a href="#" class="delete" (click)="$event.preventDefault()">Delete</a>
    </ng-template>
    <ng-template #quiet>
      <button type="button" class="quiet" tabindex="-1">Quiet</button>
    </ng-template>
    <button type="button" id="before">Before</button>
    <wj-grid
      ariaLabel="People"
      [style.height.rem]="27.5"
      [style.width.rem]="width()"
      [columns]="
        withTooltips()
          ? tooltipColumns()
          : withActions()
            ? columnsWithActions()
            : withQuiet()
              ? quietColumns()
              : columns()
      "
      [rows]="rows()"
      [rowId]="rowId"
      [density]="density()"
      [loading]="loading()"
      [error]="error()"
    >
      <p wjGridError><button type="button" id="retry">Retry</button></p>
    </wj-grid>
    <button type="button" id="after">After</button>
    <input id="outside" />
  `,
})
class FocusHost {
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    { id: 'name', header: 'Name', field: 'name' },
    { id: 'age', header: 'Age', field: 'age', type: 'number' },
    { id: 'id', header: 'Id', field: 'id', type: 'number' },
  ]);
  readonly rows = signal<readonly Person[]>(people(100));
  readonly rowId = (row: Person): number => row.id;
  readonly density = signal<WjGridDensity>('comfortable');
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly width = signal<number | null>(null);
  readonly withActions = signal(false);
  readonly withTooltips = signal(false);
  readonly withQuiet = signal(false);
  private readonly actions = viewChild.required<TemplateRef<never>>('actions');
  private readonly quiet = viewChild.required<TemplateRef<never>>('quiet');
  /** Narrow columns: a long note and a long header that are cut off, and a template cell. */
  tooltipColumns(): readonly WjGridColumn<Person>[] {
    return [
      { id: 'name', header: 'Name', field: 'name', width: 8 },
      {
        id: 'note',
        header: 'A header far too long for its column',
        value: (row) => `A note about ${row.name} that is much too long for eight rem`,
        width: 8,
      },
      { id: 'actions', header: 'Actions', cell: this.actions() as never, width: 4 },
    ];
  }
  /** A cell whose only widget the app took out of the Tab order (`tabindex="-1"`). */
  quietColumns(): readonly WjGridColumn<Person>[] {
    return [
      { id: 'name', header: 'Name', field: 'name' },
      { id: 'quiet', header: 'Quiet', cell: this.quiet() as never },
    ];
  }
  columnsWithActions(): readonly WjGridColumn<Person>[] {
    return [
      { id: 'name', header: 'Name', field: 'name' },
      { id: 'actions', header: 'Actions', cell: this.actions() as never },
      { id: 'age', header: 'Age', field: 'age', type: 'number' },
    ];
  }
}

let fixture: ComponentFixture<FocusHost>;
let host: FocusHost;
let grid: HTMLElement;

async function setUp(configure: (h: FocusHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(FocusHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  grid = gridElement();
}

/** `aria-rowindex` of the row of the focused cell, or `0` for a header cell. */
function focusedRowIndex(): number {
  return Number(active().closest('[role=row]')?.getAttribute('aria-rowindex'));
}

function countFocusOut(element: HTMLElement): () => number {
  let count = 0;
  element.addEventListener('focusout', () => count++);
  return () => count;
}

async function focusCell(target: HTMLElement): Promise<void> {
  await userEvent.click(target);
  await settle();
}

async function scrollToRow(index: number): Promise<void> {
  grid.scrollTop = index * 40;
  await nextFrame();
  await settle();
}

describe('WjGrid focus', () => {
  afterEach(() => fixture?.destroy());

  describe('Tab stop', () => {
    it('is one Tab stop: in to the active cell, then out to the next control', async () => {
      await setUp();
      (document.getElementById('before') as HTMLElement).focus();

      await press('{Tab}');
      expect(active()).toBe(cell(2, 0));

      await press('{Tab}');
      expect(active().id).toBe('after');
    });

    it('is no Tab stop while loading or failed, even when the columns overflow sideways', async () => {
      await setUp((h) => {
        h.rows.set([]);
        h.loading.set(true);
        h.width.set(5);
      });
      (document.getElementById('before') as HTMLElement).focus();
      await press('{Tab}');
      expect(active().id).toBe('after');

      host.loading.set(false);
      host.error.set(true);
      await settle();
      (document.getElementById('before') as HTMLElement).focus();
      await press('{Tab}');
      expect(active().id).toBe('retry');
    });

    it('forwards focus on the scrolling box to the active cell', async () => {
      await setUp();
      grid.focus();
      await settle();

      expect(active()).toBe(cell(2, 0));
    });
  });

  describe('CUJ 1: move through a large grid by keyboard', () => {
    it('reaches the last cell with Ctrl+End, below the sticky header', async () => {
      await setUp((h) => h.rows.set(people(50_000)));
      await focusCell(cell(2, 0));

      await press('{Control>}{End}{/Control}');
      const blurs = countFocusOut(active());
      await settle();

      expect(focusedRowIndex()).toBe(50_001);
      expect(active().dataset['col']).toBe('2');
      const box = grid.getBoundingClientRect();
      const header = (grid.querySelector('.header') as HTMLElement).getBoundingClientRect();
      const target = active().getBoundingClientRect();
      expect(target.top).toBeGreaterThanOrEqual(header.bottom - 0.5);
      expect(target.bottom).toBeLessThanOrEqual(box.bottom + 0.5);
      // The long jump never blurs the cell it lands on.
      expect(blurs()).toBe(0);
    });

    it('goes back to the first header cell and the top of the data with Ctrl+Home', async () => {
      await setUp((h) => h.rows.set(people(50_000)));
      await focusCell(cell(2, 1));
      await press('{Control>}{End}{/Control}');

      await press('{Control>}{Home}{/Control}');

      expect(active().getAttribute('role')).toBe('columnheader');
      expect(active().dataset['col']).toBe('0');
      expect(grid.scrollTop).toBe(0);
    });

    it('moves by a page of fully visible rows minus one with PageDown', async () => {
      await setUp((h) => h.rows.set(people(50_000)));
      await focusCell(cell(2, 0));

      await press('{PageDown}');
      expect(focusedRowIndex()).toBe(11); // logical row 1 + 9

      await press('{Control>}{Home}{/Control}');
      await press('{PageDown}');
      expect(focusedRowIndex()).toBe(10); // from the header: logical row 9
    });

    it('moves with the arrows and Home/End, and stays at the edges', async () => {
      await setUp();
      await focusCell(cell(2, 0));

      await press('{ArrowRight}{ArrowRight}{ArrowRight}');
      expect(active()).toBe(cell(2, 2));
      await press('{Home}');
      expect(active()).toBe(cell(2, 0));
      await press('{End}');
      expect(active()).toBe(cell(2, 2));
      await press('{ArrowUp}');
      expect(active().getAttribute('role')).toBe('columnheader');
      await press('{ArrowUp}{ArrowDown}{ArrowDown}');
      expect(active()).toBe(cell(3, 2));
    });

    it('counts the header and the rows at their own heights (#370)', async () => {
      // Compact rows are 32 px, a header with a sort menu 49 px: a page of 440 px holds
      // floor((440 - 49) / 32) - 1 = 11 rows; with the two heights swapped it would be 7.
      await setUp((h) => {
        h.rows.set(people(1000));
        h.density.set('compact');
        h.columns.set([
          { id: 'name', header: 'Name', field: 'name', sortable: true },
          { id: 'age', header: 'Age', field: 'age', type: 'number' },
        ]);
      });
      await focusCell(cell(2, 0));

      await press('{PageDown}');

      expect(focusedRowIndex()).toBe(13); // logical row 1 + 11
    });

    it('keeps the same rows at 200 % font size', async () => {
      const root = document.documentElement;
      const before = root.style.fontSize;
      root.style.fontSize = '32px';
      try {
        await setUp((h) => h.rows.set(people(1000)));
        await focusCell(cell(2, 0));

        await press('{PageDown}');

        expect(focusedRowIndex()).toBe(11);
      } finally {
        root.style.fontSize = before;
      }
    });

    it('brings the last and the first column into view at 360 px (WCAG 2.4.11)', async () => {
      const columns = Array.from({ length: 30 }, (_, j): WjGridColumn<Person> => ({
        id: `c${j}`,
        header: `C${j}`,
        value: (row) => row.id + j,
        width: 8,
      }));
      await setUp((h) => {
        h.columns.set(columns);
        h.width.set(22.5);
      });
      await focusCell(cell(2, 0));

      await press('{End}');
      const box = grid.getBoundingClientRect();
      const last = active().getBoundingClientRect();
      expect(active().dataset['col']).toBe('29');
      expect(last.left).toBeGreaterThanOrEqual(box.left - 0.5);
      expect(last.right).toBeLessThanOrEqual(box.right + 0.5);

      await press('{Home}');
      expect(active().dataset['col']).toBe('0');
      expect(grid.scrollLeft).toBe(0);
    });
  });

  describe('CUJ 2: scroll away and come back', () => {
    it('keeps the focused element through scrolling, and moves on from it', async () => {
      await setUp((h) => h.rows.set(people(50_000)));
      await scrollToRow(195);
      const focused = cell(201, 0); // logical row 200
      await focusCell(focused);
      const blurs = countFocusOut(focused);

      await scrollToRow(20_000);
      expect(active()).toBe(focused);
      await scrollToRow(190);
      expect(active()).toBe(focused);
      await scrollToRow(20_000);
      expect(active()).toBe(focused);
      expect(blurs()).toBe(0);

      await press('{ArrowDown}');
      expect(focusedRowIndex()).toBe(202);
      const box = grid.getBoundingClientRect();
      expect(active().getBoundingClientRect().bottom).toBeLessThanOrEqual(box.bottom + 0.5);
    });
  });

  describe('CUJ 3: data replaced under the focus', () => {
    it('follows the row by its key when the rows are reversed, without moving the view', async () => {
      await setUp();
      await focusCell(cell(11, 1)); // id 9
      const scrollTop = grid.scrollTop;
      const blurs = countFocusOut(active());

      host.rows.set(people(100).reverse());
      await settle();

      const row = active().closest('[role=row]') as HTMLElement;
      expect(row.querySelector('[data-col="0"]')?.textContent?.trim()).toBe('P9');
      expect(focusedRowIndex()).toBe(92); // index 90 of the reversed list, rendered out of view
      expect(grid.scrollTop).toBe(scrollTop);
      // A moved element may cost one blur and focus pair (§ 2, "Rows").
      expect(blurs()).toBeLessThanOrEqual(1);
    });

    it('restores focus when a re-sort moves the focused row among rendered rows', async () => {
      await setUp();
      await focusCell(cell(11, 1)); // id 9 at index 9
      const blurs = countFocusOut(active());
      const moved = people(100);
      moved.splice(3, 0, ...moved.splice(9, 1)); // id 9 to index 3

      host.rows.set(moved);
      await settle();

      expect(focusedRowIndex()).toBe(5);
      expect(active().textContent?.trim()).toBe('9'); // the age of id 9
      // Angular moves the element (detach and insertBefore): one blur, refocused in the same render.
      expect(blurs()).toBeLessThanOrEqual(1);
    });

    it('moves focus to the row now at the same position when the focused row is removed', async () => {
      await setUp();
      await focusCell(cell(11, 0)); // id 9

      host.rows.set(people(100).filter((p) => p.id !== 9));
      await settle();

      expect(focusedRowIndex()).toBe(11);
      expect(active().textContent?.trim()).toBe('P10');
    });

    it('does not move focus that is outside the grid', async () => {
      await setUp();
      const outside = document.getElementById('outside') as HTMLElement;
      outside.focus();

      host.rows.set(people(50));
      await settle();

      expect(active()).toBe(outside);
    });

    it('does not take focus back after a click elsewhere on the page', async () => {
      await setUp();
      await focusCell(cell(5, 0));
      // As a click on an area that cannot take focus: focus goes to <body>.
      active().blur();
      await settle();
      expect(active()).toBe(document.body);

      host.rows.set(people(50).reverse());
      await settle();

      expect(active()).toBe(document.body);
    });
  });

  describe('error and loading states', () => {
    it('moves focus to the header cell of the active column when an error replaces the rows', async () => {
      await setUp();
      await focusCell(cell(5, 1));

      host.error.set(true);
      await settle();

      expect(active().getAttribute('role')).toBe('columnheader');
      expect(active().dataset['col']).toBe('1');
    });

    it('moves focus to the header cell when the rows are cleared for a reload', async () => {
      await setUp();
      await focusCell(cell(5, 2));

      host.rows.set([]);
      host.loading.set(true);
      await settle();

      expect(active().getAttribute('role')).toBe('columnheader');
      expect(active().dataset['col']).toBe('2');
    });

    it('never takes focus back from a field outside the grid when the rows return', async () => {
      await setUp();
      await focusCell(cell(5, 1));
      host.error.set(true);
      await settle();
      const outside = document.getElementById('outside') as HTMLElement;
      await focusCell(outside);

      host.error.set(false);
      await settle();

      expect(active()).toBe(outside);
    });
  });

  describe('keys', () => {
    function keydown(target: HTMLElement, key: string, init: KeyboardEventInit = {}): boolean {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    }

    it('prevents the keys it handles and the reserved ones, and leaves the others', async () => {
      await setUp();
      await focusCell(cell(5, 1));
      const focused = active();

      expect(keydown(focused, 'ArrowDown')).toBe(true);
      await settle();
      expect(focusedRowIndex()).toBe(6);

      expect(keydown(active(), ' ')).toBe(true);
      expect(keydown(active(), 'ArrowDown', { shiftKey: true })).toBe(true);
      await settle();
      expect(focusedRowIndex()).toBe(6);

      expect(keydown(active(), 'ArrowDown', { altKey: true })).toBe(false);
      expect(keydown(active(), 'PageDown', { ctrlKey: true })).toBe(false);
      expect(keydown(active(), 'a')).toBe(false);
    });

    it('ignores a key the content already handled', async () => {
      await setUp();
      await focusCell(cell(5, 1));
      const event = new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        cancelable: true,
      });
      event.preventDefault();

      active().dispatchEvent(event);
      await settle();

      expect(focusedRowIndex()).toBe(5);
    });

    it('leaves alone the keys of an error slot button', async () => {
      await setUp((h) => h.error.set(true));
      const retry = document.getElementById('retry') as HTMLElement;

      expect(keydown(retry, 'ArrowDown')).toBe(false);
    });
  });
  describe('interactive cells (CUJ 4)', () => {
    const actionsOf = (ariaRowIndex: number): HTMLElement => cell(ariaRowIndex, 1);

    function tabbableWidgets(): HTMLElement[] {
      return Array.from(grid.querySelectorAll<HTMLElement>('.edit, .delete')).filter(
        (w) => w.tabIndex >= 0,
      );
    }

    it('keeps cell widgets out of the Tab order until the cell is entered', async () => {
      await setUp((h) => h.withActions.set(true));

      expect(grid.querySelectorAll('.edit').length).toBeGreaterThan(10);
      expect(tabbableWidgets()).toEqual([]);
    });

    it('enters with Enter, cycles with Tab, leaves with Escape, and Tab then leaves the grid', async () => {
      await setUp((h) => h.withActions.set(true));
      (document.getElementById('before') as HTMLElement).focus();
      await press('{Tab}{ArrowRight}');
      expect(active()).toBe(actionsOf(2));

      await press('{Enter}');
      expect(active().className).toBe('edit');
      expect(active().textContent).toContain('P0');
      await press('{Tab}');
      expect(active().className).toBe('delete');
      await press('{Tab}');
      expect(active().className).toBe('edit');
      await press('{Shift>}{Tab}{/Shift}');
      expect(active().className).toBe('delete');

      await press('{Escape}');
      expect(active()).toBe(actionsOf(2));
      expect(tabbableWidgets()).toEqual([]);

      await press('{Tab}');
      expect(active().id).toBe('after');
    });

    it('toggles with F2, and ignores Enter on a cell without widgets', async () => {
      await setUp((h) => h.withActions.set(true));
      await focusCell(cell(2, 0));

      await press('{Enter}');
      expect(active()).toBe(cell(2, 0));

      await press('{ArrowRight}{F2}');
      expect(active().className).toBe('edit');
      await press('{F2}');
      expect(active()).toBe(actionsOf(2));
    });

    it('lets the content keep a key with preventDefault, in both modes', async () => {
      await setUp((h) => h.withActions.set(true));
      // Focus the cell itself: a click in its middle would land on a widget.
      actionsOf(3).focus();
      await settle();
      actionsOf(3).addEventListener('keydown', (e) => e.key === 'ArrowDown' && e.preventDefault());

      await press('{ArrowDown}');
      expect(active()).toBe(actionsOf(3));

      await press('{Enter}');
      active().addEventListener('keydown', (e) => e.key === 'Escape' && e.preventDefault());
      await press('{Escape}');
      expect(active().className).toBe('edit');
    });

    it('enters on a click on a widget, and goes back to navigation when focus leaves', async () => {
      await setUp((h) => h.withActions.set(true));
      const edit = actionsOf(4).querySelector('.edit') as HTMLElement;

      await focusCell(edit);
      expect(active()).toBe(edit);
      expect(tabbableWidgets().length).toBe(2);

      await focusCell(document.getElementById('outside') as HTMLElement);
      expect(tabbableWidgets()).toEqual([]);

      await focusCell(edit);
      await press('{ArrowDown}');
      expect(active()).toBe(edit); // the key belongs to the content in interaction mode
    });

    it('keeps focus on the widget when a re-sort moves its row', async () => {
      await setUp((h) => h.withActions.set(true));
      await focusCell(actionsOf(11).querySelector('.edit') as HTMLElement); // id 9
      const moved = people(100);
      moved.splice(3, 0, ...moved.splice(9, 1));

      host.rows.set(moved);
      await settle();

      expect(active().className).toBe('edit');
      expect(active().textContent).toContain('P9');
      expect(focusedRowIndex()).toBe(5);
    });

    it('goes back to the cell in navigation mode when the rows under the focus are re-created', async () => {
      await setUp((h) => h.withActions.set(true));
      await focusCell(actionsOf(4).querySelector('.edit') as HTMLElement); // id 2

      // New keys: Angular re-creates the rows, and the focused button with them.
      host.rows.set(people(100).map((p) => ({ ...p, id: p.id + 1000 })));
      await settle();

      expect(active()).toBe(actionsOf(4));
      expect(tabbableWidgets()).toEqual([]);
      await press('{ArrowDown}');
      expect(active()).toBe(actionsOf(5));
    });
  });
  describe('truncated text (CUJ 5)', () => {
    const NOTE = 'A note about P0 that is much too long for eight rem';

    function tooltip(): HTMLElement {
      return grid.querySelector('.tooltip') as HTMLElement;
    }

    function open(): boolean {
      return tooltip().matches(':popover-open');
    }

    async function hover(target: HTMLElement): Promise<void> {
      await userEvent.hover(target);
      await elapse();
    }

    const note = (): HTMLElement => cell(2, 1);

    it('shows the full text after a short hover, and keeps it while the pointer is on it', async () => {
      await setUp((h) => h.withTooltips.set(true));
      fakeDelays();

      await hover(note());
      expect(open()).toBe(true);
      expect(tooltip().textContent).toBe(NOTE);
      const below = tooltip().getBoundingClientRect().top >= note().getBoundingClientRect().bottom;
      expect(below).toBe(true);

      await hover(tooltip());
      expect(open()).toBe(true);

      await hover(document.getElementById('after') as HTMLElement);
      expect(open()).toBe(false);
    });

    it('closes on Escape, and lets the next Escape through', async () => {
      await setUp((h) => h.withTooltips.set(true));
      fakeDelays();
      let escapes = 0;
      const count = (e: KeyboardEvent): void => {
        if (e.key === 'Escape') escapes++;
      };
      document.addEventListener('keydown', count);
      try {
        await hover(note());

        await press('{Escape}');
        expect(open()).toBe(false);
        expect(escapes).toBe(0);

        await press('{Escape}');
        expect(escapes).toBe(1);
      } finally {
        document.removeEventListener('keydown', count);
      }
    });

    it('opens at once when the keyboard reaches a truncated cell', async () => {
      await setUp((h) => h.withTooltips.set(true));
      fakeDelays();
      await focusCell(cell(2, 0));
      expect(open()).toBe(false);

      await press('{ArrowRight}');

      expect(open()).toBe(true);
      expect(tooltip().textContent).toBe(NOTE);
      await press('{ArrowLeft}');
      expect(open()).toBe(false);
    });

    it('follows a cell revealed by scrolling instead of closing (PageDown)', async () => {
      await setUp((h) => h.withTooltips.set(true));
      fakeDelays();
      await focusCell(note());

      await press('{PageDown}{PageDown}');

      expect(open()).toBe(true);
      const tip = tooltip().getBoundingClientRect();
      const anchor = active().getBoundingClientRect();
      expect(Math.abs(tip.top - anchor.bottom) < 8 || Math.abs(tip.bottom - anchor.top) < 8).toBe(
        true,
      );
    });

    it('closes a hover tooltip when the grid scrolls', async () => {
      await setUp((h) => h.withTooltips.set(true));
      fakeDelays();
      await hover(note());

      grid.scrollTop = 200;
      await nextFrame();
      await settle();

      expect(open()).toBe(false);
    });

    it('opens for a truncated header, and never for text that fits or a template cell', async () => {
      await setUp((h) => h.withTooltips.set(true));
      fakeDelays();

      await hover(cell(2, 0));
      expect(open()).toBe(false);
      await hover(cell(2, 2));
      expect(open()).toBe(false);

      await hover(grid.querySelector('[role=columnheader][data-col="1"]') as HTMLElement);
      expect(open()).toBe(true);
      expect(tooltip().textContent).toBe('A header far too long for its column');
    });

    it('keeps the full value as the accessible name of a truncated cell', async () => {
      await setUp((h) => h.withTooltips.set(true));
      fakeDelays();

      expect(note().textContent?.trim()).toBe(NOTE);
      expect(note().hasAttribute('aria-label')).toBe(false);
      expect(tooltip().getAttribute('aria-hidden')).toBe('true');
    });

    it('closes the tooltip before leaving interaction mode on Escape', async () => {
      await setUp((h) => h.withTooltips.set(true));
      fakeDelays();
      await focusCell(cell(2, 0));
      await press('{ArrowRight}{ArrowRight}{Enter}');
      expect(active().className).toBe('edit');

      await hover(cell(3, 1));
      expect(open()).toBe(true);

      await press('{Escape}');
      expect(open()).toBe(false);
      expect(active().className).toBe('edit');

      await press('{Escape}');
      expect(active()).toBe(cell(2, 2));
    });

    it('closes on Escape when focus is outside the grid', async () => {
      await setUp((h) => h.withTooltips.set(true));
      fakeDelays();
      (document.getElementById('outside') as HTMLElement).focus();

      await hover(note());
      expect(open()).toBe(true);

      await press('{Escape}');
      expect(open()).toBe(false);
    });
  });
});

/*
 * Characterization of today's keyboard and focus behaviour before the internal refactor (#403,
 * docs/designs/wj-grid-402-internal-architecture.md, stage 0; ADR-0007). These pin what the code
 * does now, including the branches the refactor moves.
 */
describe('WjGrid focus, characterization (#403)', () => {
  afterEach(() => fixture?.destroy());

  const actionsOf = (ariaRowIndex: number): HTMLElement => cell(ariaRowIndex, 1);
  const editOf = (ariaRowIndex: number): HTMLElement =>
    actionsOf(ariaRowIndex).querySelector('.edit') as HTMLElement;
  const deleteOf = (ariaRowIndex: number): HTMLElement =>
    actionsOf(ariaRowIndex).querySelector('.delete') as HTMLElement;

  function tabbableWidgets(): HTMLElement[] {
    return Array.from(grid.querySelectorAll<HTMLElement>('.edit, .delete')).filter(
      (w) => w.tabIndex >= 0,
    );
  }

  /** Dispatches a keydown on `target` and returns it, to read `defaultPrevented`. */
  function keydown(target: HTMLElement, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
  }

  describe('guards', () => {
    it('ignores a key typed while composing, and leaves its default', async () => {
      await setUp();
      await focusCell(cell(5, 1));

      const event = keydown(active(), 'ArrowDown', { isComposing: true });
      await settle();

      expect(event.defaultPrevented).toBe(false);
      expect(active()).toBe(cell(5, 1));
    });
  });

  describe('navigation mode', () => {
    it('moves with the arrows and leaves Tab to the browser on a cell with widgets', async () => {
      await setUp((h) => h.withActions.set(true));
      actionsOf(3).focus();
      await settle();

      expect(keydown(active(), 'Tab').defaultPrevented).toBe(false);
      expect(tabbableWidgets()).toEqual([]);

      await press('{ArrowRight}');
      expect(active()).toBe(cell(3, 2));
      await press('{ArrowLeft}{ArrowDown}');
      expect(active()).toBe(actionsOf(4));
      expect(tabbableWidgets()).toEqual([]);
    });

    it('leaves a key that reaches a widget of the active cell to the widget', async () => {
      await setUp((h) => h.withActions.set(true));
      actionsOf(3).focus();
      await settle();

      // Not focused, so not in interaction mode: the key still belongs to the widget.
      const event = keydown(editOf(3), 'ArrowDown');
      await settle();

      expect(event.defaultPrevented).toBe(false);
      expect(active()).toBe(actionsOf(3));
    });

    it('opens the active cell on Enter or F2 when DOM focus has not caught up with it', async () => {
      await setUp((h) => h.withActions.set(true));
      await focusCell(cell(3, 0));

      // Both keys before a render: the active cell is already the next one, DOM focus is not.
      const arrow = keydown(active(), 'ArrowRight');
      const enter = keydown(active(), 'Enter');
      await settle();

      expect(arrow.defaultPrevented).toBe(true);
      expect(enter.defaultPrevented).toBe(true);
      expect(active()).toBe(editOf(3));

      await press('{Escape}{ArrowLeft}');
      expect(active()).toBe(cell(3, 0));
      keydown(active(), 'ArrowRight');
      keydown(active(), 'F2');
      await settle();
      expect(active()).toBe(editOf(3));
    });

    it('moves along the header only when there are no rows', async () => {
      await setUp((h) => h.rows.set([]));
      await focusCell(cell(1, 0));

      const down = keydown(active(), 'ArrowDown');
      await settle();
      expect(down.defaultPrevented).toBe(true);
      expect(active()).toBe(cell(1, 0));

      await press('{ArrowRight}');
      expect(active()).toBe(cell(1, 1));
      await press('{End}');
      expect(active()).toBe(cell(1, 2));
    });
  });

  describe('interaction mode', () => {
    it('leaves an arrow key to the content: the active cell does not move', async () => {
      await setUp((h) => h.withActions.set(true));
      actionsOf(3).focus();
      await settle();
      await press('{Enter}');
      expect(active()).toBe(editOf(3));

      const event = keydown(active(), 'ArrowDown');
      await settle();

      expect(event.defaultPrevented).toBe(false);
      expect(active()).toBe(editOf(3));
      await press('{Escape}');
      expect(active()).toBe(actionsOf(3));
    });

    it('ignores a key that comes from another cell than the open one', async () => {
      await setUp((h) => h.withActions.set(true));
      await focusCell(editOf(3));

      const event = keydown(cell(5, 0), 'Escape');
      await settle();

      expect(event.defaultPrevented).toBe(false);
      expect(active()).toBe(editOf(3));
      expect(tabbableWidgets()).toEqual([editOf(3), deleteOf(3)]);
    });

    it('cycles from the cell itself to the first widget with Tab, the last with Shift+Tab', async () => {
      await setUp((h) => h.withActions.set(true));
      actionsOf(3).focus();
      await settle();
      await press('{Enter}{Tab}');
      expect(active()).toBe(deleteOf(3));

      // The key reaches the open cell itself, not one of its widgets.
      expect(keydown(actionsOf(3), 'Tab').defaultPrevented).toBe(true);
      await settle();
      expect(active()).toBe(editOf(3));

      expect(keydown(actionsOf(3), 'Tab', { shiftKey: true }).defaultPrevented).toBe(true);
      await settle();
      expect(active()).toBe(deleteOf(3));
    });

    it('leaves Tab to the browser in an open cell without any widget Tab can reach', async () => {
      await setUp((h) => h.withQuiet.set(true));
      const quiet = cell(3, 1).querySelector('.quiet') as HTMLElement;
      await focusCell(quiet);
      expect(active()).toBe(quiet);

      expect(keydown(quiet, 'Tab').defaultPrevented).toBe(false);
      await settle();
      expect(active()).toBe(quiet);
      expect(keydown(quiet, 'Escape').defaultPrevented).toBe(true);
      await settle();
      expect(active()).toBe(cell(3, 1));
    });

    it('parks the open cell when a widget of another cell takes focus', async () => {
      await setUp((h) => h.withActions.set(true));
      await focusCell(editOf(4));
      expect(tabbableWidgets()).toEqual([editOf(4), deleteOf(4)]);

      editOf(5).focus();
      await settle();

      expect(active()).toBe(editOf(5));
      expect(tabbableWidgets()).toEqual([editOf(5), deleteOf(5)]);
    });

    it('goes back to navigation mode when a cell itself takes focus', async () => {
      await setUp((h) => h.withActions.set(true));
      await focusCell(editOf(4));

      cell(6, 0).focus();
      await settle();

      expect(tabbableWidgets()).toEqual([]);
      await press('{ArrowDown}');
      expect(active()).toBe(cell(7, 0));
    });

    it('does not close the open cell on the focus-out of a removed widget; the render does', async () => {
      await setUp((h) => h.withActions.set(true));
      const edit = editOf(4);
      await focusCell(edit);
      expect(tabbableWidgets()).toEqual([edit, deleteOf(4)]);

      // The browser fires focusout on removal; the focus-out is decided once the widget is gone,
      // so it keeps the cell open, and the render that follows brings focus back to the cell.
      edit.remove();
      await settle();

      expect(active()).toBe(actionsOf(4));
      expect(tabbableWidgets()).toEqual([]);
      await press('{ArrowDown}');
      expect(active()).toBe(actionsOf(5));
    });
  });

  describe('preventDefault per branch of the keyboard contract table', () => {
    it('prevents the default only where the table says so', async () => {
      await setUp((h) => h.withActions.set(true));
      actionsOf(3).focus();
      await settle();

      // Navigation: a move and a reserved key are prevented, a key nextCell ignores is not.
      expect(keydown(active(), 'a').defaultPrevented).toBe(false);
      expect(keydown(active(), ' ').defaultPrevented).toBe(true);
      expect(keydown(active(), 'ArrowLeft').defaultPrevented).toBe(true);
      await settle();
      expect(active()).toBe(cell(3, 0));

      // Enter on a cell without widgets is taken but not prevented.
      expect(keydown(active(), 'Enter').defaultPrevented).toBe(false);
      await press('{ArrowRight}');

      // Enter into a cell with widgets is prevented.
      expect(keydown(active(), 'Enter').defaultPrevented).toBe(true);
      await settle();
      expect(active()).toBe(editOf(3));

      // Interaction: Tab with widgets, Escape and F2 are prevented, any other key is not.
      expect(keydown(active(), 'Tab').defaultPrevented).toBe(true);
      await settle();
      expect(active()).toBe(deleteOf(3));
      expect(keydown(active(), 'a').defaultPrevented).toBe(false);
      expect(keydown(active(), 'F2').defaultPrevented).toBe(true);
      await settle();
      expect(active()).toBe(actionsOf(3));
    });
  });

  describe('tooltip', () => {
    const NOTE_1 = 'A note about P1 that is much too long for eight rem';

    function tooltip(): HTMLElement {
      return grid.querySelector('.tooltip') as HTMLElement;
    }

    function open(): boolean {
      return tooltip().matches(':popover-open');
    }

    /** Hovers `target` from outside the grid, whatever the last test left under the mouse. */
    async function hover(target: HTMLElement): Promise<void> {
      await userEvent.hover(document.getElementById('after') as HTMLElement);
      await userEvent.hover(target);
    }

    function pointer(target: Element, type: string, init: PointerEventInit = {}): void {
      target.dispatchEvent(
        new PointerEvent(type, { bubbles: true, pointerType: 'mouse', isPrimary: true, ...init }),
      );
    }

    it('follows the pointer to the next truncated cell at once when already open', async () => {
      await setUp((h) => h.withTooltips.set(true));
      fakeDelays();
      await hover(cell(2, 1));
      await elapse(500);
      expect(open()).toBe(true);

      pointer(cell(6, 1), 'pointerover');
      await settle();

      expect(open()).toBe(true);
      expect(tooltip().textContent).toBe('A note about P4 that is much too long for eight rem');
    });

    it('stays open when the pointer comes over its cell again', async () => {
      await setUp((h) => h.withTooltips.set(true));
      fakeDelays();
      await hover(cell(3, 1));
      await elapse(500);

      pointer(cell(3, 1), 'pointerover');
      await elapse(300);

      expect(open()).toBe(true);
      expect(tooltip().textContent).toBe(NOTE_1);
    });

    it('keeps the pending show when the pointer moves inside the cell', async () => {
      await setUp((h) => h.withTooltips.set(true));
      fakeDelays();
      const note = cell(3, 1);

      pointer(note, 'pointerover');
      pointer(note, 'pointerout', { relatedTarget: note });
      await elapse(500);

      expect(open()).toBe(true);
    });

    it('hides after a delay when the pointer leaves the page', async () => {
      await setUp((h) => h.withTooltips.set(true));
      fakeDelays();
      await hover(cell(3, 1));
      await elapse(500);

      pointer(cell(3, 1), 'pointerout');
      expect(open()).toBe(true);
      await elapse(300);

      expect(open()).toBe(false);
    });

    it('closes a hover tooltip when focus comes from outside to a cell that fits', async () => {
      await setUp((h) => h.withTooltips.set(true));
      fakeDelays();
      (document.getElementById('outside') as HTMLElement).focus();
      await hover(cell(3, 1));
      await elapse(500);
      expect(open()).toBe(true);

      cell(4, 0).focus();
      await settle();

      expect(open()).toBe(false);
    });
  });
});

/*
 * A grid in a cell template of another grid (#403): each grid takes only the keys and the focus
 * of its own cells.
 */
@Component({
  imports: [WjGrid],
  template: `
    <ng-template #inner>
      <wj-grid ariaLabel="Inner" [style.height.rem]="12" [columns]="innerColumns" [rows]="rows" />
    </ng-template>
    <wj-grid
      ariaLabel="Outer"
      [style.height.rem]="27.5"
      [columns]="columns()"
      [rows]="rows"
      [rowId]="rowId"
    />
  `,
})
class NestedHost {
  private readonly inner = viewChild.required<TemplateRef<never>>('inner');
  readonly rows = people(4);
  readonly rowId = (row: Person): number => row.id;
  readonly innerColumns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name' },
    { id: 'age', header: 'Age', field: 'age', type: 'number' },
  ];
  columns(): readonly WjGridColumn<Person>[] {
    return [
      { id: 'name', header: 'Name', field: 'name' },
      { id: 'inner', header: 'Inner', cell: this.inner() as never, width: 30 },
    ];
  }
}

describe('WjGrid focus, nested grid (#403)', () => {
  let nested: ComponentFixture<NestedHost>;

  afterEach(() => nested?.destroy());

  async function settleNested(): Promise<void> {
    await nested.whenStable();
    await nextFrame();
    await nested.whenStable();
  }

  /** The cells of `owner` itself, not of a grid inside it. */
  function ownCells(owner: HTMLElement): HTMLElement[] {
    return Array.from(owner.querySelectorAll<HTMLElement>('[data-wj-grid-cell]')).filter(
      (c) => c.closest('wj-grid') === owner,
    );
  }

  function ownCell(owner: HTMLElement, row: number, col: number): HTMLElement {
    return ownCells(owner).find(
      (c) => c.dataset['row'] === String(row) && c.dataset['col'] === String(col),
    )!;
  }

  it('leaves the keys and the focus of the inner grid to the inner grid', async () => {
    nested = TestBed.createComponent(NestedHost);
    await settleNested();
    const outer: HTMLElement = nested.nativeElement.querySelector('wj-grid');
    const inner = outer.querySelector('wj-grid') as HTMLElement;
    const outerStop = ownCells(outer).filter((c) => c.tabIndex === 0);
    expect(outerStop.length).toBe(1);

    ownCell(inner, 1, 0).focus();
    await settleNested();
    await userEvent.keyboard('{ArrowDown}{ArrowRight}');
    await settleNested();

    expect(document.activeElement).toBe(ownCell(inner, 2, 1));
    expect(ownCells(outer).filter((c) => c.tabIndex === 0)).toEqual(outerStop);

    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    ownCell(inner, 2, 1).dispatchEvent(enter);
    await settleNested();
    expect(enter.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(ownCell(inner, 2, 1));
    expect(ownCells(outer).filter((c) => c.tabIndex === 0)).toEqual(outerStop);
  });
});
