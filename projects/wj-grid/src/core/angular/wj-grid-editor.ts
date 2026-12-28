import type { Signal, TemplateRef } from '@angular/core';
import type { WjGridEditorBase } from '../model/wj-grid-editor-base';

/** What a template that edits a cell gets. */
export interface WjGridEditorContext<T> {
  /** The value of the cell when the editing started. */
  readonly $implicit: unknown;
  /** The app's row object. */
  readonly row: T;
  /** The id of the column the cell is in. */
  readonly columnId: string;
  /** The accessible name for the control: the header, and the text that names the row. */
  readonly label: string;
  /** Why the value cannot be kept, for `aria-invalid`; the grid shows it under the cell. */
  readonly error: Signal<string | null>;
  /** The id of that line, for `aria-describedby` while there is an `error`. */
  readonly errorId: string;
  /**
   * Says the value to keep; `cellsChange` comes with it when the editing ends, or at once while focus
   * is outside the grid, as in a panel drawn elsewhere in the page.
   */
  readonly change: (value: unknown) => void;
  /** Ends the editing and keeps the value, as Enter does. */
  readonly commit: () => void;
  /** Ends the editing and keeps nothing, as Escape does. */
  readonly cancel: () => void;
}

/**
 * How the cells of a column are edited, where its `type` does not say it: a text of several lines,
 * one of some options, or a control of the app.
 */
export type WjGridEditor<T> = WjGridEditorBase<TemplateRef<WjGridEditorContext<T>>>;
