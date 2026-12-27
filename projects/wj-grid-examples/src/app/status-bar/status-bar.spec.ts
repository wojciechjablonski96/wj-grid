import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';

import { StatusBar } from './status-bar';

describe('StatusBar', () => {
  let fixture: ComponentFixture<StatusBar>;
  let example: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(StatusBar);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('adds up the marked cells', async () => {
    const cell = (row: number, col: number): HTMLElement =>
      example.querySelector(`[data-row="${row}"][data-col="${col}"]`)!;
    await userEvent.click(cell(1, 2));
    await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await vi.waitFor(() =>
      expect(example.querySelector('wj-grid-status-bar')!.textContent).toMatch(/Sum\D*16/),
    );
  });
});
