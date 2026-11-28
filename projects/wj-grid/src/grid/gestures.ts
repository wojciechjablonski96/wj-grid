import { Injector, computed, effect, isDevMode, signal } from '@angular/core';
import type { GestureOwner } from '../core/contracts/gesture-owner';

/**
 * The grid's gesture owners (ADR-0007): which one runs, whether any does, and the one exit every
 * caller shares. Built empty, so features can hold it before they exist; `register` hands it the
 * owners once they are built.
 */
export class GestureList {
  private readonly owners = signal<readonly GestureOwner[]>([]);

  private registered = false;

  /** The first owner whose gesture runs, or null. */
  readonly current = computed(() => this.read().find((owner) => owner.isActive()) ?? null);

  /** Whether a gesture runs. */
  readonly busy = computed(() => this.current() !== null);

  /** Whether any owner keeps the cell tooltip closed, active or not (a width draft, a drag). */
  readonly tooltipSuppressed = computed(() =>
    this.read().some((owner) => owner.suppressesTooltip()),
  );

  constructor(private readonly injector: Injector) {}

  /** Hands over the owners, once. */
  register(owners: readonly GestureOwner[]): void {
    if (this.registered && isDevMode()) {
      throw new Error('wj-grid: GestureList.register called twice');
    }
    this.registered = true;
    this.owners.set(owners);
    if (isDevMode()) {
      effect(
        () => {
          if (owners.filter((owner) => owner.isActive()).length > 1) {
            console.warn('wj-grid: two gestures are active at once');
          }
        },
        { injector: this.injector },
      );
    }
  }

  /** Ends the running gesture: `commit` keeps what it shows, `cancel` drops it silently. */
  endGesture(how: 'commit' | 'cancel'): void {
    this.current()?.end(how);
  }

  private read(): readonly GestureOwner[] {
    if (!this.registered && isDevMode()) {
      throw new Error('wj-grid: GestureList read before register');
    }
    return this.owners();
  }
}
