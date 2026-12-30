import { TestBed } from '@angular/core/testing';

import { Language } from './language';

describe('Language', () => {
  it('changes the headers and the dates to Italian, and back', async () => {
    const fixture = TestBed.createComponent(Language);
    await fixture.whenStable();
    const example = fixture.nativeElement as HTMLElement;
    const change = () => {
      example.querySelector<HTMLButtonElement>('.example-bar button')!.click();
      return fixture.whenStable();
    };
    expect(example.textContent).toContain('Mar 6, 2017');

    await change();
    expect(example.textContent).toContain('Assunzione');
    expect(example.textContent).toContain('6 mar 2017');

    await change();
    expect(example.textContent).toContain('Hired');
    expect(example.textContent).toContain('Mar 6, 2017');
  });
});
