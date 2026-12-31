import type { RemoteView } from '../contracts/remote-port';
import { isSameData } from '../logic/same-data';

const MAX_KEPT = 10;

/** Whether two views, which are plain data, ask for the same. */
export function isSameView(a: RemoteView | null, b: RemoteView | null): boolean {
  return isSameData(a, b);
}

/**
 * The last pages read, so that going back needs no request (#283, D7). They are of one question,
 * one page size and one total: another one drops them.
 */
export class KeptPages<T> {
  /** By page, the one used last at the end. */
  private readonly pages = new Map<number, readonly T[]>();
  private keptFor = '';

  get(view: RemoteView, total: number | undefined): readonly T[] | undefined {
    if (this.keptFor !== whatFor(view, total)) {
      this.clear();
    }
    const rows = this.pages.get(view.page);
    if (rows) {
      this.put(view.page, rows);
    }
    return rows;
  }

  keep(view: RemoteView, total: number | undefined, rows: readonly T[]): void {
    const keptFor = whatFor(view, total);
    if (this.keptFor !== keptFor) {
      this.clear();
      this.keptFor = keptFor;
    }
    this.put(view.page, rows);
    if (this.pages.size > MAX_KEPT) {
      const [oldest] = this.pages.keys();
      this.pages.delete(oldest);
    }
  }

  /** What the pages have, all of them. */
  all(): readonly T[] {
    return [...this.pages.values()].flat();
  }

  /** Takes out what is in another place now. */
  takeOut(isGone: (entry: T) => boolean): void {
    this.pages.forEach((rows, page) => {
      this.pages.set(
        page,
        rows.filter((entry) => !isGone(entry)),
      );
    });
  }

  clear(): void {
    this.pages.clear();
  }

  private put(page: number, rows: readonly T[]): void {
    this.pages.delete(page);
    this.pages.set(page, rows);
  }
}

function whatFor(view: RemoteView, total: number | undefined): string {
  return JSON.stringify([{ ...view, page: 0 }, total]);
}
