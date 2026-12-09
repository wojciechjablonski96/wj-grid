import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BlockHeight } from './block-height';

@Component({
  imports: [BlockHeight],
  template: `
    @if (shown()) {
      <div [style.height.px]="height()" (wjBlockHeight)="heights.push($event)"></div>
    }
  `,
})
class BlockHost {
  readonly shown = signal(true);
  readonly height = signal(20);
  readonly heights: number[] = [];
}

/** Waits for the observer's next callbacks, which run before the next frame paints. */
function nextFrames(): Promise<void> {
  return new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
}

describe('BlockHeight (#270)', () => {
  async function setUp() {
    const fixture = TestBed.createComponent(BlockHost);
    await fixture.whenStable();
    await nextFrames();
    return { fixture, host: fixture.componentInstance };
  }

  it('emits its height once observed', async () => {
    const { host } = await setUp();

    expect(host.heights).toEqual([20]);
  });

  it('emits again when it resizes', async () => {
    const { fixture, host } = await setUp();

    host.height.set(36);
    await fixture.whenStable();
    await nextFrames();

    expect(host.heights).toEqual([20, 36]);
  });

  it('never emits after it is destroyed', async () => {
    const { fixture, host } = await setUp();
    const disconnect = vi.spyOn(ResizeObserver.prototype, 'disconnect');

    host.shown.set(false);
    await fixture.whenStable();
    await nextFrames();

    expect(disconnect).toHaveBeenCalled();
    expect(host.heights).toEqual([20]);
  });
});
