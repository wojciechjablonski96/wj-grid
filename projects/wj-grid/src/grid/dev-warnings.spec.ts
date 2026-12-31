import { Signal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WJ_GRID_EN } from '../core/i18n/wj-grid-texts';
import type { RowKeys } from '../core/logic/grid-navigation';
import { resolveColumn } from '../core/logic/resolve-column';
import type { WjGridColumn } from '../core/angular/wj-grid-column';
import type { MockInstance } from 'vitest';
import type { WjGridColumnGroup } from '../core/angular/wj-grid-column-group';
import {
  DevWarningInputs,
  GROW_WITH_ROWS_LIMIT,
  MAX_ROWS_HEIGHT,
  columnGroupProblems,
  repeatedDescriptionProblems,
  showWhenProblems,
  splitKeptGroupProblems,
  warnInDevMode,
} from './dev-warnings';

/*
 * The dev-mode width warnings, each logged once per column and value. The other warnings are
 * asserted through the grid in the wj-grid*.spec.ts files.
 */

interface Row {
  name: string;
}

const NAME: WjGridColumn<Row> = {
  id: 'name',
  header: 'Name',
  field: 'name',
  resizable: true,
  maxWidth: 20,
};

function inputsWith(
  widths: Signal<Readonly<Record<string, number>>>,
  rowMinHeight?: (row: Row) => number,
  rows: readonly Row[] = [{ name: 'Ada' }, { name: 'Bo' }],
  growWithRows = false,
): DevWarningInputs<Row> {
  return {
    columns: signal([NAME]),
    dataColumns: signal([NAME]),
    columnGroups: signal([]),
    filters: signal({}),
    canAskBoth: signal(true),
    combinedFilter: signal(null),
    showFilterRow: signal(false),
    rowSelection: signal(undefined),
    selectOnClick: signal(false),
    cellSelection: signal(false),
    order: signal([]),
    widths,
    ariaLabel: signal('People'),
    ariaLabelledby: signal(undefined),
    initialState: signal(undefined),
    sectionKeys: signal<RowKeys>({ top: [], data: [0], bottom: [] }),
    resolved: signal([resolveColumn(NAME, 'en-US', WJ_GRID_EN.texts)]),
    alwaysShown: signal('name'),
    flashChanges: signal(false),
    parentId: signal<unknown>(undefined),
    lazyChildren: signal<unknown>(undefined),
    isTree: signal(false),
    hasRowDetails: signal(false),
    movesRows: signal(false),
    rowExchange: signal(undefined),
    exchangeGrids: signal([]),
    hasCellMenu: signal(false),
    fullWidthProblem: signal<'template' | 'tree' | null>(null),
    groupBy: signal<readonly string[]>([]),
    circularRows: signal<readonly unknown[]>([]),
    hasRowId: signal(true),
    groupRows: signal([]),
    host: document.createElement('div'),
    items: signal(rows),
    rowMinHeight: signal(rowMinHeight),
    baseRowHeight: signal(2.5),
    cardBelow: signal(undefined),
    growWithRows: signal(growWithRows),
    rowsHeight: signal(80),
  };
}

describe('warnInDevMode widths (ADR-0007)', () => {
  let warn: MockInstance<typeof console.warn>;

  /** The warnings logged so far that contain `fragment`. */
  function warnings(fragment: string): string[] {
    return warn.mock.calls
      .map(([message]) => String(message))
      .filter((message) => message.includes(fragment));
  }

  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => vi.restoreAllMocks());

  it('warns once that a width is not a positive number', () => {
    const widths = signal<Readonly<Record<string, number>>>({ name: 0 });
    TestBed.runInInjectionContext(() => warnInDevMode(inputsWith(widths)));
    TestBed.tick();
    widths.set({ name: 0 });
    TestBed.tick();

    expect(warnings('is not a positive number')).toEqual([
      'wj-grid: widths["name"] is not a positive number; it is ignored.',
    ]);
  });

  it('warns once that a width is outside its bounds', () => {
    const widths = signal<Readonly<Record<string, number>>>({ name: 9999 });
    TestBed.runInInjectionContext(() => warnInDevMode(inputsWith(widths)));
    TestBed.tick();
    widths.set({ name: 9999 });
    TestBed.tick();

    expect(warnings('outside its bounds')).toEqual([
      'wj-grid: column "name" has a width outside its bounds; it is clamped.',
    ]);
  });
});

