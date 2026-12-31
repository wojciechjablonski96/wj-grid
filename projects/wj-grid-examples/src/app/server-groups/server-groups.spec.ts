import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { ServerGroups } from './server-groups';

describe('ServerGroups', () => {
  let fixture: ComponentFixture<ServerGroups>;
  let example: HTMLElement;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fixture = TestBed.createComponent(ServerGroups);
    example = fixture.nativeElement as HTMLElement;
    await serverAnswers();
  });

  afterEach(() => vi.useRealTimers());

  async function serverAnswers(): Promise<void> {
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(1000);
    fixture.detectChanges();
  }

  const rowSaying = (text: string): HTMLElement | undefined =>
    [...example.querySelectorAll<HTMLElement>('[role=row]')].find((row) =>
      row.textContent.includes(text),
    );

  /** Opens the group by its label. */
  async function open(label: string): Promise<void> {
    rowSaying(label)!.querySelector<HTMLElement>('[data-wj-grid-row-group-label]')!.click();
    await serverAnswers();
  }

  it('shows the cities, with the number of their orders', () => {
    expect(rowSaying('Bergen')!.textContent).toContain('78');
    expect(rowSaying('Packed')).toBeUndefined();
  });

  it('reads the groups and the orders of what is opened', async () => {
    await open('Bergen');
    expect(rowSaying('Packed')!.textContent).toContain('26');
    await open('Packed');
    expect(rowSaying('Birch')).toBeDefined();
  });

  it('offers to try again in the group that did not come', async () => {
    const down = example.querySelector<HTMLInputElement>('input[type=checkbox]')!;
    down.click();
    await open('Bergen');
    expect(rowSaying('Packed')).toBeUndefined();
    down.click();
    rowSaying('Try again')!.querySelector<HTMLElement>('wj-grid-content-gap')!.click();
    await serverAnswers();
    expect(rowSaying('Packed')).toBeDefined();
  });
});
