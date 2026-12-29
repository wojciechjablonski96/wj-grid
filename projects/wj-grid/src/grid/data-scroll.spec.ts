import { Injector, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DataScroll } from './data-scroll';

/*
 * The data scroll and the scroll of the host (#605, D4 and D5), on a plain box: a top block of
 * 100 px and 2000 px of rows in 80 px.
 */

const BLOCK = 100;

let host: HTMLElement;

beforeEach(() => {
  host = document.createElement('div');
  host.style.cssText = 'height: 80px; overflow: auto; overflow-anchor: none;';
  host.innerHTML = `<div class="table">
    <div class="stuck-top" style="height: ${BLOCK}px"><button>Header</button></div>
    <div class="sizer" style="height: 2000px"><button>Row</button></div>
  </div>`;
  document.body.append(host);
});

afterEach(() => host.remove());

function setUp() {
  const scrollTop = signal(0);
  const bodyStart = signal(0);
  const scrolled = vi.fn(() => scrollTop.set(host.scrollTop));
  const scroll = new DataScroll({
    host,
    injector: TestBed.inject(Injector),
    scrollTop,
    bodyStart,
    scrolled,
  });
  const scrollHost = (px: number) => {
    host.scrollTop = px;
    scrollTop.set(host.scrollTop);
  };
  const setStart = (px: number) => {
    bodyStart.set(px);
    scroll.bodyStartChanges();
  };
  return { scroll, scrollTop, bodyStart, scrolled, scrollHost, setStart };
}

function render(): void {
  TestBed.tick();
}

function focus(part: string): void {
  host.querySelector<HTMLElement>(`${part} button`)!.focus({ preventScroll: true });
}

describe('DataScroll (#605)', () => {
  it('is the scroll of the host while the top block sticks', () => {
    const { scroll, scrollHost } = setUp();
    scrollHost(300);
    expect(scroll.top()).toBe(300);
    expect(scroll.read()).toBe(300);

    scroll.write(500);
    expect(host.scrollTop).toBe(500);
  });

  it('does not lose the fraction the browser drops, write after write (#789, D14)', () => {
    const { scroll, scrollHost } = setUp();
    scrollHost(300);
    for (let i = 0; i < 100; i++) {
      scroll.write(scroll.read() + 0.4);
    }
    expect(scroll.read()).toBeCloseTo(340);
    expect(Math.abs(host.scrollTop - 340)).toBeLessThanOrEqual(1);
  });

  it('is where the user scrolled to after a write, and where the rows end (#789, D14)', () => {
    const { scroll, scrollHost } = setUp();
    scroll.write(300.4);
    scrollHost(310);
    expect(scroll.read()).toBe(310);

    scroll.write(5000.4);
    expect(scroll.read()).toBe(host.scrollHeight - host.clientHeight);
  });

  it('keeps the data scroll when the block unsticks and when it sticks again', () => {
    const { scroll, scrollTop, scrolled, scrollHost, setStart } = setUp();
    scrollHost(300);

    setStart(BLOCK);
    expect(scroll.top()).toBe(300);
    expect(scrollTop()).toBe(400);
    render();
    expect(host.scrollTop).toBe(400);
    expect(scroll.read()).toBe(300);
    expect(scrolled).toHaveBeenCalledOnce();

    setStart(0);
    render();
    expect(host.scrollTop).toBe(300);
    expect(scroll.read()).toBe(300);
  });

  it('keeps it through two changes in one turn', () => {
    const { scroll, scrollHost, setStart } = setUp();
    scrollHost(300);
    setStart(BLOCK);
    setStart(BLOCK + 40);
    expect(scroll.top()).toBe(300);
    render();
    expect(host.scrollTop).toBe(440);
  });

  it('reads the drawn position while a new block height is not drawn yet', () => {
    const { scroll, bodyStart, scrollHost } = setUp();
    scrollHost(300);
    bodyStart.set(BLOCK);
    expect(scroll.read()).toBe(300);
  });

  it('lets a target written in the same render win, and moves it once', () => {
    const { scroll, scrollHost, setStart } = setUp();
    scrollHost(300);
    setStart(BLOCK);
    scroll.write(700);
    render();
    expect(host.scrollTop).toBe(700 + BLOCK);
    expect(scroll.read()).toBe(700);
  });

  it('draws and keeps the target of a switch when the block changes with it', () => {
    const { scroll, scrollHost, setStart } = setUp();
    scrollHost(300);
    scroll.drawAt(700);
    setStart(BLOCK);
    expect(scroll.top()).toBe(700);
    render();
    expect(scroll.read()).toBe(700);
  });

  it('stays at the start, with the block in view', () => {
    const { scroll, setStart } = setUp();
    setStart(BLOCK);
    render();
    expect(host.scrollTop).toBe(0);
    expect(scroll.top()).toBe(-BLOCK);
    expect(scroll.read()).toBe(-BLOCK);

    scroll.write(-BLOCK - 1);
    expect(host.scrollTop).toBe(0);
  });

  it('leaves the start to keep a focused row in view', () => {
    const { setStart } = setUp();
    focus('.sizer');
    setStart(BLOCK);
    render();
    expect(host.scrollTop).toBe(BLOCK);
  });

  it('shows the focused element of a block that would go out of view', () => {
    const { scrollHost, setStart } = setUp();
    scrollHost(300);
    focus('.stuck-top');
    setStart(BLOCK);
    render();
    expect(host.scrollTop).toBeLessThan(BLOCK);
  });

  it('shows it too when another target wins', () => {
    const { scroll, scrollHost, setStart } = setUp();
    scrollHost(300);
    focus('.stuck-top');
    setStart(BLOCK);
    scroll.write(700);
    render();
    expect(host.scrollTop).toBeLessThan(BLOCK);
  });

  it('leaves the user who scrolled away from a focused header there', () => {
    const { scrollHost, setStart } = setUp();
    setStart(BLOCK);
    focus('.stuck-top');
    scrollHost(400);
    setStart(BLOCK + 40);
    render();
    expect(host.scrollTop).toBe(440);
  });

  it('is where it was when a grid hidden while low is shown tall enough for the block', () => {
    const { scroll, scrollHost, setStart } = setUp();
    scrollHost(300);
    setStart(BLOCK);
    render();

    host.style.display = 'none';
    setStart(0);
    host.style.display = '';
    host.scrollTop = 400;
    scroll.bodyStartChanges();
    render();
    expect(host.scrollTop).toBe(300);
    expect(scroll.read()).toBe(300);
  });

  it('is where it was when a hidden grid is shown again', () => {
    const { scroll, scrollHost, setStart } = setUp();
    scrollHost(300);
    setStart(BLOCK);
    render();

    host.style.display = 'none';
    setStart(0);
    render();
    host.style.display = '';
    host.scrollTop = 400;
    setStart(BLOCK);
    render();
    expect(host.scrollTop).toBe(400);
    expect(scroll.read()).toBe(300);
  });
});
