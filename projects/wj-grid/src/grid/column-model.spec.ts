import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGridIntl } from '../core/angular/wj-grid-intl';
import type { WjGridColumn } from '../core/angular/wj-grid-column';
import type { WjGridPin } from '../core/model/wj-grid-column-base';
import type { WjGridColumnGroup } from '../core/angular/wj-grid-column-group';
import { columnDraft } from '../core/logic/width-draft';
import { ColumnModel } from './column-model';

interface Row {
  name: string;
}

const NAME: WjGridColumn<Row> = { id: 'name', header: 'Name', resizable: true, sortable: true };
const CITY: WjGridColumn<Row> = { id: 'city', header: 'City', hideable: true, resizable: true };
const NOTE: WjGridColumn<Row> = { id: 'note', header: 'Note', hideBelow: 40 };

function setUp(columns: WjGridColumn<Row>[] = [NAME, CITY, NOTE]) {
  const order = signal<readonly string[]>([]);
  const visibility = signal<Readonly<Record<string, boolean>>>({});
  const pinning = signal<Readonly<Record<string, WjGridPin>>>({});
  const widths = signal<Readonly<Record<string, number>>>({});
  const openColumnGroups = signal<Readonly<Record<string, boolean>>>({});
  const hostWidth = signal(0);
  const contentWidth = signal(0);
  const columnGroups = signal<readonly WjGridColumnGroup[]>([]);
  const model = new ColumnModel<Row>(
    {
      columns: signal(columns),
      columnGroups,
      reorderColumns: signal(true),
      pinColumns: signal(true),
      hostWidth,
      contentWidth,
      rootFontSize: signal(16),
      intl: TestBed.inject(WjGridIntl),
      rowNumberWidth: signal(4),
    },
    { order, visibility, pinning, widths, openColumnGroups },
  );
  const shownIds = () => model.resolved().map((column) => column.id);
  return {
    model,
    order,
    visibility,
    pinning,
    widths,
    openColumnGroups,
    hostWidth,
    contentWidth,
    columnGroups,
    shownIds,
  };
}

