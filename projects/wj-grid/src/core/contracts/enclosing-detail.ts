import { InjectionToken, type Signal } from '@angular/core';

/** The open detail of a row, as a grid inside it reads it (#287, D8). */
export interface EnclosingDetail {
  /** The detail's cell. */
  readonly cell: HTMLElement;
  /** The user is in the detail, not on it: its controls are in the Tab order. */
  readonly isEntered: Signal<boolean>;
}

/** Provided to the template of a detail, and to nothing else. */
export const ENCLOSING_DETAIL = new InjectionToken<EnclosingDetail>('WjGrid.EnclosingDetail');
