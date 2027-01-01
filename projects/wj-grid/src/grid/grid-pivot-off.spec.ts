import type { ComponentFixture } from '@angular/core/testing';
import type { MockInstance } from 'vitest';
import { menuLabels } from './testing/cell-menu';
import { clipboardEvent } from './testing/clipboard';
import {
  active,
  announcement,
  cell,
  elapse,
  fakeDelays,
  glyph,
  gridElement,
  headerCell,
  headers,
  press,
  settle,
} from './testing/grid-dom';
import { middle, mouseDown, moveTo, release } from './testing/mouse';
import { BY_YEAR } from './testing/pivot-host';
import { type PivotReadersHost, beside, showReaders } from './testing/pivot-readers-host';

/* What is off while a grid is pivoted, and there again after (#888, D15). */

let fixture: ComponentFixture<PivotReadersHost>;
let host: PivotReadersHost;

async function setUp(configure: (h: PivotReadersHost) => void = () => undefined): Promise<void> {
  ({ fixture, host } = await showReaders(configure));
}

async function pivot(isOn: boolean): Promise<void> {
  host.pivot.set(isOn ? BY_YEAR : null);
  await settle();
}

async function menuOf(header: string): Promise<readonly string[]> {
  glyph(header)!.click();
  await settle();
  const labels = menuLabels();
  await press('{Escape}');
  return labels;
}

const withTools = (h: PivotReadersHost): void => h.hasTools.set(true);

describe('while pivoted: the columns (#888, D15)', () => {
  it('has no column of handles or of numbers', async () => {
    await setUp();
    expect(headers()).toEqual([
      'Ward',
      '2025, Sum of Hours',
      '2026, Sum of Hours',
      'Total, Sum of Hours',
    ]);
    expect(
      gridElement().querySelector('[data-wj-grid-row-handle], .wj-grid-row-number'),
    ).toBeNull();
    await pivot(false);
    expect(gridElement().querySelector('.wj-grid-row-number')).not.toBeNull();
    expect(gridElement().querySelector('[data-wj-grid-row-handle]')).not.toBeNull();
  });

  it('keeps the sort and the width in the menus, and no more', async () => {
    await setUp((h) => {
      withTools(h);
      h.calculated.set([{ id: 'double', header: 'Double', expression: '[Hours] * 2' }]);
    });
    const made = [
      'Sort ascending',
      'Sort descending',
      'Resize',
      'Fit to content',
      'Reset width',
      'Reset all widths',
    ];
    expect(await menuOf('2025, Sum of Hours')).toEqual(made);
    expect(await menuOf('Ward')).toEqual(made);
    await pivot(false);
    const own = await menuOf('Ward');
    expect(own).toEqual(expect.arrayContaining(['Move column', 'Stop grouping by Ward']));
    expect(own).toContain('Add calculated column…');
    expect(own.length).toBeGreaterThan(made.length + 3);
  });

  it('has only the widths in the menu of a group of its columns', async () => {
    await setUp((h) => {
      withTools(h);
      const values = (['sum', 'count'] as const).map((aggregate) => ({
        columnId: 'hours',
        aggregate,
      }));
      h.pivot.set({ columns: ['year'], values });
    });
    gridElement().querySelector<HTMLElement>('[data-wj-grid-group]')!.focus();
    await press('{Alt>}{ArrowDown}{/Alt}');
    expect(menuLabels()).toEqual(['Resize', 'Fit to content', 'Reset widths', 'Reset all widths']);
    await press('{Escape}');
  });

  it('does not move a column with the keys or the mouse', async () => {
    await setUp();
    mouseDown(headerCell('2025, Sum of Hours'));
    const { clientX, clientY } = middle(headerCell('Total, Sum of Hours'));
    await moveTo({ clientX, clientY });
    await release();
    headerCell('2025, Sum of Hours').focus();
    await press('{Control>}{Shift>}{ArrowRight}{/Shift}{/Control}');
    expect(headers()).toEqual([
      'Ward',
      '2025, Sum of Hours',
      '2026, Sum of Hours',
      'Total, Sum of Hours',
    ]);
    expect(host.order()).toEqual([]);
  });

  it('keeps the order, the visibility and the pins of people for the columns of the app', async () => {
    await setUp((h) => {
      h.order.set(['hours', 'ward']);
      h.visibility.set({ role: false });
      h.pinning.set({ year: 'start' });
    });
    await pivot(false);
    expect(host.order()).toEqual(['hours', 'ward']);
    expect(host.visibility()).toEqual({ role: false });
    expect(host.pinning()).toEqual({ year: 'start' });
    expect(headers()).not.toContain('Role');
  });

  it('does not open the column chooser, and says so', async () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue(undefined);
    await setUp();
    host.api.openColumnChooser();
    await settle();
    expect(gridElement().querySelector('dialog[open]')).toBeNull();
    expect(warn.mock.calls.flat().join()).toMatch(/openColumnChooser\(\).*pivot/);
    await pivot(false);
    host.api.openColumnChooser();
    await settle();
    expect(gridElement().querySelector('dialog[open]')).not.toBeNull();
    warn.mockRestore();
  });

  it('closes a column chooser that is open', async () => {
    await setUp((h) => h.pivot.set(null));
    host.api.openColumnChooser();
    await settle();
    expect(gridElement().querySelector('dialog[open]')).not.toBeNull();
    await pivot(true);
    expect(gridElement().querySelector('dialog')).toBeNull();
    await pivot(false);
    expect(gridElement().querySelector('dialog')).toBeNull();
  });

  it('gives the focus back to the grid when it closes the chooser', async () => {
    await setUp((h) => h.pivot.set(null));
    headerCell('Role').focus();
    host.api.openColumnChooser();
    await settle();
    expect(active().closest('dialog')).not.toBeNull();
    await pivot(true);
    expect(gridElement().contains(active())).toBe(true);
  });

  it('does not draw the filter row', async () => {
    await setUp();
    expect(gridElement().querySelector('.filter-row')).toBeNull();
    await pivot(false);
    expect(gridElement().querySelector('.filter-row')).not.toBeNull();
  });
});

