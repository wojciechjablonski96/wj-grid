import { TestBed } from '@angular/core/testing';

import { SelectRows } from './select-rows';

describe('SelectRows', () => {
  it('empties the selection from its button', async () => {
    const fixture = TestBed.createComponent(SelectRows);
    await fixture.whenStable();
    const example = fixture.nativeElement as HTMLElement;
    const button = example.querySelector<HTMLButtonElement>('.example-bar button')!;
    expect(example.textContent).toContain('Selected: 2');

    button.click();
    await fixture.whenStable();

    expect(example.textContent).toContain('Selected: 0');
    expect(button.disabled).toBe(true);
  });
});