describe('warnInDevMode showFilterRow (#273, D12)', () => {
  it('warns of a filter row while no column is filterable', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const inputs = { ...inputsWith(signal({})), showFilterRow: signal(true) };
    TestBed.runInInjectionContext(() => warnInDevMode(inputs));
    TestBed.tick();
    expect(warn.mock.calls.map(([message]) => String(message))).toEqual([
      'wj-grid: "showFilterRow" is on but no column is filterable; no row is shown.',
    ]);

    warn.mockClear();
    // A calculated one counts too (#886).
    const dataColumns = signal([NAME, { ...NAME, id: 'total', filterable: true }]);
    TestBed.runInInjectionContext(() => warnInDevMode({ ...inputs, dataColumns }));
    TestBed.tick();
    expect(warn).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});

describe('warnInDevMode duplicate row keys (#270)', () => {
  it('warns once per section of keys repeated within it, not of keys shared across sections', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const sectionKeys = signal<RowKeys>({ top: [-1], data: [-1, 1], bottom: [-1] });
    TestBed.runInInjectionContext(() => warnInDevMode({ ...inputsWith(signal({})), sectionKeys }));
    TestBed.tick();
    sectionKeys.set({ top: [-1], data: [1, 1], bottom: [-1, -1] });
    TestBed.tick();
    sectionKeys.set({ top: [-1], data: [2, 2], bottom: [-2, -2] });
    TestBed.tick();

    expect(warn.mock.calls.map(([message]) => String(message))).toEqual([
      'wj-grid: duplicate row keys in rows; set a unique rowId.',
      'wj-grid: duplicate row keys in pinnedBottomRows; set a unique rowId.',
    ]);
    vi.restoreAllMocks();
  });
});

describe('warnInDevMode rowMinHeight (#268, D2)', () => {
  it('warns once of the first row whose value is replaced by the row height', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const heights: Record<string, number> = { Ada: 4, Bo: 1 };
    const widths = signal<Readonly<Record<string, number>>>({});
    TestBed.runInInjectionContext(() =>
      warnInDevMode(inputsWith(widths, (row) => heights[row.name])),
    );
    TestBed.tick();

    expect(warn.mock.calls.map(([message]) => String(message))).toEqual([
      'wj-grid: rowMinHeight gives 1 for row 1, not a number of rem at least the row height ' +
        'of the density (2.5); the row takes the row height.',
    ]);
    vi.restoreAllMocks();
  });
});

describe('warnInDevMode growWithRows (#268, D9)', () => {
  const warningsFor = (count: number, grow: boolean): string[] => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const rows = Array.from({ length: count }, (_, index) => ({ name: `${index}` }));
    const widths = signal<Readonly<Record<string, number>>>({});
    TestBed.runInInjectionContext(() => warnInDevMode(inputsWith(widths, undefined, rows, grow)));
    TestBed.tick();
    const messages = warn.mock.calls.map(([message]) => String(message));
    vi.restoreAllMocks();
    return messages;
  };

  it('warns once of a grid that grows with more rows than the limit', () => {
    expect(warningsFor(GROW_WITH_ROWS_LIMIT + 1, true)).toEqual([
      `wj-grid: growWithRows draws all ${GROW_WITH_ROWS_LIMIT + 1} rows; above ` +
        `${GROW_WITH_ROWS_LIMIT} the first paint slows down, so give the grid a height and let ` +
        'it scroll instead.',
    ]);
  });

  it('stays quiet at the limit, and for a grid that scrolls', () => {
    expect(warningsFor(GROW_WITH_ROWS_LIMIT, true)).toEqual([]);
    expect(warningsFor(GROW_WITH_ROWS_LIMIT + 1, false)).toEqual([]);
  });
});