describe('while pivoted: what stands beside the grid (#888, D15)', () => {
  const part = (selector: string) => beside(fixture, selector);
  const filters = () =>
    Array.from(fixture.nativeElement.querySelectorAll('[data-filter]') as NodeListOf<HTMLElement>);

  it('has in the side panel the filters of the columns of the app, and not the list', async () => {
    await setUp((h) => {
      withTools(h);
      h.visibility.set({ role: false });
    });
    expect(part('wj-grid-side-panel [id$="-columns"]')).toBeNull();
    const pivoted = filters().map(({ dataset }) => dataset['filter']);
    expect(pivoted).toEqual(['ward', 'role', 'year', 'quarter', 'hours']);
    await pivot(false);
    expect(part('wj-grid-side-panel [id$="-columns"]')).not.toBeNull();
    expect(filters().map(({ dataset }) => dataset['filter'])).toEqual(pivoted);
  });

  it('opens and removes a filter from the side panel', async () => {
    await setUp((h) => {
      withTools(h);
      h.filters.set({ ward: { conditions: [{ operator: 'equals', value: 'A' }] } });
    });
    filters()[0].click();
    await settle();
    expect(document.querySelector('wj-grid-filter-dialog')).not.toBeNull();
    await press('{Escape}');
    part('wj-grid-side-panel .remove')!.click();
    await settle();
    expect(host.filters()).toEqual({});
  });

  it('keeps the filters in the order that people gave the columns', async () => {
    await setUp((h) => {
      withTools(h);
      h.order.set(['hours', 'quarter', 'ward']);
      h.pinning.set({ year: 'start' });
    });
    const ids = () => filters().map(({ dataset }) => dataset['filter']);
    const pivoted = ids();
    expect(pivoted.indexOf('hours')).toBeLessThan(pivoted.indexOf('ward'));
    await pivot(false);
    expect(ids()).toEqual(pivoted);
  });

  it('has nothing to group by in the sort control', async () => {
    await setUp((h) => {
      withTools(h);
      h.cardBelow.set(100);
    });
    const selects = () => fixture.nativeElement.querySelectorAll('wj-grid-sort-control select');
    expect(selects()).toHaveLength(1);
    expect(selects()[0].textContent).toContain('2025, Sum of Hours');
    await pivot(false);
    expect(selects()).toHaveLength(2);
  });

  it('counts the rows in the status bar, and adds no marked totals up', async () => {
    await setUp((h) => {
      withTools(h);
      h.quickFilter.set('Nurse');
    });
    const text = () => part('wj-grid-status-bar .status')!.textContent;
    expect(text()).toContain('4 of 7');
    mouseDown(cell(3, 1));
    await moveTo(middle(cell(4, 2)));
    await release();
    expect(gridElement().querySelectorAll('[aria-selected=true][role=gridcell]').length).toBe(4);
    expect(text()).not.toContain('Sum');
  });

  it('finds nothing, and does not fall over', async () => {
    await setUp((h) => {
      withTools(h);
      h.quickFilter.set('');
    });
    const count = () => part('wj-grid-find .count')!.textContent.trim();
    expect(count()).toBe('No matches');
    await pivot(false);
    expect(count()).toBe('4 matches');
  });
});

