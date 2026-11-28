import { signal } from '@angular/core';
import type { ActiveCell } from '../core/logic/grid-navigation';
import type { WjGridResolvedColumn } from '../core/logic/resolve-column';
import { SortKeyHandler } from './sort-key-handler';

function setUp(row = 0, sortable = true) {
  const sort = vi.fn();
  const active = signal<ActiveCell | null>({
    row,
    col: 0,
    rowKey: null,
    columnId: 'name',
    mode: 'navigation',
  });
  const column = { id: 'name', source: { sortable } } as WjGridResolvedColumn<unknown>;
  const handler = new SortKeyHandler({ headerAt: () => column, active, sort });
  const key = (init: KeyboardEventInit) =>
    new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, ...init });
  return { handler, sort, key };
}

describe('SortKeyHandler', () => {
  it('Enter on a sortable header sorts and stops, with the default prevented', () => {
    const { handler, sort, key } = setUp();
    const event = key({});

    expect(handler.onKey(event)).toBe('stop');
    expect(sort).toHaveBeenCalledWith('name', false);
    expect(event.defaultPrevented).toBe(true);
  });

  it('Shift+Enter adds a key', () => {
    const { handler, sort, key } = setUp();

    handler.onKey(key({ shiftKey: true }));

    expect(sort).toHaveBeenCalledWith('name', true);
  });

  it('a held Enter sorts once but still takes the key', () => {
    const { handler, sort, key } = setUp();
    const event = key({ repeat: true });

    expect(handler.onKey(event)).toBe('stop');
    expect(sort).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(true);
  });

  it('passes Ctrl+Enter, other keys, body cells and headers that do not sort', () => {
    const { handler, key } = setUp();
    expect(handler.onKey(key({ ctrlKey: true }))).toBe('pass');
    expect(handler.onKey(key({ key: 'F2' }))).toBe('pass');

    const body = setUp(1);
    expect(body.handler.onKey(body.key({}))).toBe('pass');

    const unsortable = setUp(0, false);
    expect(unsortable.handler.onKey(unsortable.key({}))).toBe('pass');
    expect(unsortable.sort).not.toHaveBeenCalled();
  });
});
