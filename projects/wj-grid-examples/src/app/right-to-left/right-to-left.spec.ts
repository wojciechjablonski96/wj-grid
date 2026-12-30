import { TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';

import { RightToLeft } from './right-to-left';

describe('RightToLeft', () => {
  it('puts the first column on the right, and on the left when it is turned', async () => {
    const fixture = TestBed.createComponent(RightToLeft);
    await fixture.whenStable();
    const example = fixture.nativeElement as HTMLElement;
    const isNameBeforeHours = () => {
      const [name, hours] = example.querySelectorAll('[role=columnheader]');
      return name.getBoundingClientRect().left < hours.getBoundingClientRect().left;
    };
    await expect.poll(isNameBeforeHours).toBe(false);

    await userEvent.click(example.querySelector('.example-bar button')!);
    await expect.poll(isNameBeforeHours).toBe(true);
  });
});
