import { signal } from '@angular/core';
import type { RemoteView, SentPivot } from '../contracts/remote-port';
import { isSameData } from '../logic/same-data';
import type { PivotColumns } from './pivot-columns';
import { PivotWarnings } from './pivot-warnings';

/**
 * The columns that a server gave a pivot, with what they were asked for (#889, D10). Another sort,
 * row field or page takes them as they are; a reload and another question ask again.
 */
export class PivotAnswers {
  readonly warnings = new PivotWarnings();
  private readonly shown = signal<SentPivot | null>(null, { equal: isSameSent });
  /** The columns shown, with the pivot and the row fields that the groups shown answer. */
  readonly sent = this.shown.asReadonly();

  private columns: PivotColumns | null = null;
  /** What they answer. */
  private askedFor: unknown = null;

  /** The last columns that were shown. */
  get held(): PivotColumns | null {
    return this.columns;
  }

  /** Whether the columns of this view have to be asked for. */
  needs(view: RemoteView): boolean {
    return view.pivot !== null && !isSameData(this.askedFor, columnsQuestion(view));
  }

  /** The answer to a view is shown: with new columns, or with those held. */
  place(view: RemoteView, columns = this.columns): void {
    const { pivot, groupBy } = view;
    if (pivot === null || columns === null) {
      // A reload or an update without a pivot would leave the columns old, and nothing renews them.
      this.forget();
      return;
    }
    this.columns = columns;
    this.askedFor = columnsQuestion(view);
    const { roots, pathCount, total } = columns;
    this.shown.set({ question: pivot, groupBy, roots, pathCount, total });
  }

  /** Nothing is shown, after a failure. A page that is kept can be shown with its columns still. */
  hide(): void {
    this.shown.set(null);
  }

  forget(): void {
    this.columns = null;
    this.askedFor = null;
    this.hide();
  }
}

/** What the columns depend on: neither the sort, nor the row fields, nor the page (#889, D3). */
function columnsQuestion(view: RemoteView): unknown {
  const { filters, combinedFilter, quickFilter, params } = view;
  const { columns, values, maxPaths } = view.pivot!;
  return { filters, combinedFilter, quickFilter, params, columns, values, maxPaths };
}

function isSameSent(a: SentPivot | null, b: SentPivot | null): boolean {
  if (a === null || b === null) {
    return a === b;
  }
  const isSameAnswer = a.total === b.total;
  return isSameAnswer && isSameData([a.question, a.groupBy], [b.question, b.groupBy]);
}
