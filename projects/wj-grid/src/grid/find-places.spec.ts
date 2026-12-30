import type { ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { WjGrid } from '@wojciechjablonski/grid-angular';
import type { FindPort, FindRow } from '../core/contracts/find-port';
import { gridPortsOf } from '../core/services/grid-ports';
import { type Patient, patients, showPatients } from './testing/find-host';
import { cell, gridElement, settle } from './testing/grid-dom';
import { askGroups, serve, showGroups } from './testing/group-server';

/* What `wj-grid-find` gets of a real grid, and where it goes in it (#882, D3 to D7). */

const names = (find: FindPort): string[] => find.rows().map(({ row }) => (row as Patient).name);
const columnIds = (find: FindPort): string[] => find.columns().map(({ id }) => id);
const rowNamed = (find: FindPort, name: string): FindRow =>
  find.rows().find(({ row }) => (row as Patient).name === name)!;
/** The port of the grid that `group-server.ts` shows. */
function findOf(fixture: ComponentFixture<unknown>): FindPort {
  const grid = fixture.debugElement.query(By.directive(WjGrid));
  return gridPortsOf(grid.componentInstance as object)!.find;
}
/** The active cell of the grid, which has not the DOM focus. */
const activeCell = (): HTMLElement =>
  gridElement().querySelector<HTMLElement>('[data-wj-grid-cell][tabindex="0"]')!;
const activeRow = (): string => activeCell().closest('[role="row"]')!.textContent;
const isInView = (element: HTMLElement): boolean => {
  const [box, view] = [element, gridElement()].map((shown) => shown.getBoundingClientRect());
  return box.top >= view.top - 1 && box.bottom <= view.bottom + 1;
};

const person = (id: number, name: string, parentId: number | null = null): Patient => ({
  id,
  name,
  ward: 'East',
  notes: '',
  parentId,
});
/** Anna > (Bruno > Carla, Dario), Elena. */
const FAMILY: readonly Patient[] = [
  person(1, 'Anna'),
  person(2, 'Bruno', 1),
  person(3, 'Carla', 2),
  person(4, 'Dario', 1),
  person(5, 'Elena'),
];

describe('the rows to look in (#882, D3)', () => {
  it('are those of every page, the pinned ones around them', async () => {
    const { find } = await showPatients((h) => {
      h.paginator.set('pages');
      h.top.set([person(0, 'First')]);
      h.bottom.set([person(1, 'Last')]);
    });
    expect(names(find)).toEqual(['First', 'P0', 'P1', 'P2', 'P3', 'P4', 'P5', 'Last']);
    expect(find.rows().map(({ section }) => section)).toEqual([
      'top',
      ...Array.from({ length: 6 }, () => 'data'),
      'bottom',
    ]);
  });

  it('are those of closed groups too, in the order of the groups', async () => {
    const { find } = await showPatients((h) => h.groupBy.set(['ward']));
    expect(names(find)).toEqual(['P0', 'P2', 'P4', 'P1', 'P3', 'P5']);
  });

  it('are those of a closed tree too', async () => {
    const { find } = await showPatients((h) => {
      h.isTree.set(true);
      h.rows.set(FAMILY);
    });
    expect(names(find)).toEqual(['Anna', 'Bruno', 'Carla', 'Dario', 'Elena']);
    expect(find.hasMoreRows()).toBe(false);
  });

  it('are the ones a filter leaves, and those of a tree shown for them', async () => {
    const { host, find } = await showPatients((h) => {
      h.isTree.set(true);
      h.rows.set(FAMILY.map((row) => ({ ...row, ward: row.name === 'Carla' ? 'West' : 'East' })));
      h.filters.set({ ward: { conditions: [{ operator: 'contains', value: 'West' }] } });
    });
    expect(names(find)).toEqual(['Anna', 'Bruno', 'Carla']);
    host.isTree.set(false);
    await settle();
    expect(names(find)).toEqual(['Carla']);
  });

  it('leave out what is under a row still to load, and say that there may be more', async () => {
    const { host, find } = await showPatients((h) => {
      h.isTree.set(true);
      h.isLazy.set(true);
      h.rows.set(FAMILY.map((row) => ({ ...row, hasMore: row.name === 'Bruno' })));
    });
    expect(names(find)).toEqual(['Anna', 'Bruno', 'Dario', 'Elena']);
    expect(find.hasMoreRows()).toBe(true);
    host.rows.set(FAMILY);
    await settle();
    expect(names(find)).toEqual(['Anna', 'Bruno', 'Carla', 'Dario', 'Elena']);
    expect(find.hasMoreRows()).toBe(false);
  });

  it('are none, the pinned ones neither, without data rows or with an error', async () => {
    const { host, find } = await showPatients((h) => {
      h.top.set([person(0, 'First')]);
      h.rows.set([]);
    });
    expect(find.rows()).toEqual([]);
    host.rows.set(patients(2));
    await settle();
    expect(names(find)).toEqual(['First', 'P0', 'P1']);
    host.error.set(true);
    await settle();
    expect(find.rows()).toEqual([]);
  });

  it('of a server are those here, also in a group closed again', async () => {
    const { host, fixture } = await showGroups();
    const find = findOf(fixture);
    expect(find.rows()).toEqual([]);
    expect(find.hasMoreRows()).toBe(true);
    host.openRowGroups.set({ '[["country","Italy"]]': true });
    await settle();
    await serve(host);
    const here = find.rows().length;
    expect(here).toBeGreaterThan(0);
    host.openRowGroups.set({});
    await settle();
    expect(find.rows()).toHaveLength(here);
  });
});

describe('the columns to look in (#882, D3, D4)', () => {
  it('are the shown ones, with the place that the app gave them', async () => {
    const { host, find } = await showPatients();
    expect(columnIds(find)).toEqual(['ward', 'name', 'notes']);
    host.visibility.set({ ward: false });
    await settle();
    expect(find.columns().map(({ id, place }) => [id, place])).toEqual([
      ['name', 1],
      ['notes', 2],
    ]);
    expect(find.columns().map(({ namesRow }) => namesRow)).toEqual([true, false]);
    expect(find.columns()[0].text(patients(1)[0])).toBe('P0');
  });

  it('are without the numbers of the rows (#883)', async () => {
    const { find } = await showPatients((h) => {
      h.columns.update((columns) => [{ id: 'number', header: 'Row', rowNumber: true }, ...columns]);
    });
    expect(columnIds(find)).toEqual(['ward', 'name', 'notes']);
  });

  it('of a card start with its title', async () => {
    const { find } = await showPatients((h) => h.cards.set(true));
    expect(columnIds(find)).toEqual(['name', 'ward', 'notes']);
    expect(find.isCardWhole()).toBe(false);
  });

  it('leave out the cells under one that spans, and full-width rows', async () => {
    const { find } = await showPatients((h) => {
      h.columns.update(([ward, ...others]) => [
        { ...ward, spanColumns: (row: Patient) => (row.name === 'P0' ? ['name'] : []) },
        ...others,
      ]);
      h.isFullWidth.set((row) => row.name === 'P1');
      h.top.set(patients(1));
    });
    const covered = (name: string): string[] =>
      columnIds(find).filter(find.coverOf(rowNamed(find, name)));
    expect(find.rows()[0].section).toBe('top');
    expect(covered('P0')).toEqual(['name']);
    const [, data] = find.rows();
    expect(columnIds(find).filter(find.coverOf(data))).toEqual(['name']);
    expect(covered('P1')).toEqual(['ward', 'name', 'notes']);
    expect(covered('P2')).toEqual([]);
  });
});

describe('what is drawn (#882, D10)', () => {
  const texts = (find: FindPort): string[] =>
    find.drawn().map((value) => {
      const element = value.element()!;
      expect(gridElement().contains(element)).toBe(true);
      return `${value.row} ${value.columnId} ${element.textContent.trim()}`;
    });

  it('has the cells of the page, with the places of their rows', async () => {
    const { find } = await showPatients((h) => {
      h.paginator.set('pages');
      h.pageIndex.set(1);
      h.top.set([person(4, 'First')]);
      h.visibility.set({ notes: false });
    });
    expect(texts(find)).toEqual([
      '0 ward East',
      '0 name First',
      '5 ward East',
      '5 name P4',
      '6 ward West',
      '6 name P5',
    ]);
  });

  it('has the lines of a card, or the card that the app draws', async () => {
    const { host, find } = await showPatients((h) => {
      h.cards.set(true);
      h.rows.set(patients(1));
    });
    expect(texts(find)).toEqual(['0 ward East', '0 name P0', '0 notes note 0']);
    host.hasCardTemplate.set(true);
    await settle();
    expect(find.isCardWhole()).toBe(true);
    expect(texts(find)).toEqual(['0 null P0']);
  });
});

describe('where to start from (#882, D6)', () => {
  it('is the very first row while nothing is scrolled past', async () => {
    const { host, find } = await showPatients((h) => {
      h.rows.set(patients(100));
      h.top.set([person(0, 'First')]);
    });
    expect(find.firstInView()).toBe(0);
    gridElement().scrollTop = 1000;
    await settle();
    const first = find.rows()[find.firstInView()];
    expect(first.section).toBe('data');
    expect(first.key).toBeGreaterThan(5);
    host.paginator.set('pages');
    host.pageIndex.set(2);
    gridElement().scrollTop = 0;
    await settle();
    expect(find.rows()[find.firstInView()].key).toBe(8);
  });

  it('is the first row of a closed group in view', async () => {
    const { find } = await showPatients((h) => {
      h.rows.set(patients(60).map((row) => ({ ...row, ward: `W${10 + (row.id % 30)}` })));
      h.groupBy.set(['ward']);
      h.height.set(10);
    });
    gridElement().scrollTop = 600;
    await settle();
    const first = find.rows()[find.firstInView()].row as Patient;
    expect(Number(first.ward.slice(1))).toBeGreaterThan(14);
    expect(first.id).toBe(Number(first.ward.slice(1)) - 10);
  });

  it('is that of the page, in a grid as tall as its rows', async () => {
    const { find } = await showPatients((h) => {
      h.growWithRows.set(true);
      h.rows.set(patients(100));
    });
    expect(find.firstInView()).toBe(0);
    cell(52, 0).scrollIntoView({ block: 'start' });
    await settle();
    expect(find.firstInView()).toBeGreaterThan(40);
    expect(find.firstInView()).toBeLessThanOrEqual(51);
    window.scrollTo(0, 0);
  });
});

describe('going to a match (#882, D7)', () => {
  it.each(['pages', 'loadMore'] as const)('shows a row of another page: %s', async (mode) => {
    const { host, find } = await showPatients((h) => {
      h.paginator.set(mode);
      h.rows.set(patients(20));
    });
    expect(find.show(rowNamed(find, 'P17'), 'name')).toBe(true);
    await settle();
    expect(activeRow()).toContain('P17');
    expect(isInView(activeCell())).toBe(true);
    expect(find.show(rowNamed(find, 'P1'), 'notes')).toBe(true);
    await settle();
    expect(activeCell().textContent).toContain('note 1');
    expect(isInView(activeCell())).toBe(true);
    // Batches are only added.
    expect(host.pageIndex()).toBe(mode === 'pages' ? 0 : 4);
  });

  it('opens the groups around it in one write, wherever the grid is scrolled', async () => {
    const { host, find } = await showPatients((h) => {
      h.rows.set(patients(60).map((row) => ({ ...row, notes: `N${row.id % 20}` })));
      h.columns.update((columns) => columns.map((column) => ({ ...column, groupable: true })));
      h.groupBy.set(['notes', 'ward']);
      h.height.set(10);
    });
    gridElement().scrollTop = 500;
    await settle();
    host.states.length = 0;
    expect(find.show(rowNamed(find, 'P23'), 'name')).toBe(true);
    await settle();
    expect(host.states).toHaveLength(1);
    expect(Object.keys(host.openRowGroups())).toHaveLength(2);
    expect(activeRow()).toContain('P23');
    expect(isInView(activeCell())).toBe(true);
  });

  it('opens the rows of a tree around it, without a change of the state', async () => {
    const { host, find } = await showPatients((h) => {
      h.isTree.set(true);
      h.rows.set(FAMILY);
    });
    host.states.length = 0;
    expect(find.show(rowNamed(find, 'Carla'), 'name')).toBe(true);
    await settle();
    expect(activeRow()).toContain('Carla');
    expect(host.openRows()).toEqual({ 1: true, 2: true });
    expect(host.states).toEqual([]);
  });

  it('opens again what the user closed in a filtered tree', async () => {
    const { host, find } = await showPatients((h) => {
      h.isTree.set(true);
      h.rows.set(FAMILY);
      h.filters.set({ ward: { conditions: [{ operator: 'contains', value: 'East' }] } });
    });
    find.show(rowNamed(find, 'Anna'), 'name');
    await settle();
    gridElement().querySelector<HTMLElement>('button.tree-toggle')!.click();
    await settle();
    expect(gridElement().textContent).not.toContain('Carla');
    expect(find.show(rowNamed(find, 'Carla'), 'name')).toBe(true);
    await settle();
    expect(activeRow()).toContain('Carla');
    expect(host.openRows()).toEqual({});
  });

  it('tells a pinned row from the data row with its key', async () => {
    const { find } = await showPatients((h) => {
      h.rows.set(patients(50));
      h.bottom.set([person(3, 'Total')]);
    });
    expect(find.show(rowNamed(find, 'Total'), 'name')).toBe(true);
    await settle();
    expect(activeRow()).toContain('Total');
    expect(find.show(rowNamed(find, 'P3'), 'name')).toBe(true);
    await settle();
    expect(activeRow()).toContain('P3');
  });

  it('brings a column out of view into it', async () => {
    const { find } = await showPatients((h) => {
      h.width.set(20);
      h.columns.update((columns) => columns.map((column) => ({ ...column, width: 15 })));
    });
    expect(find.show(rowNamed(find, 'P2'), 'notes')).toBe(true);
    await settle();
    expect(activeCell().textContent).toContain('note 2');
    expect(gridElement().scrollLeft).toBeGreaterThan(0);
  });

  it('shows a value low in a card taller than the grid', async () => {
    const { find } = await showPatients((h) => {
      h.cards.set(true);
      h.width.set(20);
      h.height.set(10);
      const long = 'many words that wrap '.repeat(30);
      h.rows.set(patients(3).map((row) => ({ ...row, ward: long })));
    });
    expect(find.show(rowNamed(find, 'P1'), 'notes')).toBe(true);
    await settle();
    const value = activeCell().querySelector<HTMLElement>('[data-wj-grid-value="notes"]')!;
    expect(value.textContent).toContain('note 1');
    expect(isInView(value)).toBe(true);
  });

  it('goes to a card that the app draws', async () => {
    const { find } = await showPatients((h) => {
      h.cards.set(true);
      h.hasCardTemplate.set(true);
      h.rows.set(patients(30));
    });
    expect(find.show(rowNamed(find, 'P20'), null)).toBe(true);
    await settle();
    expect(activeCell().textContent).toContain('P20');
  });

  it('goes on after the app writes the page back', async () => {
    const { host, find } = await showPatients((h) => {
      h.paginator.set('pages');
      h.rows.set(patients(20));
    });
    find.show(rowNamed(find, 'P17'), 'name');
    await settle();
    expect(activeRow()).toContain('P17');
    host.pageIndex.set(0);
    await settle();
    expect(gridElement().textContent).not.toContain('P17');
    expect(find.show(rowNamed(find, 'P3'), 'name')).toBe(true);
    await settle();
    expect(activeRow()).toContain('P3');
  });

  it('leaves the DOM focus where it is', async () => {
    const { find } = await showPatients();
    const field = document.createElement('input');
    document.body.append(field);
    onTestFinished(() => field.remove());
    field.focus();
    find.show(rowNamed(find, 'P4'), 'name');
    await settle();
    expect(document.activeElement).toBe(field);
  });

  it('goes nowhere when the row, the column or the grid is not there', async () => {
    const { host, find } = await showPatients();
    const gone = rowNamed(find, 'P4');
    const first = activeCell();
    host.rows.set(patients(3));
    await settle();
    expect(find.show(gone, 'name')).toBe(false);
    expect(find.show(rowNamed(find, 'P1'), 'other')).toBe(false);
    await settle();
    expect(activeCell()).toBe(first);
  });

  it('asks a server for no rows', async () => {
    const { host, fixture } = await askGroups();
    await serve(host);
    host.openRowGroups.set({ '[["country","Spain"]]': true });
    await settle();
    await serve(host);
    host.openRowGroups.set({});
    await settle();
    const asked = host.calls.length;
    const find = findOf(fixture);
    const [row] = find.rows();
    expect(find.show(row, 'id')).toBe(true);
    await settle();
    expect(host.calls).toHaveLength(asked);
    expect(activeCell().textContent).toContain(String(row.key));
  });
});

describe('the other things the grid tells (#882)', () => {
  it('has one place, free again when it is left', async () => {
    const { find } = await showPatients();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const onGone = vi.fn();
    const leave = find.bind(onGone)!;
    expect(find.bind(onGone)).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('wj-grid-find'));
    leave();
    expect(find.bind(onGone)).not.toBeNull();
  });

  it('names a row with its header', async () => {
    const { find } = await showPatients();
    expect(find.nameOf(rowNamed(find, 'P2'))).toBe('P2');
  });

  /** A finger on the first row, which a grid remembers. */
  const touch = () =>
    cell(2, 0).dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }),
    );

  it('does not paint on a text that a finger cannot select', async () => {
    const { host, find } = await showPatients();
    touch();
    await settle();
    expect(find.canPaintText()).toBe(true);
    host.hasCellMenu.set(true);
    await settle();
    expect(find.canPaintText()).toBe(false);
  });

  it('does not paint on cards that a finger moves', async () => {
    const { find } = await showPatients((h) => {
      h.cards.set(true);
      h.moveRows.set(true);
      h.columns.update(([ward, name, notes]) => [ward, { ...name, rowHandle: true }, notes]);
    });
    expect(find.canPaintText()).toBe(true);
    touch();
    await settle();
    expect(find.canPaintText()).toBe(false);
  });
});
