import { DOTTED_ICONS, ICON_PATHS, type IconName, MIRRORED_ICONS } from './icon-paths';

/* The set of icons (#856, D1): each is drawn inside its box of 16, with its stroke. */

const NAMES = Object.keys(ICON_PATHS) as IconName[];

/** The edges of what an icon draws, with its stroke. */
function edges(name: IconName): { left: number; top: number; right: number; bottom: number } {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICON_PATHS[name]);
  svg.append(path);
  document.body.append(svg);
  onTestFinished(() => svg.remove());
  const { x, y, width, height } = path.getBBox();
  const half = DOTTED_ICONS.has(name) ? 1 : 0.75;
  return { left: x - half, top: y - half, right: x + width + half, bottom: y + height + half };
}

describe('ICON_PATHS (#856, D1)', () => {
  it.each(NAMES)('%s is inside its box', (name) => {
    const { left, top, right, bottom } = edges(name);

    expect(Math.min(left, top)).toBeGreaterThanOrEqual(0);
    expect(Math.max(right, bottom)).toBeLessThanOrEqual(16);
    expect(right - left).toBeGreaterThan(1.5);
  });

  it.each(['arrow-up', 'arrow-down', 'unsorted'] as const)(
    '%s leaves its sides empty, for the number of the key',
    (name) => {
      expect(edges(name).left).toBeGreaterThanOrEqual(3);
      expect(edges(name).right).toBeLessThanOrEqual(13);
    },
  );

  it('filter leaves two units empty on each side', () => {
    const { left, top, right, bottom } = edges('filter');

    expect(Math.min(left, top)).toBeGreaterThanOrEqual(2);
    expect(Math.max(right, bottom)).toBeLessThanOrEqual(14);
  });

  it('mirrors and dots only icons of the set', () => {
    expect(NAMES).toEqual(expect.arrayContaining([...MIRRORED_ICONS, ...DOTTED_ICONS]));
  });
});
