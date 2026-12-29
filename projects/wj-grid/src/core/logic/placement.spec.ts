import { Box, isTruncated, placeMenu, placeTooltip } from './placement';

function box(top: number, left: number, width: number, height: number): Box {
  return { top, left, right: left + width, bottom: top + height };
}

describe('placeTooltip', () => {
  const tip = { width: 200, height: 40 };
  const viewport = { width: 1280, height: 800 };

  it('goes below the anchor, aligned to its start, when there is room', () => {
    expect(placeTooltip(box(100, 50, 80, 40), tip, viewport, 4)).toEqual({ top: 144, left: 50 });
  });

  it('goes above the anchor when there is no room below', () => {
    expect(placeTooltip(box(740, 50, 80, 40), tip, viewport, 4)).toEqual({ top: 696, left: 50 });
  });

  it('stays below when there is no room above either', () => {
    expect(placeTooltip(box(10, 50, 80, 40), tip, { width: 1280, height: 80 }, 4).top).toBe(54);
  });

  it('is clamped inside the viewport at the end edge', () => {
    expect(placeTooltip(box(100, 1200, 80, 40), tip, viewport, 4).left).toBe(1080);
  });

  it('fits a narrow viewport (360 px)', () => {
    const narrow = { width: 360, height: 640 };
    expect(placeTooltip(box(100, 300, 60, 40), { width: 340, height: 60 }, narrow, 4).left).toBe(
      20,
    );
    expect(placeTooltip(box(100, 300, 60, 40), { width: 400, height: 60 }, narrow, 4).left).toBe(0);
  });

  it('aligns to the right edge of the anchor in right-to-left', () => {
    expect(placeTooltip(box(100, 500, 80, 40), tip, viewport, 4, true).left).toBe(380);
  });
});

describe('placeMenu', () => {
  const viewport = { width: 1280, height: 800 };

  it('goes below the header at its full height when it fits', () => {
    expect(placeMenu(box(100, 50, 80, 40), { width: 200, height: 300 }, viewport, 4)).toEqual({
      top: 144,
      left: 50,
      maxHeight: 300,
    });
  });

  it('is shortened to the room below so its end stays on screen (200 % font)', () => {
    const short = { width: 360, height: 601 };
    const { top, maxHeight } = placeMenu(
      box(110, 0, 80, 48),
      { width: 300, height: 537 },
      short,
      4,
    );
    expect(top).toBe(162);
    expect(maxHeight).toBe(435);
    expect(top + maxHeight).toBeLessThanOrEqual(short.height - 4);
  });

  it('goes above, shortened to the room there, when there is more room above', () => {
    const { top, maxHeight } = placeMenu(
      box(600, 50, 80, 40),
      { width: 200, height: 700 },
      viewport,
      4,
    );
    expect(maxHeight).toBe(592);
    expect(top).toBe(4);
  });

  it('goes above at its full height when it fits only there', () => {
    expect(placeMenu(box(700, 50, 80, 40), { width: 200, height: 300 }, viewport, 4)).toEqual({
      top: 396,
      left: 50,
      maxHeight: 300,
    });
  });

  it('aligns to the right edge of the header in right-to-left', () => {
    expect(
      placeMenu(box(100, 500, 80, 40), { width: 200, height: 300 }, viewport, 4, true).left,
    ).toBe(380);
  });
});

describe('isTruncated', () => {
  let element: HTMLElement;

  beforeEach(() => {
    element = document.createElement('div');
    element.style.cssText =
      'inline-size: 5rem; padding: 0 0.5rem; overflow: hidden; white-space: nowrap; text-overflow: ellipsis';
    document.body.appendChild(element);
  });

  afterEach(() => element.remove());

  it('tells text cut off by its box from text that fits', () => {
    element.textContent = 'Short';
    expect(isTruncated(element)).toBe(false);
    element.textContent = 'A sentence far too long for five rem';
    expect(isTruncated(element)).toBe(true);
  });

  it.each([
    ['ltr', 'מנהל משמרת בכיר מאוד מאוד מאוד', 'מנהל'],
    ['rtl', 'A sentence far too long for five rem', 'Short'],
  ])('knows a text of the other direction in a page %s (#789, D4)', (dir, long, short) => {
    element.dir = dir;
    element.style.unicodeBidi = 'plaintext';
    element.textContent = long;
    expect(isTruncated(element)).toBe(true);
    element.textContent = short;
    expect(isTruncated(element)).toBe(false);
  });

  it('does not count a hidden note beside the text (#789, D4)', () => {
    element.style.position = 'relative';
    element.innerHTML =
      'Short<span style="position: absolute; inset-inline-start: 0; inline-size: 1px; overflow: hidden">, a note for screen readers only</span>';
    expect(isTruncated(element)).toBe(false);
  });

  it('does not measure an inline element, which has no width of its own (#789, D4)', () => {
    element.style.whiteSpace = 'normal';
    element.innerHTML = '<span>A sentence far too long for five rem</span>';
    expect(isTruncated(element.querySelector('span')!)).toBe(false);
  });

  it('takes a box as wide as its text for one that fits, whatever the rounding (#789, D4)', () => {
    element.style.inlineSize = 'max-content';
    for (let length = 1; length <= 30; length++) {
      element.textContent = 'Responsible for the night shift'.slice(0, length).trim();
      expect(isTruncated(element), element.textContent).toBe(false);
    }
  });

  it.each(['A sentence far too long for five rem', 'מנהל משמרת בכיר'])(
    'knows that a box squeezed to nothing cuts "%s" (#789, D4)',
    (text) => {
      element.style.cssText += '; inline-size: 0; padding: 0; unicode-bidi: plaintext';
      element.textContent = text;
      expect(isTruncated(element)).toBe(true);
    },
  );

  it('says that a box that is not drawn cuts nothing (#789, D4)', () => {
    element.textContent = 'A sentence far too long for five rem';
    element.style.display = 'none';
    expect(isTruncated(element)).toBe(false);
  });

  it('finds the same when the page is scaled (#789, D4)', () => {
    element.style.inlineSize = 'max-content';
    element.textContent = 'A text as wide as its box';
    for (const scale of ['0.5', '1', '3']) {
      element.style.scale = scale;
      expect(isTruncated(element)).toBe(false);
    }
  });
});
