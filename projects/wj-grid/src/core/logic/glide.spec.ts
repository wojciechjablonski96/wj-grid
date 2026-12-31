import { Glides, waysBetween } from './glide';

describe('waysBetween', () => {
  it('has the way back to where each thing was, but of what is new or still', () => {
    const from = new Map([
      ['moved', 10],
      ['still', 20],
      ['nudged', 30],
      ['gone', 40],
    ]);
    const now = new Map([
      ['moved', 50],
      ['still', 20],
      ['nudged', 30.5],
      ['new', 60],
    ]);

    expect(waysBetween(from, now)).toEqual(new Map([['moved', -40]]));
  });
});

describe('Glides', () => {
  let element: HTMLElement;
  let glides: Glides;
  const done = vi.fn();

  beforeEach(() => {
    done.mockClear();
    glides = new Glides();
    element = document.createElement('div');
    document.body.append(element);
  });

  afterEach(() => element.remove());

  it('starts where the element was seen and ends at its place', () => {
    const { left, top } = element.getBoundingClientRect();
    glides.start(element, { x: 30, y: -20 });
    const [animation] = element.getAnimations();
    animation.pause();

    const start = element.getBoundingClientRect();
    expect([start.left - left, start.top - top]).toEqual([30, -20]);

    animation.finish();
    expect(element.getBoundingClientRect().left).toBe(left);
  });

  it('says once that an element is there, also when the glides stop after it', async () => {
    glides.start(element, { x: 30 }, done);
    element.getAnimations()[0].finish();
    await expect.poll(() => done.mock.calls.length).toBe(1);

    glides.stop();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('says once that an element is there when they stop before its end is told', async () => {
    glides.start(element, { x: 30 }, done);
    // The browser tells the end of a glide in a later step.
    element.getAnimations()[0].finish();
    glides.stop();
    expect(done).toHaveBeenCalledTimes(1);

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('puts every element at its place at once when they stop', () => {
    const { left } = element.getBoundingClientRect();
    glides.start(element, { x: 30 }, done);

    glides.stop();

    expect(done).toHaveBeenCalledTimes(1);
    expect(element.getAnimations()).toEqual([]);
    expect(element.getBoundingClientRect().left).toBe(left);
  });
});
