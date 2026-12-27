import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { LiveRows } from './live-rows';

describe('LiveRows', () => {
  let fixture: ComponentFixture<LiveRows>;
  let example: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(LiveRows);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  afterEach(() => vi.useRealTimers());

  const first = (): string => example.querySelector('[role=rowheader]')!.textContent.trim();

  it('puts an order at the top each second, until the reader stops it', () => {
    vi.useFakeTimers();
    const before = first();

    example.querySelector('button')!.click();
    vi.advanceTimersByTime(1000);
    fixture.detectChanges();
    const after = first();
    expect(after).not.toBe(before);
    expect(example.textContent).toContain('200 orders');

    example.querySelector('button')!.click();
    vi.advanceTimersByTime(3000);
    fixture.detectChanges();
    expect(first()).toBe(after);
  });
});