describe('warnInDevMode height of the rows (#714)', () => {
  const warningsFor = (height: number): string[] => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const inputs = { ...inputsWith(signal({})), rowsHeight: signal(height) };
    TestBed.runInInjectionContext(() => warnInDevMode(inputs));
    TestBed.tick();
    const messages = warn.mock.calls.map(([message]) => String(message));
    vi.restoreAllMocks();
    return messages;
  };

  it('warns of rows higher in all than a browser can lay out', () => {
    expect(warningsFor(MAX_ROWS_HEIGHT + 1)).toEqual([
      'wj-grid: the 2 rows are higher in all than a browser can lay out, so the last ones ' +
        'cannot be reached; show them in pages.',
    ]);
  });

  it('stays quiet at the limit', () => {
    expect(warningsFor(MAX_ROWS_HEIGHT)).toEqual([]);
  });
});

describe('columnGroupProblems (#264)', () => {
  const PHONE: WjGridColumn<Row> = { id: 'phone', header: 'Phone', columnGroup: 'contact' };
  const CONTACT: WjGridColumnGroup = { id: 'contact', header: 'Contact' };

  function keys(columns: WjGridColumn<Row>[], groups: WjGridColumnGroup[]): string[] {
    return columnGroupProblems(columns, groups).map((problem) => problem.key);
  }

  it('finds nothing in well-formed groups', () => {
    const people = { id: 'people', header: 'People' };

    expect(keys([NAME, PHONE], [people, { ...CONTACT, parent: 'people' }])).toEqual([]);
  });

  it('warns of a repeated group id', () => {
    expect(keys([PHONE], [CONTACT, CONTACT])).toEqual(['group-duplicate:contact']);
  });

  it('warns of a column naming an unknown group', () => {
    expect(keys([{ ...NAME, columnGroup: 'nowhere' }], [])).toEqual(['group-unknown:name']);
  });

  it('warns of a parent naming an unknown group', () => {
    expect(keys([PHONE], [{ ...CONTACT, parent: 'nowhere' }])).toEqual(['group-parent:contact']);
  });

  it('warns of a cycle of parents once, naming its groups', () => {
    const problems = columnGroupProblems(
      [PHONE],
      [
        { ...CONTACT, parent: 'a' },
        { id: 'a', header: 'A', parent: 'b' },
        { id: 'b', header: 'B', parent: 'a' },
      ],
    );

    expect(problems.map((problem) => problem.key)).toEqual(['group-cycle:a']);
    expect(problems[0].message).toContain('"a", "b"');
  });

  it('warns of a group that is its own parent', () => {
    expect(keys([PHONE], [{ ...CONTACT, parent: 'contact' }])).toEqual(['group-cycle:contact']);
  });

  it('warns of a group with no column in it or under it', () => {
    expect(keys([NAME], [CONTACT])).toEqual(['group-empty:contact']);
  });

  it('logs each problem once through warnInDevMode', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const groups = signal<readonly WjGridColumnGroup[]>([CONTACT, CONTACT]);
    TestBed.runInInjectionContext(() =>
      warnInDevMode({ ...inputsWith(signal({})), columnGroups: groups }),
    );
    TestBed.tick();
    groups.set([CONTACT, CONTACT]);
    TestBed.tick();

    const logged = warn.mock.calls.filter(([message]) => String(message).includes('twice'));
    expect(logged).toHaveLength(1);
    vi.restoreAllMocks();
  });
});

