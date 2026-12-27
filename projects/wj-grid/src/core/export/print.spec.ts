import type { WjGridTable, WjGridTableRow } from '../model/wj-grid-table';
import { wjGridPrint } from './print';

/* The frame a table is printed from, and its end (#291, D2, D9 and D10). */

const row: WjGridTableRow = { kind: 'row', level: 0, isOpen: true, cells: [{ text: 'Ada' }] };
const TABLE: WjGridTable = {
  locale: 'en',
  isRtl: false,
  columns: [{ id: 'name', header: 'Name', width: 5 }],
  rows: [row],
};

const frames = (): readonly HTMLIFrameElement[] => [
  ...document.querySelectorAll<HTMLIFrameElement>('body > iframe[tabindex="-1"]'),
];

describe('wjGridPrint (#291)', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));

  afterEach(() => {
    vi.useRealTimers();
    frames().forEach((frame) => frame.remove());
  });

  /** Prints with a `print` of the test, which must be there before the frame has loaded. */
  function printWith(
    print: ((view: Window) => void) | undefined,
    table = TABLE,
  ): { readonly end: Promise<unknown>; readonly view: Window } {
    const end = wjGridPrint(table).then(
      () => 'printed',
      (error: Error) => error,
    );
    const view = frames().at(-1)!.contentWindow!;
    Object.defineProperty(view, 'print', { value: print && (() => print(view)) });
    return { end, view };
  }

  const say = (view: Window, ...events: readonly string[]): void =>
    events.forEach((event) => view.dispatchEvent(new Event(event)));

  it('prints the table in a frame of its own, then removes it', async () => {
    let printed: string | null = null;
    const { end } = printWith((view) => {
      printed = view.document.querySelector('td')!.textContent;
      say(view, 'beforeprint', 'afterprint');
    });
    expect(await end).toBe('printed');
    expect(printed).toBe('Ada');
    // A phone may still read it.
    expect(frames()).toHaveLength(1);
    vi.advanceTimersByTime(60_000);
    expect(frames()).toHaveLength(0);
  });

  it('waits for a dialog that stays open', async () => {
    const { end, view } = printWith((of) => say(of, 'beforeprint'));
    let isOver = false;
    void end.then(() => (isOver = true));
    await vi.advanceTimersByTimeAsync(600_000);
    expect(isOver).toBe(false);
    say(view, 'afterprint');
    expect(await end).toBe('printed');
  });

  it.each([
    ['says nothing', () => undefined],
    [
      'fails',
      () => {
        throw new Error('blocked');
      },
    ],
    ['cannot print', undefined],
  ])('is rejected, and leaves nothing, where the browser %s', async (_, print) => {
    const { end } = printWith(print);
    await vi.advanceTimersByTimeAsync(3000);
    expect(String(await end)).toContain('wj-grid: the browser did not print');
    expect(frames()).toHaveLength(0);
  });

  it('is rejected, with the reason, in a browser without constructed style sheets', async () => {
    const end = wjGridPrint(TABLE).catch((error: Error) => error);
    Object.defineProperty(frames()[0].contentWindow!, 'CSSStyleSheet', { value: undefined });
    expect(await end).toMatchObject({ cause: expect.any(Error) });
    expect(frames()).toHaveLength(0);
  });

  it('is rejected for a table without columns', async () => {
    await expect(wjGridPrint({ ...TABLE, columns: [] })).rejects.toThrow('without columns');
    expect(frames()).toHaveLength(0);
  });

  it('prints the table as it was when asked', async () => {
    const rows = [row];
    const columns = [...TABLE.columns];
    let count = 0;
    const { end } = printWith(
      (view) => {
        count = view.document.querySelectorAll('td, thead th').length;
        say(view, 'beforeprint', 'afterprint');
      },
      { ...TABLE, rows, columns },
    );
    rows.push(row);
    columns.push(TABLE.columns[0]);
    await end;
    expect(count).toBe(2);
  });

  it('leaves the focus where it is, and is out of the way', async () => {
    const button = document.createElement('button');
    document.body.append(button);
    button.focus();
    const { end } = printWith((view) => say(view, 'beforeprint', 'afterprint'));
    await end;
    expect(document.activeElement).toBe(button);
    expect(frames()[0].getBoundingClientRect().width).toBe(0);
    button.remove();
  });
});
