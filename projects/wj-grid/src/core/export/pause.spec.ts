import { Pause } from './pause';

describe('a pause in long work', () => {
  let now = 0;

  beforeEach(() => {
    now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is not due before the page has waited for 50 ms', () => {
    const pause = new Pause();
    now += 49;
    expect(pause.ifDue()).toBeUndefined();
    now += 1;
    expect(pause.ifDue()).toBeDefined();
  });

  it('gives the page a turn, not only what already waits for a promise', async () => {
    const pause = new Pause();
    now += 50;
    let hasTurn = false;
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      hasTurn = true;
      port1.close();
    };
    port2.postMessage(undefined);
    await pause.ifDue();
    expect(hasTurn).toBe(true);
  });

  it('counts again from its end', async () => {
    const pause = new Pause();
    now += 60;
    const over = pause.ifDue();
    now += 500;
    await over;
    now += 49;
    expect(pause.ifDue()).toBeUndefined();
  });
});