describe('ColumnModel', () => {
  describe('shown columns', () => {
    it('shows every column until the grid is measured, then hides below hideBelow', () => {
      const { model, hostWidth, shownIds } = setUp();
      expect(model.widthRem()).toBe(Infinity);
      expect(shownIds()).toEqual(['name', 'city', 'note']);

      hostWidth.set(320);

      expect(model.widthRem()).toBe(20);
      expect(shownIds()).toEqual(['name', 'city']);
    });

    it('a resize that crosses no hideBelow does not resolve the columns again', () => {
      const { model, hostWidth } = setUp();
      hostWidth.set(320);
      const before = model.resolved();

      hostWidth.set(400);

      expect(model.resolved()).toBe(before);
    });

    it('never hides the row header, else the first declared column', () => {
      const { model, visibility, shownIds } = setUp([{ ...CITY }, NAME]);
      expect(model.alwaysShown()).toBe('city');

      visibility.set({ city: false });

      expect(shownIds()).toEqual(['city', 'name']);
    });
  });

  describe('solved widths (#264, D1)', () => {
    it('keeps the browser flex until measured, then fixes each column at its solved width', () => {
      const { model, hostWidth, contentWidth } = setUp();
      expect(model.layout().get('name')?.flex).toBe('1 1 0');

      hostWidth.set(960);
      contentWidth.set(960);

      expect(model.solvedWidths()).toEqual([20, 20, 20]);
      expect(model.layout().get('name')).toEqual(
        expect.objectContaining({ flex: '0 0 20rem', minWidth: null, maxWidth: null }),
      );
    });

    it('fixes a resized column at its width and shares the rest', () => {
      const { model, hostWidth, contentWidth, widths } = setUp();
      widths.set({ name: 12 });
      hostWidth.set(960);
      contentWidth.set(960);

      expect(model.solvedWidths()).toEqual([12, 24, 24]);
    });
  });

  describe('header plan (#264)', () => {
    const PLACE: WjGridColumnGroup = { id: 'place', header: 'Place' };
    const GROUPED = [NAME, { ...CITY, columnGroup: 'place' }, { ...NOTE, columnGroup: 'place' }];

    it('has the leaf row alone without groups, and until the grid is measured', () => {
      const { model, columnGroups, contentWidth } = setUp(GROUPED);
      expect(model.headerPlan().rowCount).toBe(1);

      columnGroups.set([PLACE]);
      expect(model.headerPlan().rowCount).toBe(1);

      contentWidth.set(1280);
      expect(model.headerPlan().rowCount).toBe(2);
    });

    it('spans the shown columns of each group, split at a pin side', () => {
      const { model, columnGroups, contentWidth, hostWidth, pinning } = setUp(GROUPED);
      columnGroups.set([PLACE]);
      contentWidth.set(1280);
      hostWidth.set(1280);
      pinning.set({ note: 'start' });

      expect(model.headerPlan().groupRows[0].map((item) => [item.kind, item.side])).toEqual([
        ['group', 'start'],
        ['spacer', 'none'],
        ['group', 'none'],
      ]);
    });

    it('keeps the first of repeated group ids', () => {
      const { model, columnGroups, contentWidth } = setUp(GROUPED);
      columnGroups.set([PLACE, { id: 'place', header: 'Other' }]);
      contentWidth.set(1280);

      const cell = model.headerPlan().groupRows[0][1];
      expect(cell.kind === 'group' && cell.header).toBe('Place');
    });

    it('stops at the plan when a resize moves no group cell', () => {
      const { model, columnGroups, contentWidth } = setUp(GROUPED);
      columnGroups.set([PLACE]);
      contentWidth.set(1280);
      const before = model.headerPlan();

      contentWidth.set(1000);

      expect(model.headerPlan()).toBe(before);
    });
  });

  describe('commands', () => {
    it('move, setVisible and pin write the models', () => {
      const { model, order, visibility, pinning, shownIds } = setUp();

      model.move(['note', 'name', 'city']);
      model.setVisible('city', false);
      model.pin('name', 'end');

      expect(order()).toEqual(['note', 'name', 'city']);
      expect(visibility()).toEqual({ city: false });
      expect(pinning()).toEqual({ name: 'end' });
      expect(shownIds()).toEqual(['note', 'name']);
    });

    it('setVisibleMany writes several columns at once, and none writes nothing (#450)', () => {
      const { model, visibility } = setUp();
      model.setVisible('note', false);

      model.setVisibleMany(['city', 'name'], false);
      const written = visibility();
      model.setVisibleMany([], true);

      expect(written).toEqual({ note: false, city: false, name: false });
      expect(visibility()).toBe(written);
    });

    it('pinMany writes one side for several columns, keeping the other entries (#449)', () => {
      const { model, pinning } = setUp();
      model.pin('note', 'start');
      model.pinMany(['name', 'city'], 'end');

      expect(pinning()).toEqual({ note: 'start', name: 'end', city: 'end' });
    });

    it('resize writes the width; resetWidth removes it, and writes nothing without an entry', () => {
      const { model, widths } = setUp();
      model.resize('name', 12);
      expect(widths()).toEqual({ name: 12 });

      model.resetWidth('name');
      const empty = widths();
      model.resetWidth('name');

      expect(empty).toEqual({});
      expect(widths()).toBe(empty);
    });

    it('resizeMany and resetWidths write several columns in one write each (#448)', () => {
      const { model, widths } = setUp();
      widths.set({ note: 6 });
      const writes: unknown[] = [];
      const watched = computed(() => writes.push(widths()));
      watched();

      model.resizeMany({ name: 12, city: 9 });
      watched();
      expect(widths()).toEqual({ note: 6, name: 12, city: 9 });

      model.resetWidths(['name', 'city', 'gone']);
      watched();
      expect(widths()).toEqual({ note: 6 });

      const kept = widths();
      model.resetWidths(['name']);
      expect(widths()).toBe(kept);
      expect(writes).toHaveLength(3);
    });

    it('resetAllWidths drops the declared resizable columns only, in one write', () => {
      const { model, widths } = setUp();
      widths.set({ name: 12, city: 8, gone: 4 });

      model.resetAllWidths();
      const kept = widths();
      model.resetAllWidths();

      expect(kept).toEqual({ gone: 4 });
      expect(widths()).toBe(kept);
    });

    it('resetColumns writes only the models that have entries', () => {
      const { model, order, visibility, pinning } = setUp();
      visibility.set({ city: false });
      const emptyOrder = order();
      const emptyPinning = pinning();

      model.resetColumns();

      expect(visibility()).toEqual({});
      expect(order()).toBe(emptyOrder);
      expect(pinning()).toBe(emptyPinning);
    });

    it('resetColumns clears the open groups too (D4)', () => {
      const { model, openColumnGroups } = setUp();
      openColumnGroups.set({ shift: true });

      model.resetColumns();

      expect(openColumnGroups()).toEqual({});
    });
  });
});

