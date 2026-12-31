import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { ModelState } from './model-state';

describe('ModelState', () => {
  let fixture: ComponentFixture<ModelState>;
  let example: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(ModelState);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  function button(text: string): HTMLButtonElement | undefined {
    return [...example.querySelectorAll('button')].find(
      (each) => each.textContent?.trim() === text,
    );
  }

  /** Clicks the button, and waits for the answer and for the table. */
  async function click(text: string): Promise<void> {
    button(text)!.click();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  function words(): string | undefined {
    return example.querySelector('[role=status]')?.textContent?.trim();
  }

  function products(): readonly (string | undefined)[] {
    return [...example.querySelectorAll('[role=rowheader]')].map((cell) =>
      cell.textContent?.trim(),
    );
  }

  it('sorts and filters by the answer, and says it', async () => {
    await click('Lights, the cheapest first');
    expect(products()).toEqual(['Tin candle cup', 'Paper lantern', 'Ash desk lamp']);
    expect(words()).toBe('Sorted by Price, ascending. Kind: Light');
  });

  it('groups by the answer', async () => {
    await click('What is nearly sold out, by kind?');
    expect(products()).toEqual([
      'Light (1)',
      'Tin candle cup',
      'Seat (2)',
      'Birch stool',
      'Felt cushion',
    ]);
    expect(words()).toBe('Stock: less than 5. Grouped by Kind');
  });

  it('replaces the filters of the answer before', async () => {
    await click('Lights, the cheapest first');
    await click('What is nearly sold out, by kind?');
    expect(products()).toEqual([
      'Light (1)',
      'Tin candle cup',
      'Seat (2)',
      'Felt cushion',
      'Birch stool',
    ]);
    expect(words()).toBe('Kind: filter removed. Stock: less than 5. Grouped by Kind');
  });

  it('shows no row when nothing is found', async () => {
    await click('Is there anything over €500?');
    expect(products()).toEqual([]);
    expect(words()).toBe('Price: more than 500');
  });

  it('says what the model could not do', async () => {
    await click('The newest, with their reviews');
    expect(products()[0]).toBe('Tin candle cup');
    expect(words()).toBe('Sorted by Since, descending. The table has no reviews.');
  });

  it('uses nothing of a wrong answer, and keeps the way back', async () => {
    await click('Lights, the cheapest first');
    const before = products();
    await click('Sort them by colour');
    expect(products()).toEqual(before);
    expect(words()).toBe('That did not work: nothing changed.');
    expect(button('Undo')).toBeDefined();
  });

  it('says that there is nothing to change', async () => {
    await click('Lights, the cheapest first');
    await click('Lights, the cheapest first');
    expect(words()).toBe('The table shows that already.');
    expect(button('Undo')).toBeDefined();
  });

  it('goes back to the table before, and keeps the focus near', async () => {
    const before = products();
    expect(button('Undo')).toBeUndefined();
    await click('Lights, the cheapest first');
    await click('Undo');
    expect(products()).toEqual(before);
    expect(words()).toBe('The table is as it was before.');
    expect(button('Undo')).toBeUndefined();
    expect(document.activeElement).toBe(example.querySelector('[role=status]'));
  });

  it('has nothing to undo once people change the table', async () => {
    await click('Lights, the cheapest first');
    const headers = [...example.querySelectorAll<HTMLElement>('[role=columnheader]')];
    headers.find((each) => each.textContent?.includes('Stock'))!.click();
    await fixture.whenStable();
    expect(button('Undo')).toBeUndefined();
  });
});
