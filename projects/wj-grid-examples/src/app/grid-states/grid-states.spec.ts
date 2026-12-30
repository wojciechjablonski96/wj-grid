import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { bareButtons } from '../testing/bare-buttons';
import { GridStates } from './grid-states';

describe('GridStates', () => {
  let fixture: ComponentFixture<GridStates>;
  let example: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(GridStates);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  async function show(state: string): Promise<void> {
    const labels = [...example.querySelectorAll('label')];
    labels.find((label) => label.textContent.trim() === state)!.click();
    await fixture.whenStable();
  }

  it('says that there is nothing', async () => {
    await show('Empty');
    expect(example.querySelector('wj-grid')!.textContent).toContain('Nobody works here yet.');
  });

  it('says that it waits', async () => {
    await show('Loading');
    expect(example.querySelector('[role=grid]')!.getAttribute('aria-busy')).toBe('true');
    expect(example.querySelector('wj-grid')!.textContent).toContain('Reading the people…');
  });

  it('offers to try again after a failure', async () => {
    await show('Error');
    const retry = [...example.querySelectorAll('button')].find((button) =>
      button.textContent.includes('Try again'),
    )!;
    expect(bareButtons(example)).toEqual([]);
    retry.click();
    await fixture.whenStable();
    expect(example.textContent).toContain('Amara Osei');
  });
});
