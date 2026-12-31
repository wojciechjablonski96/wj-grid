import { signal } from '@angular/core';
import { WJ_GRID_EN } from '../core/i18n/wj-grid-texts';
import type { CellNotes } from '../core/contracts/notes-port';
import { NotePlaces } from './note-places';

/* The one place for the notes of a grid (#892, D14); the rest is in cell-notes.spec.ts. */

function setUp() {
  const callbacks = new Set<() => void>();
  const destroyRef = {
    onDestroy: (callback: () => void) => {
      callbacks.add(callback);
      return () => callbacks.delete(callback);
    },
  };
  const places = new NotePlaces(destroyRef, {
    rowKey: (row) => row,
    allColumns: signal([]),
    rows: signal([]),
    isFullWidth: () => false,
    cellAt: () => null,
    activeCell: () => null,
    intl: { texts: signal(WJ_GRID_EN.texts) },
    announcer: { announceLater: () => undefined },
    focusCell: () => undefined,
  });
  return { places, port: places.port, callbacks };
}

const NOTES: CellNotes = {
  noteAt: () => 'Check',
  inOneLine: (note) => note,
  menuItems: () => [],
  runMenuItem: () => undefined,
  onKey: () => 'stop',
  isOpen: () => true,
};

describe('NotePlaces (#892)', () => {
  it('tells who has the place when the grid is destroyed', () => {
    const { port, callbacks } = setUp();
    const onGone = vi.fn();
    port.bind(NOTES, onGone);
    callbacks.forEach((callback) => callback());
    expect(onGone).toHaveBeenCalledTimes(1);
  });

  it('keeps nothing of one that left, and takes the next', () => {
    const { port, callbacks } = setUp();
    const leave = port.bind(NOTES, vi.fn());
    leave!();
    expect(callbacks.size).toBe(0);
    expect(port.bind(NOTES, vi.fn())).not.toBeNull();
    expect(callbacks.size).toBe(1);
  });
});
