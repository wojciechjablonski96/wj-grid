/**
 * What the grid's classes import from `@angular/core`, without Angular: the build of the trial puts
 * this file in its place, so the classes run as they are in `main`.
 */
export * from './signals';

export function isDevMode(): boolean {
  return true;
}

/** `GridFocus` asks the injector for it, to stop its observer. */
export const DestroyRef = {};

/** Tests only make one. */
export class ElementRef<E> {
  constructor(readonly nativeElement: E) {}
}
