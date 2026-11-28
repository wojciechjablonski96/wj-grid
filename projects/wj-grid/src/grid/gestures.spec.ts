import { Injector, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { GestureOwnerBase } from '../core/contracts/gesture-owner';
import type { KeyOutcome } from '../core/contracts/key-handler';
import { GestureList } from './gestures';

/** An owner whose gesture runs while `active` is true. */
class FakeOwner extends GestureOwnerBase {
  readonly active = signal(false);

  readonly suppress = signal(false);

  readonly ended: ('commit' | 'cancel')[] = [];

  constructor(private readonly id: string) {
    super();
  }

  isActive(): boolean {
    return this.active();
  }

  end(how: 'commit' | 'cancel'): void {
    this.ended.push(how);
    this.active.set(false);
  }

  onKey(): KeyOutcome {
    return 'stop';
  }

  columnId(): string | null {
    return this.active() ? this.id : null;
  }

  override suppressesTooltip(): boolean {
    return this.suppress();
  }
}

describe('GestureList', () => {
  let list: GestureList;
  let first: FakeOwner;
  let second: FakeOwner;

  beforeEach(() => {
    list = new GestureList(TestBed.inject(Injector));
    first = new FakeOwner('name');
    second = new FakeOwner('role');
  });

  it('throws in dev mode when read before register', () => {
    expect(() => list.busy()).toThrowError(/before register/);
  });

  it('throws in dev mode when registered twice', () => {
    list.register([first]);

    expect(() => list.register([second])).toThrowError(/twice/);
  });

  it('is idle while no owner is active', () => {
    list.register([first, second]);

    expect(list.current()).toBeNull();
    expect(list.busy()).toBe(false);
  });

  it('follows the owner whose gesture runs', () => {
    list.register([first, second]);

    second.active.set(true);

    expect(list.current()).toBe(second);
    expect(list.busy()).toBe(true);
  });

  it('endGesture() ends only the running gesture, as asked', () => {
    list.register([first, second]);
    second.active.set(true);

    list.endGesture('commit');

    expect(second.ended).toEqual(['commit']);
    expect(first.ended).toEqual([]);
    expect(list.busy()).toBe(false);
  });

  it('endGesture() does nothing while idle', () => {
    list.register([first, second]);

    list.endGesture('cancel');

    expect(first.ended).toEqual([]);
    expect(second.ended).toEqual([]);
  });

  it('suppresses the tooltip when any owner asks, active or not (a width draft)', () => {
    list.register([first, second]);
    expect(list.tooltipSuppressed()).toBe(false);

    first.suppress.set(true);

    expect(list.tooltipSuppressed()).toBe(true);
  });

  it('the default hooks place nothing and let the grid measure', () => {
    const event = new PointerEvent('pointerdown');

    expect(first.onPointerDownElsewhere(event)).toBe(false);
    expect(first.onHostResize()).toBe(true);
    expect(() => first.onFocusLeft(null, true)).not.toThrow();
  });

  it('warns in dev mode when two owners are active at once', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(vi.fn());
    list.register([first, second]);

    first.active.set(true);
    second.active.set(true);
    TestBed.tick();

    expect(warn).toHaveBeenCalledWith('wj-grid: two gestures are active at once');
    warn.mockRestore();
  });
});