describe('splitKeptGroupProblems (#447)', () => {
  const column = (id: string, columnGroup?: string): WjGridColumn<Row> => ({
    id,
    header: id,
    columnGroup,
  });
  const kept: WjGridColumnGroup = { id: 'kept', header: 'Kept', keepTogether: true };

  function keys(columns: WjGridColumn<Row>[], groups: WjGridColumnGroup[]): string[] {
    return splitKeptGroupProblems(columns, groups).map((problem) => problem.key);
  }

  it('warns of a kept group the declared columns split', () => {
    const columns = [column('a', 'kept'), column('b'), column('c', 'kept')];

    expect(keys(columns, [kept])).toEqual(['kept-group-split:kept']);
  });

  it('finds nothing when the kept group is declared in one run', () => {
    const columns = [column('a', 'kept'), column('c', 'kept'), column('b')];

    expect(keys(columns, [kept])).toEqual([]);
  });

  it('finds nothing for a split group that is not kept together', () => {
    const columns = [column('a', 'plain'), column('b'), column('c', 'plain')];

    expect(keys(columns, [{ id: 'plain', header: 'Plain' }])).toEqual([]);
  });

  it('takes the first of a repeated group id', () => {
    const columns = [column('a', 'kept'), column('b'), column('c', 'kept')];

    expect(keys(columns, [{ ...kept, keepTogether: false }, kept])).toEqual([]);
  });
});

describe('showWhenProblems (#264, PR 2)', () => {
  const SHIFT: WjGridColumnGroup = { id: 'shift', header: 'Shift' };

  function shift(id: string, showWhen?: 'open' | 'closed' | 'always'): WjGridColumn<Row> {
    return { id, header: id, columnGroup: 'shift', showWhen };
  }

  function keys(columns: WjGridColumn<Row>[], alwaysShown?: string): string[] {
    return showWhenProblems(columns, alwaysShown, [SHIFT]).map((problem) => problem.key);
  }

  it('finds nothing in a group that shows a column in both states', () => {
    expect(keys([shift('start', 'open'), shift('break'), shift('hours', 'closed')])).toEqual([]);
    expect(keys([shift('start', 'open'), shift('hours', 'closed')])).toEqual([]);
  });

  it('warns of a showWhen on the always-shown column', () => {
    expect(keys([shift('start', 'open'), shift('break')], 'start')).toEqual([
      'show-when-always-shown:start',
    ]);
  });

  it('warns of a group that would show no column in one state', () => {
    const problems = showWhenProblems([shift('start', 'open'), shift('end', 'open')], undefined, [
      SHIFT,
    ]);

    expect(problems.map((problem) => problem.key)).toEqual(['show-when-empty:shift']);
    expect(problems[0].message).toContain('when closed');
  });

  it('counts the always-shown column as shown in both states', () => {
    expect(keys([shift('name'), shift('start', 'open')], 'name')).toEqual([]);
  });

  it('warns of a group that would show no child group in one state (#888, D8)', () => {
    const problems = showWhenProblems([shift('start')], undefined, [
      { id: 'day', header: 'Day' },
      { ...SHIFT, parent: 'day', showWhen: 'open' },
    ]);

    expect(problems.map((problem) => problem.key)).toEqual(['show-when-empty:day']);
    expect(problems[0].message).toContain('when closed');
  });

  it('warns of a showWhen on a group without a parent (#888, D8)', () => {
    const groups: WjGridColumnGroup[] = [
      { ...SHIFT, showWhen: 'open' },
      { id: 'other', header: 'Other', showWhen: 'always' },
    ];

    expect(showWhenProblems([shift('start')], undefined, groups).map(({ key }) => key)).toEqual([
      'show-when-no-parent:shift',
    ]);
  });
});

describe('repeatedDescriptionProblems (#451, D4)', () => {
  it('warns of a column or a group whose description repeats its header', () => {
    const columns: WjGridColumn<Row>[] = [
      { id: 'name', header: 'Name', headerDescription: ' Name ' },
      { id: 'role', header: 'Role', headerDescription: 'What they do' },
      { id: 'note', header: 'Note', headerDescription: '' },
    ];
    const groups: WjGridColumnGroup[] = [{ id: 'who', header: 'Who', headerDescription: 'Who' }];

    expect(repeatedDescriptionProblems(columns, groups)).toEqual([
      {
        key: 'description:column:name',
        message:
          'wj-grid: column "name" has a headerDescription equal to its header; it is ignored.',
      },
      {
        key: 'description:group:who',
        message: 'wj-grid: group "who" has a headerDescription equal to its header; it is ignored.',
      },
    ]);
  });
});