describe('ColumnModel: collapsible groups (#264, PR 2)', () => {
  /** CUJ 5: "Shift" over Start and End (open), Break (always) and Hours (closed). */
  function shift(openByDefault?: boolean) {
    const columns: WjGridColumn<Row>[] = [
      NAME,
      { id: 'start', header: 'Start', columnGroup: 'shift', showWhen: 'open' },
      { id: 'end', header: 'End', columnGroup: 'shift', showWhen: 'open' },
      { id: 'break', header: 'Break', columnGroup: 'shift', hideable: true },
      { id: 'hours', header: 'Hours', columnGroup: 'shift', showWhen: 'closed', hideable: true },
    ];
    const set = setUp(columns);
    set.columnGroups.set([{ id: 'shift', header: 'Shift', openByDefault }]);
    return set;
  }

  it('starts closed, without writing openColumnGroups', () => {
    const { model, shownIds, openColumnGroups } = shift();

    expect(shownIds()).toEqual(['name', 'break', 'hours']);
    expect(model.collapsibleGroups()).toEqual(new Map([['shift', false]]));
    expect(openColumnGroups()).toEqual({});
  });

  it('starts open with openByDefault, and the user state wins over it', () => {
    const { shownIds, openColumnGroups } = shift(true);
    expect(shownIds()).toEqual(['name', 'start', 'end', 'break']);

    openColumnGroups.set({ shift: false });

    expect(shownIds()).toEqual(['name', 'break', 'hours']);
  });

  it('setGroupOpen writes the user state once', () => {
    const { model, shownIds, openColumnGroups } = shift();

    model.setGroupOpen('shift', true);

    expect(openColumnGroups()).toEqual({ shift: true });
    expect(shownIds()).toEqual(['name', 'start', 'end', 'break']);
  });

  it('setGroupsOpen writes the states of several groups at once (#888, D8)', () => {
    const { model, openColumnGroups } = shift();
    openColumnGroups.set({ kept: true });

    model.setGroupsOpen(
      new Map([
        ['shift', true],
        ['day', false],
      ]),
    );

    expect(openColumnGroups()).toEqual({ kept: true, shift: true, day: false });
  });

  it('says which groups hide a column, the innermost first (#888, D8)', () => {
    const { model, columnGroups, shownIds, openColumnGroups } = setUp([
      NAME,
      { id: 'start', header: 'Start', columnGroup: 'shift', showWhen: 'open' },
      { id: 'hours', header: 'Hours', columnGroup: 'shift', showWhen: 'closed' },
      { id: 'total', header: 'Total', columnGroup: 'day', showWhen: 'closed' },
    ]);
    columnGroups.set([
      { id: 'day', header: 'Day' },
      { id: 'shift', header: 'Shift', parent: 'day', showWhen: 'open' },
    ]);

    expect(shownIds()).toEqual(['name', 'total']);
    expect(model.hidingGroups().get('start')).toEqual([
      { groupId: 'shift', showWhen: 'open' },
      { groupId: 'day', showWhen: 'open' },
    ]);

    openColumnGroups.set({ day: true });

    expect(shownIds()).toEqual(['name', 'hours']);
  });

  it('marks the group cell with its state in the header plan', () => {
    const { model, contentWidth } = shift();
    contentWidth.set(1600);

    const cell = model.headerPlan().groupRows[0].find((item) => item.kind === 'group');

    expect(cell).toMatchObject({ groupId: 'shift', expanded: false });
  });

  it('does not apply when the closed state would leave no column (CUJ 6)', () => {
    const { model, shownIds, visibility } = shift();

    visibility.set({ break: false, hours: false });

    expect(model.collapsibleGroups().size).toBe(0);
    expect(shownIds()).toEqual(['name', 'start', 'end']);

    visibility.set({ break: false });

    expect(shownIds()).toEqual(['name', 'hours']);
  });
});

