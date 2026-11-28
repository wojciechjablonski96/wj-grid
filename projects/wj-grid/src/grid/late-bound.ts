import { isDevMode } from '@angular/core';

/**
 * A value bound once, after the objects that hold it are built: it breaks a construction cycle
 * (ADR-0007). Readers call `get()` only from event handlers and effects, which run after the
 * constructor has bound every holder.
 */
export class LateBound<T extends object> {
  private target: T | null = null;

  constructor(private readonly name: string) {}

  /** Binds the value; a second call throws in dev mode. */
  bind(target: T): void {
    if (this.target !== null && isDevMode()) {
      throw new Error(`wj-grid: ${this.name} bound twice`);
    }
    this.target = target;
  }

  /** The bound value; throws in dev mode before `bind`. */
  get(): T {
    if (this.target === null && isDevMode()) {
      throw new Error(`wj-grid: ${this.name} read before bind`);
    }
    return this.target as T;
  }
}
