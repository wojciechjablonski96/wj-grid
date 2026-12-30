import { TestBed } from '@angular/core/testing';

import { Filter } from './filter';

describe('Filter', () => {
  it('starts with the products of €20 or more, and shows all on request', async () => {
    const fixture = TestBed.createComponent(Filter);
    await fixture.whenStable();
    const example = fixture.nativeElement as HTMLElement;
    const names = () => example.querySelectorAll('[role=rowheader]').length;
    const status = () => example.querySelector('[role=status]')!.textContent;
    expect(names()).toBe(3);
    expect(status()).toBe('3 of 8 products');

    example.querySelector<HTMLButtonElement>('.example-bar button')!.click();
    await fixture.whenStable();

    expect(names()).toBe(8);
    expect(status()).toBe('8 of 8 products');
  });
});
