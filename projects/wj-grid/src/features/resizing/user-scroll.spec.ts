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