describe('ColumnModel: card columns (#328, D5)', () => {
  const cardIds = (model: ColumnModel<Row>) => model.cardColumns().map((column) => column.id);

  it('shows a column hidden by hideBelow, and not one the user hid', () => {
    const { model, hostWidth, visibility, shownIds } = setUp();
    hostWidth.set(320);
    expect(shownIds()).toEqual(['name', 'city']);
    expect(cardIds(model)).toEqual(['name', 'city', 'note']);

    visibility.set({ city: false });

    expect(cardIds(model)).toEqual(['name', 'note']);
  });

  it('leaves out the columns of a collapsed group', () => {
    const { model, columnGroups, openColumnGroups } = setUp([
      NAME,
      { id: 'start', header: 'Start', columnGroup: 'shift', showWhen: 'open' },
      { id: 'hours', header: 'Hours', columnGroup: 'shift', showWhen: 'closed' },
    ]);
    columnGroups.set([{ id: 'shift', header: 'Shift' }]);
    expect(cardIds(model)).toEqual(['name', 'hours']);

    openColumnGroups.set({ shift: true });

    expect(cardIds(model)).toEqual(['name', 'start']);
  });

  it('follows the display order, pinned columns first', () => {
    const { model, order, pinning } = setUp();
    order.set(['note', 'name', 'city']);
    pinning.set({ city: 'start' });

    expect(cardIds(model)).toEqual(['city', 'note', 'name']);
  });

  it('formats a value as its table cell does', () => {
    const { model } = setUp([{ ...NAME, value: (row) => row.name, format: (name) => `<${name}>` }]);

    expect(model.cardColumns()[0].text({ name: 'Anna' })).toBe('<Anna>');
  });

  it('is not computed again when the grid is resized', () => {
    const { model, hostWidth } = setUp();
    const before = model.cardColumns();

    hostWidth.set(320);

    expect(model.cardColumns()).toBe(before);
  });
});

describe('ColumnModel: drafts', () => {
  it('the width draft wins over the widths entry, and is never written to widths', () => {
    const { model, widths } = setUp();
    widths.set({ name: 12 });
    const layout = computed(() => model.layout().get('name')?.flex);
    expect(layout()).toBe('0 0 12rem');

    model.setDraft(columnDraft('name', 20, true));
    expect(layout()).toBe('0 0 20rem');
    expect(widths()).toEqual({ name: 12 });

    model.clearDraft();
    expect(layout()).toBe('0 0 12rem');
  });

  it('the move preview reorders the shown columns until it is cleared', () => {
    const { model, order, shownIds } = setUp();

    model.previewMove({
      by: 'moveMode',
      unit: { kind: 'column', id: 'note' },
      target: { anchorId: 'name', side: 'before' },
    });

    expect([...model.movingIds()]).toEqual(['note']);
    expect(shownIds()).toEqual(['note', 'name', 'city']);
    expect(order()).toEqual([]);

    model.clearPreview();

    expect(model.movingIds().size).toBe(0);
    expect(shownIds()).toEqual(['name', 'city', 'note']);
  });
});

describe('ColumnModel: headerOf', () => {
  it('falls back to the id of an unknown column', () => {
    const { model } = setUp();

    expect(model.headerOf('city')).toBe('City');
    expect(model.headerOf('gone')).toBe('gone');
  });
});