describe('warnInDevMode cardBelow (#328, D1)', () => {
  afterEach(() => vi.restoreAllMocks());

  /** The `cardBelow` warnings logged for `value`. */
  function warningsFor(value: number | undefined): string[] {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const inputs = { ...inputsWith(signal({})), cardBelow: signal(value) };
    TestBed.runInInjectionContext(() => warnInDevMode(inputs));
    TestBed.tick();
    return warn.mock.calls.map(([message]) => String(message));
  }

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])('warns of %s', (value) => {
    expect(warningsFor(value)).toEqual([
      'wj-grid: cardBelow must be a positive number of rem; the card layout is off.',
    ]);
  });

  it.each([undefined, 40])('accepts %s', (value) => {
    expect(warningsFor(value)).toEqual([]);
  });
});

describe('warnInDevMode parentId (#286)', () => {
  it('warns of what keeps the rows from being a tree', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const inputs = {
      ...inputsWith(signal({})),
      parentId: signal(() => null),
      hasRowId: signal(false),
      isTree: signal(false),
      hasRowDetails: signal(false),
      groupBy: signal(['ward']),
      circularRows: signal<readonly unknown[]>([]),
    };
    TestBed.runInInjectionContext(() => warnInDevMode(inputs));
    TestBed.tick();
    // The list is grouped until there is a tree.
    expect(warn).toHaveBeenCalledTimes(1);
    inputs.isTree.set(true);
    inputs.circularRows.set([7]);
    TestBed.tick();
    expect(warn.mock.calls.map(([message]) => String(message))).toEqual([
      expect.stringContaining('"parentId" needs "rowId"'),
      expect.stringContaining('"groupBy" does nothing with "parentId"'),
      expect.stringContaining('the row "7" is below itself'),
    ]);
    vi.restoreAllMocks();
  });
});

describe('warnInDevMode wjGridRowDetail (#287, D10)', () => {
  it.each([
    ['without `rowId`', { hasRowId: signal(false) }, '"wjGridRowDetail" needs "rowId"'],
    ['in a tree', { parentId: signal(() => null) }, 'does nothing with "parentId"'],
  ])('warns %s', (_, inputs, message) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const all = { ...inputsWith(signal({})), hasRowDetails: signal(true), ...inputs };
    TestBed.runInInjectionContext(() => warnInDevMode(all));
    TestBed.tick();
    expect(warn.mock.calls.map(([text]) => String(text))).toEqual([
      expect.stringContaining(message),
    ]);
    vi.restoreAllMocks();
  });
});

describe('warnInDevMode lazyChildren (#286)', () => {
  it('warns that it needs `parentId`', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const inputs = { ...inputsWith(signal({})), lazyChildren: signal({}) };
    TestBed.runInInjectionContext(() => warnInDevMode(inputs));
    TestBed.tick();
    expect(warn.mock.calls.map(([message]) => String(message))).toEqual([
      expect.stringContaining('"lazyChildren" needs "parentId"'),
    ]);
    vi.restoreAllMocks();
  });
});

describe('warnInDevMode flashChanges (#284, D1)', () => {
  it('warns that it needs `rowId`', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const inputs = {
      ...inputsWith(signal({})),
      flashChanges: signal(true),
      hasRowId: signal(false),
    };
    TestBed.runInInjectionContext(() => warnInDevMode(inputs));
    TestBed.tick();
    expect(warn.mock.calls.map(([message]) => String(message))).toEqual([
      expect.stringContaining('"flashChanges" needs "rowId"'),
    ]);
    vi.restoreAllMocks();
  });
});
