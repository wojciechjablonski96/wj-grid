import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SearchOptions } from './search-options';

const COUNTRY = 1;
const CUSTOMER = 2;

describe('SearchOptions', () => {
  let fixture: ComponentFixture<SearchOptions>;
  let example: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(SearchOptions);
    await fixture.whenStable();
    example = fixture.nativeElement as HTMLElement;
  });

  const firstRow = (column: number): HTMLElement =>
    example.querySelector<HTMLElement>(`[data-row="1"][data-col="${column}"]`)!;

  const options = (): string[] =>
    [...example.querySelectorAll('[role=option]')].map((option) => option.textContent.trim());

  async function press(key: string): Promise<void> {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();
  }

  async function search(column: number, text: string): Promise<void> {
    firstRow(column).focus();
    await press('F2');
    const field = example.querySelector<HTMLInputElement>('[role=combobox]')!;
    field.value = text;
    field.dispatchEvent(new InputEvent('input', { bubbles: true }));
    await fixture.whenStable();
  }

  it('finds a country in the list', async () => {
    expect(firstRow(COUNTRY).textContent.trim()).toBe('Portugal');
    await search(COUNTRY, 'land');
    expect(options()).toEqual(['Finland', 'Ireland', 'Netherlands', 'Poland']);
    await press('Enter');
    expect(firstRow(COUNTRY).textContent.trim()).toBe('Finland');
  });

  it('finds a customer on the server, and shows its name', async () => {
    expect(firstRow(CUSTOMER).textContent.trim()).toBe('Alder Library');
    await search(CUSTOMER, 'maple h');
    await vi.waitFor(() => expect(options()).toEqual(['Maple Hotel']), { timeout: 3000 });
    await press('Enter');
    expect(firstRow(CUSTOMER).textContent.trim()).toBe('Maple Hotel');
  });
});
