import type { ResolvedColumn } from '../logic/resolve-column';
import type { WjGridColumn } from './wj-grid-column';

/** A column of the app, ready for the templates of the grid. */
export type WjGridResolvedColumn<T> = ResolvedColumn<T, WjGridColumn<T>>;
