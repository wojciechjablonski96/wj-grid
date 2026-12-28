import { UserScroll } from './user-scroll';

describe('UserScroll (#740)', () => {
  let box: HTMLElement;
  let content: HTMLElement;

  beforeEach(() => {
    box = document.createElement('div');
    box.style.cssText = 'width: 100px; overflow: auto';
    content = document.createElement('div');
    content.style.cssText = 'width: 500px; height: 10px';
    box.append(content);
    document.body.append(box);
  });

  afterEach(() => box.remove());

  for (const [dir, forward] of [
    ['ltr', 1],
    ['rtl', -1],
  ] as const) {
    describe(dir, () => {
      beforeEach(() => (box.dir = dir));

      it('adds up the scrolls since it began', () => {
        box.scrollLeft = 50 * forward;
        const scroll = new UserScroll(box);
        expect(scroll.read()).toBe(0);
        box.scrollLeft = 150 * forward;
        expect(scroll.read()).toBe(100 * forward);
        box.scrollLeft = 20 * forward;
        expect(scroll.read()).toBe(-30 * forward);
      });

      it('adds up steps of less than a pixel', () => {
        const scroll = new UserScroll(box);
        // A display that is scaled has them; here they are given, as the browser rounds.
        const left = vi.spyOn(box, 'scrollLeft', 'get');
        for (let step = 1; step <= 60; step++) {
          left.mockReturnValue(step * 0.5 * forward);
          scroll.read();
        }
        expect(scroll.read()).toBe(30 * forward);
      });

      it('leaves out the rounding of the end while the content gets narrower', () => {
        const left = vi.spyOn(box, 'scrollLeft', 'get').mockReturnValue(399.6 * forward);
        const scroll = new UserScroll(box);
        for (let step = 1; step <= 60; step++) {
          content.style.width = `${500 - step}px`;
          left.mockReturnValue((399.6 - step) * forward);
          scroll.read();
        }
        expect(scroll.read()).toBe(0);
      });

      it('leaves out that rounding while the content gets narrower and wider again', () => {
        const left = vi.spyOn(box, 'scrollLeft', 'get').mockReturnValue(400.4 * forward);
        const scroll = new UserScroll(box);
        for (let step = 1; step <= 20; step++) {
          content.style.width = '480px';
          left.mockReturnValue(380.4 * forward);
          scroll.read();
          content.style.width = '500px';
          scroll.read();
        }
        expect(scroll.read()).toBe(0);
      });

      it('leaves out a bounce past the end', () => {
        box.scrollLeft = 400 * forward;
        const scroll = new UserScroll(box);
        const left = vi.spyOn(box, 'scrollLeft', 'get').mockReturnValue(430 * forward);
        expect(scroll.read()).toBe(0);
        left.mockReturnValue(400 * forward);
        expect(scroll.read()).toBe(0);
      });

      it('leaves out what narrower content pulls back', () => {
        box.scrollLeft = 400 * forward;
        const scroll = new UserScroll(box);
        content.style.width = '450px';
        expect(scroll.read()).toBe(0);
        content.style.width = '500px';
        expect(scroll.read()).toBe(0);
      });

      it('tells the two apart when both come before one read', () => {
        box.scrollLeft = 400 * forward;
        const scroll = new UserScroll(box);
        content.style.width = '450px';
        box.scrollLeft = 320 * forward;
        expect(scroll.read()).toBe(-30 * forward);
      });

      it('leaves out all of it when the content no longer overflows', () => {
        box.scrollLeft = 400 * forward;
        const scroll = new UserScroll(box);
        content.style.width = '80px';
        expect(scroll.read()).toBe(0);
      });
    });
  }
});
