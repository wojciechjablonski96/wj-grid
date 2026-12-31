import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { CellChart } from './cell-chart';

describe('CellChart', () => {
  let fixture: ComponentFixture<CellChart>;
  let chart: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(CellChart);
    const example = fixture.nativeElement as HTMLElement;
    chart = example.querySelector('wj-grid-chart')!;
    await fixture.whenStable();
  });

  const press = async (key: string): Promise<void> => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key, shiftKey: true, bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();
  };

  it('says what to do until cells are marked', () => {
    expect(chart.textContent).toContain('Mark cells with numbers');
  });

  it('draws the marked months of the marked cities', async () => {
    const example = fixture.nativeElement as HTMLElement;
    example.querySelector<HTMLElement>('[data-row="1"][data-col="1"]')!.focus();
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown']) {
      await press(key);
    }
    await expect
      .poll(() => chart.querySelector('[role=img]')?.getAttribute('aria-label'))
      .toMatch(/Bergen, Lyon.*from Jan to Mar/);
  });
});
