import { TestBed } from '@angular/core/testing';

import { Filter } from './filter';

describe('Filter', () => {
  it('starts with the people of 36 hours or more, and shows everyone on request', async () => {
    const fixture = TestBed.createComponent(Filter);
    await fixture.whenStable();
    const example = fixture.nativeElement as HTMLElement;
    const names = () => example.querySelectorAll('[role=rowheader]').length;
    const status = () => example.querySelector('[role=status]')!.textContent;
    expect(names()).toBe(6);
    expect(status()).toBe('6 of 8 people');

    example.querySelector<HTMLButtonElement>('p button')!.click();
    await fixture.whenStable();

    expect(names()).toBe(8);
    expect(status()).toBe('8 of 8 people');
  });
});
