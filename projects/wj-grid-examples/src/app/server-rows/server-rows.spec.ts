import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { ServerRows } from './server-rows';

describe('ServerRows', () => {
  let fixture: ComponentFixture<ServerRows>;
  let example: HTMLElement;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fixture = TestBed.createComponent(ServerRows);
    example = fixture.nativeElement as HTMLElement;
    await serverAnswers();
  });

  afterEach(() => vi.useRealTimers());

  async function serverAnswers(): Promise<void> {
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(1000);
    fixture.detectChanges();
  }

  const boxes = (): NodeListOf<HTMLInputElement> =>
    example.querySelectorAll('input[type=checkbox]');

  it('shows the first page of the server', () => {
    expect(example.querySelector('wj-grid-paginator')!.textContent).toContain('1–25 of 312');
  });

  it('offers to try again while the server is down, then shows the rows', async () => {
    const [, down] = boxes();
    down.click();
    example.querySelector<HTMLElement>('.example-bar > button')!.click();
    await serverAnswers();
    const retry = example.querySelector<HTMLElement>('wj-grid-load-strip button')!;
    expect(retry).not.toBeNull();

    down.click();
    retry.click();
    await serverAnswers();
    expect(example.querySelector('wj-grid-load-strip')).toBeNull();
  });

  it('shows one list instead of pages', async () => {
    boxes()[0].click();
    await serverAnswers();
    expect(example.querySelector('wj-grid-paginator')).toBeNull();
    expect(example.querySelector('[role=grid]')!.getAttribute('aria-rowcount')).toBe('313');
  });
});
