import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { SortControl } from './sort-control';

/** Who works the fewest hours, and who works the most. */
const FIRST = 'Chloé Martin';
const LAST = 'Bruno Keller';

describe('SortControl', () => {
  let fixture: ComponentFixture<SortControl>;
  let example: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(SortControl);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('sorts the cards', async () => {
    const control = example.querySelector('select')!;
    const byHours = [...control.options].find(({ text }) => text.startsWith('Hours'))!;
    control.value = byHours.value;
    control.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(control.selectedOptions[0].text).toBe(byHours.text);
    expect(example.textContent.indexOf(FIRST)).toBeLessThan(example.textContent.indexOf(LAST));
  });
});
