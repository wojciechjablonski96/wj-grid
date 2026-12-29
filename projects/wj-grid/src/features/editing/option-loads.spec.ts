import type { WjGridEditorOption } from '../../core/model/wj-grid-editor-base';
import { OptionLoads } from './option-loads';

/* The options of a list that a function of the app gives (#786, D2). */

interface Question {
  readonly search: string;
  readonly abortSignal: AbortSignal;
  answer(options: unknown): void;
  fail(reason: unknown): void;
}

const ANCONA: WjGridEditorOption = { value: 1, label: 'Ancona' };
const MILAN: WjGridEditorOption = { value: 2, label: 'Milan' };

let questions: Question[];
let events: string[];
let failures: unknown[];
let loads: OptionLoads;

function make(load?: () => never): void {
  loads = new OptionLoads({
    load:
      load ??
      (({ search }, abortSignal) =>
        new Promise((resolve, reject) => {
          const answer = resolve as (options: unknown) => void;
          questions.push({ search, abortSignal, answer, fail: reject });
        })),
    onSlow: () => events.push('slow'),
    onSettled: () => events.push(loads.status()),
    onFailure: (reason) => failures.push(reason),
  });
}

const asked = (): string[] => questions.map(({ search }) => search);
const pass = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  questions = [];
  events = [];
  failures = [];
  make();
});

afterEach(() => {
  loads.stop();
  vi.useRealTimers();
});

describe('OptionLoads: when it asks', () => {
  it('is loading before the first question', () => {
    expect(loads.status()).toBe('loading');
    expect(asked()).toEqual([]);
  });

  it('asks the first question at once, and the next ones when typing rests', async () => {
    loads.want('');
    expect(asked()).toEqual(['']);
    loads.want('m');
    await pass(200);
    loads.want('mi');
    await pass(299);
    expect(asked()).toEqual(['']);
    await pass(1);
    expect(asked()).toEqual(['', 'mi']);
  });

  it('lets typing rest first when an input method composes the first text', async () => {
    loads.want('n', 'composed');
    await pass(200);
    loads.want('ni', 'composed');
    await pass(299);
    expect(asked()).toEqual([]);
    await pass(1);
    expect(asked()).toEqual(['ni']);
  });

  it('does not ask again for the text it is asking for', async () => {
    loads.want('m');
    loads.want('m');
    await pass(1000);
    expect(asked()).toEqual(['m']);
    expect(questions[0].abortSignal.aborted).toBe(false);
  });

  it('asks at once when it is told to, once', async () => {
    loads.want('');
    loads.want('m');
    loads.askNow();
    loads.askNow();
    await pass(1000);
    expect(asked()).toEqual(['', 'm']);
  });
});

describe('OptionLoads: answers', () => {
  it('has the options of the answer', async () => {
    loads.want('');
    questions[0].answer([ANCONA]);
    await pass(0);
    expect(loads.status()).toBe('here');
    expect(loads.options()).toEqual([ANCONA]);
    expect(events).toEqual(['here']);
  });

  it('gives up a question when another text is wanted, and drops its answer', async () => {
    loads.want('');
    loads.want('m');
    expect(questions[0].abortSignal.aborted).toBe(true);
    questions[0].answer([ANCONA]);
    await pass(0);
    expect(loads.status()).toBe('loading');
    expect(events).toEqual([]);
  });

  it('shows the last answer again without a question', async () => {
    loads.want('m');
    questions[0].answer([MILAN]);
    await pass(0);
    loads.want('mx');
    expect(loads.status()).toBe('loading');
    loads.want('m');
    expect(loads.status()).toBe('here');
    await pass(1000);
    expect(asked()).toEqual(['m']);
  });

  it('takes an answer that comes within the call', () => {
    loads = new OptionLoads({
      load: () => ({
        subscribe: (observer) => {
          observer.next([MILAN]);
          return { unsubscribe: () => events.push('unsubscribed') };
        },
      }),
      onSlow: () => events.push('slow'),
      onSettled: () => events.push('settled'),
      onFailure: (reason) => failures.push(reason),
    });
    loads.want('');
    expect(loads.options()).toEqual([MILAN]);
    expect(events).toEqual(['settled', 'unsubscribed']);
  });

  it('says that an answer is slow after 500 ms, once', async () => {
    loads.want('');
    await pass(499);
    expect(events).toEqual([]);
    await pass(1000);
    expect(events).toEqual(['slow']);
  });

  it('does not say it of an answer that is there', async () => {
    loads.want('');
    questions[0].answer([]);
    await pass(1000);
    expect(events).toEqual(['here']);
  });
});

describe('OptionLoads: failures and the end', () => {
  it('hands a failure on, and asks again when it is told to', async () => {
    loads.want('m');
    questions[0].fail('down');
    await pass(0);
    expect(loads.status()).toBe('failed');
    expect(failures).toEqual(['down']);
    expect(events).toEqual(['failed']);

    loads.askNow();
    expect(loads.status()).toBe('loading');
    questions[1].answer([MILAN]);
    await pass(0);
    expect(asked()).toEqual(['m', 'm']);
    expect(loads.status()).toBe('here');
  });

  it('keeps the last answer through a failure', async () => {
    loads.want('');
    questions[0].answer([ANCONA]);
    await pass(0);
    loads.want('m');
    await pass(300);
    questions[1].fail('down');
    await pass(0);
    loads.want('');
    expect(loads.status()).toBe('here');
    expect(asked()).toEqual(['', 'm']);
  });

  it('takes a function that throws, and an answer that is not a list, for a failure', async () => {
    loads.want('');
    questions[0].answer({ items: [] });
    await pass(0);
    expect(loads.status()).toBe('failed');
    expect(String(failures[0])).toContain('list');

    make(() => {
      throw new Error('thrown');
    });
    loads.want('');
    expect(loads.status()).toBe('failed');
    expect(String(failures[1])).toContain('thrown');
  });

  it('asks and says nothing after the end', async () => {
    loads.want('');
    loads.stop();
    expect(questions[0].abortSignal.aborted).toBe(true);
    make();
    loads.want('a');
    loads.want('b');
    loads.stop();
    await pass(1000);
    expect(asked()).toEqual(['', 'a']);
    expect(events).toEqual([]);
  });
});
