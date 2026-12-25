/** Whether two values of plain data hold the same, with their keys in the same order. */
export function isSameData(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
