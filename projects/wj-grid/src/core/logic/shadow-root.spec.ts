import { parentAcrossRoots, topmostAt } from './shadow-root';

describe('shadow roots in the document of another window (#751)', () => {
  let frame: HTMLIFrameElement;
  let host: HTMLElement;
  let inner: HTMLElement;

  beforeEach(async () => {
    frame = document.createElement('iframe');
    document.body.append(frame);
    const page = frame.contentDocument!;
    host = page.createElement('div');
    inner = page.createElement('div');
    inner.style.cssText = 'width: 100px; height: 100px';
    host.attachShadow({ mode: 'closed' }).append(inner);
    page.body.style.margin = '0';
    page.body.append(host);
    // WebKit finds nothing at a point of a frame it has not drawn yet.
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });

  afterEach(() => frame.remove());

  it('finds what is on top inside them', () => {
    expect(topmostAt(50, 50, [inner])).toBe(inner);
  });

  it('goes up across them', () => {
    expect(parentAcrossRoots(inner)).toBe(host);
  });
});
