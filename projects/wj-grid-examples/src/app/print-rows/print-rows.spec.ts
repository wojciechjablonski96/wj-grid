import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { PrintRows } from './print-rows';

describe('PrintRows', () => {
  let fixture: ComponentFixture<PrintRows>;
  let example: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(PrintRows);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  /** Presses "Print…" in a browser that answers as told: nothing goes to a printer. */
  async function print(answer: (view: Window) => void): Promise<number> {
    example.querySelector('button')!.click();
    const frame = document.querySelector<HTMLIFrameElement>('body > iframe')!;
    const view = frame.contentWindow!;
    const rows = await new Promise<number>((done) => {
      view.print = () => {
        done(view.document.querySelectorAll('tbody tr').length);
        answer(view);
      };
    });
    await fixture.whenStable();
    frame.remove();
    return rows;
  }

  const failure = (): string => example.querySelector('[role=status]')!.textContent.trim();

  it('prints the groups with their products', async () => {
    const rows = await print((view) => {
      view.dispatchEvent(new Event('beforeprint'));
      view.dispatchEvent(new Event('afterprint'));
    });
    expect(rows).toBeGreaterThanOrEqual(11);
    expect(failure()).toBe('');
  });

  it('says when the browser cannot print', async () => {
    await print(() => {
      throw new Error('blocked');
    });
    await vi.waitFor(() => expect(failure()).toBe('This browser cannot print it.'));
  });
});
