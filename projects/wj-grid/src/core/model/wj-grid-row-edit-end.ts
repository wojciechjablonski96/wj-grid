/** The user is done with a row they changed (#281). */
export interface WjGridRowEditEnd<T> {
  /** The app's row object, with the values the app wrote. */
  readonly row: T;
  /** `false` when Escape gave the changes up: take them back, as with `discard` of a draft. */
  readonly isKept: boolean;
}
