import { signal } from '@angular/core';
import type { WjGridState } from '../core/model/wj-grid-state';
import { GridState, StateModels } from './grid-state';

/* GridState on its own (#266): read, restore, restoreInitial, and one emit per task (D2–D6). */

function models(): StateModels {
  return {
    sort: signal([]),
    filters: signal({}),
    combinedFilter: signal(null),
    quickFilter: signal(''),
    widths: signal({}),
    order: signal([]),
    visibility: signal({}),
    pinning: signal({}),
    openColumnGroups: signal({}),
    groupBy: signal([]),
    openRowGroups: signal({}),
    calculatedColumns: signal([]),
    pivot: signal(null),
  };
}

let m: StateModels;
let emitted: WjGridState[];
let destroyed: boolean;
let state: GridState;

beforeEach(() => {
  m = models();
  emitted = [];
  destroyed = false;
  state = new GridState(
    m,
    (value) => emitted.push(value),
    () => destroyed,
  );
});

const flush = (): Promise<void> => Promise.resolve();

describe('GridState', () => {
  it('reads every field, empty ones included (D2)', () => {
    m.widths.set({ a: 100 });
    expect(state.read()).toEqual({
      sort: [],
      filters: {},
      combinedFilter: null,
      quickFilter: '',
      widths: { a: 100 },
      order: [],
      visibility: {},
      pinning: {},
      openColumnGroups: {},
      groupBy: [],
      openRowGroups: {},
      calculatedColumns: [],
      pivot: null,
    });
  });

  it('restores the pivot, and removes it when the state has none (#888, D1)', () => {
    const pivot = { columns: ['year'], values: [] };
    state.restore({ pivot });
    expect(m.pivot()).toEqual(pivot);
    state.restore({});
    expect(m.pivot()).toBeNull();
    m.pivot.set(undefined as never);
    expect(state.read().pivot).toBeNull();
  });

  it('restores the calculated columns, and keeps them when the state has none (#886, D1)', () => {
    const total = { id: 'c1', header: 'Total', expression: '[a] * 2' };
    state.restore({ calculatedColumns: [total] });
    expect(m.calculatedColumns()).toEqual([total]);
    state.restore({});
    expect(m.calculatedColumns()).toEqual([total]);
    state.restore({ calculatedColumns: [] });
    expect(m.calculatedColumns()).toEqual([]);
  });

  it('keeps the calculated columns for a field it cannot read, and says so (#886, D1)', () => {
    const total = { id: 'c1', header: 'Total', expression: '[a] * 2' };
    m.calculatedColumns.set([total]);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    state.restore({ calculatedColumns: 'x' });
    expect(m.calculatedColumns()).toEqual([total]);
    expect(String(warn.mock.calls[0][0])).toContain('calculatedColumns');
    state.restore({ calculatedColumns: [total, { id: 'c2' }] });
    expect(String(warn.mock.calls[1][0])).toContain('calculatedColumns.1');
    warn.mockRestore();
  });

  it('an initial list replaces a bound one, with a warning (#886, D1)', () => {
    const total = { id: 'c1', header: 'Total', expression: '[a] * 2' };
    m.calculatedColumns.set([{ ...total, id: 'c0' }]);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    state.restoreInitial({ calculatedColumns: [total] });
    expect(m.calculatedColumns()).toEqual([total]);
    expect(String(warn.mock.calls[0][0])).toContain('replaced the bound calculatedColumns');
    warn.mockRestore();
  });

  it('restore replaces the whole view: absent fields become empty (D3)', () => {
    m.widths.set({ a: 100 });
    m.order.set(['b', 'a']);
    state.restore({ sort: [{ columnId: 'a', direction: 'asc' }] });
    expect(m.sort()).toEqual([{ columnId: 'a', direction: 'asc' }]);
    expect(m.widths()).toEqual({});
    expect(m.order()).toEqual([]);
  });

  it('restores the quick filter, and empties it when the state has none (#274, D1)', () => {
    state.restore({ quickFilter: 'rossi ' });
    expect(m.quickFilter()).toBe('rossi ');
    state.restore({});
    expect(m.quickFilter()).toBe('');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    state.restore({ quickFilter: 12 });
    expect(m.quickFilter()).toBe('');
    expect(String(warn.mock.calls[0][0])).toContain('quickFilter');
    warn.mockRestore();
  });

  it('restores the combined filter, and removes it when the state has none (#787, D11)', () => {
    const combinedFilter = { join: 'or' as const, items: [] };
    state.restore({ combinedFilter });
    expect(m.combinedFilter()).toEqual(combinedFilter);
    state.restore({});
    expect(m.combinedFilter()).toBeNull();
    state.restore({ combinedFilter });
    state.restore({ combinedFilter: null });
    expect(m.combinedFilter()).toBeNull();
  });

  it('an initial state keeps a bound combined filter unless it has one (#787, D11)', () => {
    const bound = { join: 'or' as const, items: [] };
    m.combinedFilter.set(bound);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    state.restoreInitial({ combinedFilter: 'x' });
    expect(m.combinedFilter()).toBe(bound);
    state.restoreInitial({ combinedFilter: null });
    expect(m.combinedFilter()).toBeNull();
    expect(String(warn.mock.calls.at(-1)?.[0])).toContain('replaced the bound combinedFilter');
    warn.mockRestore();
  });

  it('takes a bound quick filter that is not a text as none (#274, D1)', () => {
    m.quickFilter.set(null as unknown as string);
    expect(state.read().quickFilter).toBe('');
    state.restoreInitial({ quickFilter: 'rossi' });
    expect(m.quickFilter()).toBe('rossi');
  });

  it('restore writes only the models that change', () => {
    const pinning = m.pinning();
    m.widths.set({ a: 100 });
    state.restore({ widths: { a: 100 } });
    expect(m.pinning()).toBe(pinning);
  });

  it('restore never emits', async () => {
    state.restore({ widths: { a: 120 } });
    await flush();
    expect(emitted).toEqual([]);
  });

  it('restore drops malformed fields with a warning (D6)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    state.restore({ widths: { a: 'wide', b: 90 }, order: 'a' });
    expect(m.widths()).toEqual({ b: 90 });
    expect(m.order()).toEqual([]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('setState dropped'));
    warn.mockRestore();
  });

  it('restoreInitial writes only the fields it holds (D4)', () => {
    m.order.set(['b', 'a']);
    state.restoreInitial({ widths: { a: 120 } });
    expect(m.widths()).toEqual({ a: 120 });
    expect(m.order()).toEqual(['b', 'a']);
  });

  it('restoreInitial warns when it replaces a bound model that is not empty', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    m.order.set(['b', 'a']);
    state.restoreInitial({ order: ['a', 'b'], widths: { a: 120 } });
    expect(m.order()).toEqual(['a', 'b']);
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0][0]).toContain('order');
    expect(warn.mock.calls[0][0]).not.toContain('widths');
    warn.mockRestore();
  });

  it('restoreInitial of undefined does nothing', () => {
    m.order.set(['b']);
    state.restoreInitial(undefined);
    expect(m.order()).toEqual(['b']);
  });

  it('written emits once per task, with the state after every write (D5)', async () => {
    m.widths.set({ a: 100 });
    state.written();
    m.order.set(['b']);
    state.written();
    expect(emitted).toEqual([]);
    await flush();
    expect(emitted).toHaveLength(1);
    expect(emitted[0].widths).toEqual({ a: 100 });
    expect(emitted[0].order).toEqual(['b']);
    state.written();
    await flush();
    expect(emitted).toHaveLength(2);
  });

  it('written emits nothing after destroy (D9)', async () => {
    state.written();
    destroyed = true;
    await flush();
    expect(emitted).toEqual([]);
  });
});
