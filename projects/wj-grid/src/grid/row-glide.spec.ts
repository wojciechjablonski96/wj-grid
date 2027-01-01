import { TestBed } from '@angular/core/testing';
import { cell, pointerOn, press, settle, useGrid } from './testing/grid-dom';
import { MOUSE, mouseDown, release } from './testing/mouse';
import {
  RowsHost,
  grabRow,
  handleOf,
  heightOn,
  lifted,
  line,
  rowOf,
  settleFrames,
  tasks,
  topOf,
} from './testing/row-dragging';
import { finishTransitions } from './testing/transitions';

/*
 * How a drag of rows ends (#947, D8): what is seen elsewhere glides to its place. The specs hold
 * each glide at its start, so what they read does not depend on how fast the browser is.
 */

interface Glide {
  readonly element: HTMLElement;
  readonly animation: Animation;
}

let host: RowsHost;
let glides: Glide[];

beforeEach(() => {
  glides = [];
  const animate = Element.prototype.animate;
  vi.spyOn(Element.prototype, 'animate').mockImplementation(function (
    this: Element,
    keyframes,
    options,
  ) {
    const animation = animate.call(this, keyframes, options);
    animation.pause();
    glides.push({ element: this as HTMLElement, animation });
    return animation;
  });
});

afterEach(() => vi.restoreAllMocks());

async function setUp(configure: (h: RowsHost) => void = () => undefined): Promise<void> {
  const fixture = TestBed.createComponent(RowsHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

/** What glides now. */
const gliding = (): HTMLElement[] =>
  glides.filter(({ animation }) => animation.playState === 'paused').map(({ element }) => element);

/** Takes the glides to their end, and says so to who waits for it. */
async function finishAll(): Promise<void> {
  glides.forEach(({ animation }) => animation.finish());
  await settleFrames();
}

/** Drags `b` over `d` and waits until the others have made room. */
async function dragDown(): Promise<number> {
  await grabRow('b', heightOn(rowOf('d'), 'lower'));
  finishTransitions();
  return topOf(rowOf('b'));
}

function expectAtRest(id: string): void {
  expect(lifted()).toEqual([]);
  expect(gliding()).toEqual([]);
  expect(rowOf(id).style.translate).toBe('');
}

describe('WjGrid row drag: how it ends (#947, D8)', () => {
  it('glides only the held row from the pointer when the app writes the order', async () => {
    await setUp();
    const d = topOf(rowOf('d'));
    const seen = await dragDown();

    await release();

    expect(host.rows().map(({ id }) => id)).toEqual([...'acdbe']);
    expect(gliding()).toEqual([rowOf('b')]);
    expect(topOf(rowOf('b'))).toBeCloseTo(seen, 0);
    expect(lifted()).toEqual([rowOf('b')]);
    expect(line()).toBeNull();
    await finishAll();
    expect(topOf(rowOf('b'))).toBeCloseTo(d, 0);
    expectAtRest('b');
  });

  it.each<[string, () => Promise<unknown>]>([
    ['Escape', () => press('{Escape}')],
    [
      'an app that refuses',
      () => {
        host.answer = 'never';
        return release();
      },
    ],
    [
      'a pointer that is lost',
      async () => {
        pointerOn(document.body, 'pointercancel', { ...MOUSE, buttons: 0 });
        await settle();
      },
    ],
  ])('glides all home after %s', async (_, end) => {
    await setUp();
    const places = [...'abcde'].map((id) => topOf(rowOf(id)));
    const seen = await dragDown();
    const c = topOf(rowOf('c'));

    await end();

    expect(new Set(gliding())).toEqual(new Set([rowOf('b'), rowOf('c'), rowOf('d')]));
    expect(topOf(rowOf('b'))).toBeCloseTo(seen, 0);
    expect(topOf(rowOf('c'))).toBeCloseTo(c, 0);
    await finishAll();
    [...'abcde'].forEach((id, index) => expect(topOf(rowOf(id))).toBeCloseTo(places[index], 0));
    expectAtRest('b');
  });

  it('changes the order without a glide when the app answers later', async () => {
    await setUp((h) => (h.answer = 'later'));
    await dragDown();
    await release();
    expect(gliding()).toContain(rowOf('c'));
    await finishAll();
    host.write();
    await settle();
    expect(host.rows().map(({ id }) => id)).toEqual([...'acdbe']);
    expectAtRest('b');
  });

  it('glides the open detail with its row', async () => {
    await setUp((h) => {
      h.hasDetails.set(true);
      // All rows in view: near an edge the grid would scroll for as long as the drag lasts.
      h.height.set(40);
    });
    cell(3, 1).querySelector<HTMLElement>('[data-wj-grid-detail-toggle]')!.click();
    await settleFrames();
    await dragDown();
    await settleFrames();
    await release();
    const detail = rowOf('b').nextElementSibling as HTMLElement;
    expect(detail.classList).toContain('row-detail');
    expect(lifted()).toEqual([rowOf('b'), detail]);
    expect(topOf(detail)).toBeCloseTo(rowOf('b').getBoundingClientRect().bottom, 0);
    await finishAll();
    expectAtRest('b');
  });

  it.each<[string, () => void]>([
    ['a sort comes', () => host.sort.set([{ columnId: 'id', direction: 'asc' }])],
    ['the held row goes', () => host.rows.set(tasks('acde'))],
    ['the app sets a state', () => host.api.setState({})],
    ['cards come', () => host.cards.set(true)],
  ])('puts everything down at once when %s', async (_, end) => {
    await setUp();
    await dragDown();
    end();
    await settleFrames();
    expect(gliding()).toEqual([]);
    expect(lifted()).toEqual([]);
    expect(line()).toBeNull();
    const rows = Array.from(document.querySelectorAll<HTMLElement>('.sizer > .row'));
    expect(rows.every((row) => row.style.translate === '')).toBe(true);
  });

  it('ends its glides when a row is dragged again', async () => {
    await setUp();
    await dragDown();
    await release();
    mouseDown(handleOf('c'));
    await release();
    expect(gliding()).toEqual([rowOf('b')]);

    await grabRow('c', heightOn(rowOf('d'), 'upper'));

    expect(gliding()).toEqual([]);
    expect(lifted()).toEqual([rowOf('c')]);
  });

  it('leaves nothing behind when the grid goes', async () => {
    const fixture = TestBed.createComponent(RowsHost);
    useGrid(fixture);
    await settle();
    await dragDown();
    const row = rowOf('b');
    fixture.destroy();
    expect(row.classList).not.toContain('wj-grid-lifted');
    expect(glides).toEqual([]);
  });

  it.each(['(prefers-reduced-motion: reduce)', '(forced-colors: active)'])(
    'does not glide with %s',
    async (query) => {
      const original = globalThis.matchMedia;
      vi.spyOn(globalThis, 'matchMedia').mockImplementation((asked) =>
        asked === query ? ({ matches: true } as MediaQueryList) : original.call(globalThis, asked),
      );
      await setUp();
      await dragDown();
      await release();
      expect(glides).toEqual([]);
      expectAtRest('b');
    },
  );
});
