import { NotePlaces } from './note-places';

/* The one place for the notes of a grid (#892, D14); the rest is in cell-notes.spec.ts. */

function setUp() {
  const callbacks = new Set<() => void>();
  const places = new NotePlaces<object>({
    destroyRef: {
      onDestroy: (callback) => {
        callbacks.add(callback);
        return () => callbacks.delete(callback);
      },
    },
    rowKey: (row) => row,
  });
  return { places, callbacks };
}

const NOTES = { noteAt: () => 'Check' };

describe('NotePlaces (#892)', () => {
  it('tells who has the place when the grid is destroyed', () => {
    const { places, callbacks } = setUp();
    const onGone = vi.fn();
    places.bind(NOTES, onGone);
    callbacks.forEach((callback) => callback());
    expect(onGone).toHaveBeenCalledTimes(1);
  });

  it('keeps nothing of one that left, and takes the next', () => {
    const { places, callbacks } = setUp();
    const leave = places.bind(NOTES, vi.fn());
    leave!();
    expect(callbacks.size).toBe(0);
    expect(places.bind(NOTES, vi.fn())).not.toBeNull();
    expect(callbacks.size).toBe(1);
  });
});
