import { Box, isTruncated, placeTooltip } from './grid-tooltip';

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

describe('isTruncated', () => {
  it('tells text cut off by its box from text that fits', () => {
    const el = document.createElement('div');
    el.style.cssText =
      'width: 5rem; overflow: hidden; white-space: nowrap; text-overflow: ellipsis';
    document.body.appendChild(el);
    try {
      el.textContent = 'Short';
      expect(isTruncated(el)).toBe(false);
      el.textContent = 'A sentence far too long for five rem';
      expect(isTruncated(el)).toBe(true);
    } finally {
      el.remove();
    }
  });
});
