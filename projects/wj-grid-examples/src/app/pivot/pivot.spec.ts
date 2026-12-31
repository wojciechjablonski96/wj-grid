import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { Pivot } from './pivot';

describe('Pivot', () => {
  let fixture: ComponentFixture<Pivot>;
  let example: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(Pivot);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  const headers = (): string =>
    [...example.querySelectorAll('[role=columnheader]')]
      .map((header) => header.textContent.trim())
      .join(' ');

  it('has a column for each quarter, and a row for each city', () => {
    expect(headers()).toMatch(/Q1.*Q2.*Q3.*Q4/);
    expect(example.querySelector('wj-grid')!.textContent).toMatch(/Bergen.*Lyon.*Porto.*Turin/);
  });

  it('shows the columns of the orders with the switch off', async () => {
    example.querySelector<HTMLInputElement>('[role=switch]')!.click();
    await fixture.whenStable();
    expect(headers()).toContain('Customer');
    expect(headers()).not.toContain('Q1');
  });
});
