import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { ManyRows } from './many-rows';

describe('ManyRows', () => {
  let fixture: ComponentFixture<ManyRows>;
  let example: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(ManyRows);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('has every order, and draws only those in view', () => {
    const grid = example.querySelector('[role=grid]')!;
    expect(grid.getAttribute('aria-rowcount')).toBe('100001');
    expect(grid.querySelectorAll('[role=row]').length).toBeLessThan(100);
  });
});
