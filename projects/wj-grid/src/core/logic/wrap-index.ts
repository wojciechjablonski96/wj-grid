/**
 * `index` wrapped into `0..length - 1`, for a step of one past either end: -1 gives the last
 * index and `length` gives 0. `index` is expected in `-1..length`. With `length` 0 it returns -1,
 * so `items[wrapIndex(i, 0)]?.focus()` does nothing.
 */
export function wrapIndex(index: number, length: number): number {
  if (length === 0) {
    return -1;
  }
  return (index + length) % length;
}
