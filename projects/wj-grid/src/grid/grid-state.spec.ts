import { signal } from '@angular/core';
import type { WjGridState } from '../core/model/wj-grid-state';
import { GridState, StateModels } from './grid-state';

/* GridState on its own (#266): read, restore, restoreInitial, and one emit per task (D2–D6). */

function models(): StateModels {
  return {
    sort: signal([]),
    filters: signal({}),
    widths: signal({}),
    order: signal([]),
    visibility: signal({}),
    pinning: signal({}),
    openColumnGroups: signal({}),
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
      widths: { a: 100 },
      order: [],
      visibility: {},
      pinning: {},
      openColumnGroups: {},
    });
  });

  it('restore replaces the whole view: absent fields become empty (D3)', () => {
    m.widths.set({ a: 100 });
    m.order.set(['b', 'a']);
    state.restore({ sort: [{ columnId: 'a', direction: 'asc' }] });
    expect(m.sort()).toEqual([{ columnId: 'a', direction: 'asc' }]);
    expect(m.widths()).toEqual({});
    expect(m.order()).toEqual([]);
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
