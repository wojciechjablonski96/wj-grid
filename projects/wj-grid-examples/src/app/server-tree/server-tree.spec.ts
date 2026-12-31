import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { ServerTree } from './server-tree';

describe('ServerTree', () => {
  let fixture: ComponentFixture<ServerTree>;
  let example: HTMLElement;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fixture = TestBed.createComponent(ServerTree);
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

  async function open(name: string): Promise<void> {
    rowSaying(name)!.querySelector<HTMLElement>('[data-wj-grid-tree-toggle]')!.click();
    await serverAnswers();
  }

  const checkboxOf = (name: string): HTMLInputElement =>
    rowSaying(name)!.querySelector<HTMLInputElement>('input[type=checkbox]')!;

  it('shows what is at the top, and reads a folder that is opened', async () => {
    expect(rowSaying('Budget.xlsx')).toBeDefined();
    expect(rowSaying('Insurance.pdf')).toBeUndefined();
    await open('Contracts');
    expect(rowSaying('Insurance.pdf')).toBeDefined();
  });

  it('has no button on an empty folder', () => {
    expect(rowSaying('Drafts')!.querySelector('[data-wj-grid-tree-toggle]')).toBeNull();
  });

  it('ticks what comes in a ticked folder', async () => {
    checkboxOf('Contracts').click();
    await open('Contracts');
    expect(checkboxOf('Insurance.pdf').checked).toBe(true);
  });

  it('offers to try again in the folder that did not come', async () => {
    const down = example.querySelector<HTMLInputElement>('.example-bar input')!;
    down.click();
    await open('Contracts');
    expect(rowSaying('Insurance.pdf')).toBeUndefined();
    down.click();
    rowSaying('Try again')!.querySelector<HTMLElement>('wj-grid-content-gap')!.click();
    await serverAnswers();
    expect(rowSaying('Insurance.pdf')).toBeDefined();
  });
});