describe('while pivoted: the rows (#888, D15)', () => {
  it('keeps the steps to undo, and takes none back', async () => {
    fakeDelays();
    await setUp((h) => {
      h.pivot.set(null);
      h.groupBy.set([]);
    });
    cell(3, 6).focus();
    await press('9{Enter}');
    const written = host.rows();
    expect(host.api.canUndo()).toBe(true);
    host.groupBy.set(['ward']);
    await pivot(true);
    expect(host.api.canUndo()).toBe(false);
    host.api.undo();
    headerCell('Ward').focus();
    await press('{Control>}z{/Control}');
    await elapse();
    expect(announcement()).not.toContain('undo');
    expect(host.rows()).toBe(written);
    await pivot(false);
    expect(host.api.canUndo()).toBe(true);
    host.api.undo();
    await settle();
    const undone = host.rows();
    expect(undone).not.toBe(written);
    await pivot(true);
    expect(host.api.canRedo()).toBe(false);
    host.api.redo();
    await settle();
    expect(host.rows()).toBe(undone);
  });

  it('takes no row from another grid', async () => {
    await setUp((h) => h.hasSecond.set(true));
    const drop = async (): Promise<void> => {
      mouseDown(beside(fixture, '.second [data-wj-grid-row-handle]')!);
      await moveTo(middle(cell(4, 1)));
      await release();
    };
    await drop();
    expect(host.received).toEqual([]);
    host.groupBy.set([]);
    await pivot(false);
    await drop();
    expect(host.received).toHaveLength(1);
  });

  it('takes none that was over it when the pivot was turned on', async () => {
    await setUp((h) => {
      h.hasSecond.set(true);
      h.groupBy.set([]);
      h.pivot.set(null);
      // Sorted only once it is a pivot: a sorted grid takes rows as a whole, wherever they are.
      h.sort.set([{ columnId: 'pivot:rows', direction: 'desc' }]);
    });
    mouseDown(beside(fixture, '.second [data-wj-grid-row-handle]')!);
    await moveTo(middle(cell(4, 1)));
    // Let go before the next frame, which would find that the grid takes no rows any more.
    host.pivot.set(BY_YEAR);
    fixture.detectChanges();
    await release();
    expect(host.received).toEqual([]);
  });

  it('is not among the grids a row can go to', async () => {
    await setUp((h) => h.hasSecond.set(true));
    const labels = async (): Promise<readonly string[]> => {
      beside(fixture, '.second .sizer [data-col="0"]')!.focus();
      await press('{Shift>}{F10}{/Shift}');
      const items = [...document.querySelectorAll('[role=menuitem]')];
      await press('{Escape}');
      return items.map((entry) => entry.textContent!.trim());
    };
    expect(await labels()).not.toContain('Move to One');
    host.groupBy.set([]);
    await pivot(false);
    expect(await labels()).toContain('Move to One');
  });
});

describe('while pivoted: the selection (#888, D15)', () => {
  it('selects the rows of the app by the boxes of the groups, with Shift too', async () => {
    await setUp((h) =>
      h.columns.update((columns) => [
        { id: 'select', header: 'Select', rowSelector: true },
        ...columns,
      ]),
    );
    const boxes = () => [
      ...gridElement().querySelectorAll<HTMLElement>('.sizer input[type=checkbox]'),
    ];
    boxes()[0].click();
    await settle();
    expect([...host.selected()].sort()).toEqual([2, 3, 4]);
    boxes()[2].dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    await settle();
    expect([...host.selected()].sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    await pivot(false);
    expect(host.selected()).toHaveLength(7);
  });

  it('copies the totals that are marked', async () => {
    await setUp();
    mouseDown(cell(2, 1));
    await moveTo(middle(cell(3, 3)));
    await release();
    const data = new DataTransfer();
    cell(3, 3).dispatchEvent(clipboardEvent('copy', data));
    expect(data.getData('text/plain').trim().split(/\r?\n/)).toEqual(['8\t4\t12', '2\t6\t8']);
  });
});

describe('a pivot that cannot be, in development (#888, D2 and D5)', () => {
  let warn: MockInstance<typeof console.warn>;
  const said = (): string => warn.mock.calls.flat().join('\n');

  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockReturnValue(undefined);
  });
  afterEach(() => warn.mockRestore());

  it('says nothing of one that is drawn', async () => {
    await setUp();
    expect(said()).not.toContain('pivot');
  });

  it('warns of one that the grid refuses', async () => {
    await setUp((h) => h.parentId.set(() => undefined));
    expect(said()).toContain('wj-grid-pivot: "pivot" needs "wjGridRemotePivot" with "remote"');
  });

  it('warns of the id of a column that begins as those of a pivot', async () => {
    await setUp((h) =>
      h.columns.update((columns) => [...columns, { id: 'pivot:mine', header: 'Mine' }]),
    );
    expect(said()).toContain('pivot:mine');
    host.columns.update((columns) => [...columns]);
    await settle();
    expect(said().match(/pivot:mine/g)).toHaveLength(1);
  });
});
