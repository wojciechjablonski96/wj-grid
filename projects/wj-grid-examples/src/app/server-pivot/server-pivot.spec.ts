import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { ServerPivot } from './server-pivot';

describe('ServerPivot', () => {
  let fixture: ComponentFixture<ServerPivot>;
  let example: HTMLElement;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fixture = TestBed.createComponent(ServerPivot);
    example = fixture.nativeElement as HTMLElement;
    await serverAnswers();
  });

  afterEach(() => vi.useRealTimers());

  async function serverAnswers(): Promise<void> {
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(1000);
    fixture.detectChanges();
  }

  const headers = (): string =>
    [...example.querySelectorAll('[role=columnheader]')]
      .map((header) => header.textContent.trim())
      .join(' ');

  const rowSaying = (text: string): HTMLElement | undefined =>
    [...example.querySelectorAll<HTMLElement>('[role=row]')].find((row) =>
      row.textContent.includes(text),
    );

  it('has a column for each quarter, and a closed row for each city', () => {
    expect(headers()).toMatch(/Q1.*Q2.*Q3.*Q4/);
    expect(rowSaying('Bergen')).toBeDefined();
    expect(rowSaying('Packed')).toBeUndefined();
  });

  it('reads the groups of the city that is opened', async () => {
    rowSaying('Bergen')!.querySelector<HTMLElement>('[data-wj-grid-row-group-label]')!.click();
    await serverAnswers();
    expect(rowSaying('Packed')).toBeDefined();
  });

  it('shows the columns of the orders with the switch off', async () => {
    example.querySelector<HTMLInputElement>('[role=switch]')!.click();
    await serverAnswers();
    expect(headers()).toContain('Customer');
    expect(headers()).not.toContain('Q1');
  });
});
