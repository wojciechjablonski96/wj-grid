import { gridElement, settle } from './testing/grid-dom';
import { SHIFTS } from './testing/pivot-host';
import { type PivotReadersHost, showReaders } from './testing/pivot-readers-host';

/* The cards of a pivoted grid (#888, D16). */

const WARDS = 60;

const inCards = (h: PivotReadersHost): void => {
  h.cardBelow.set(100);
  h.rows.set(
    Array.from({ length: WARDS }, (_, id) => ({ ...SHIFTS[id % 7], id, ward: `W${100 + id}` })),
  );
};

const cards = (): HTMLElement[] => Array.from(gridElement().querySelectorAll('.sizer .card'));
/** The height that the grid gives to all its rows, for each of them. */
const heightPerCard = (): number =>
  gridElement().querySelector('.sizer')!.getBoundingClientRect().height / WARDS;
const meanOfDrawn = (): number => {
  const heights = cards().map((card) => card.closest('[role=row]')!.getBoundingClientRect().height);
  return heights.reduce((sum, height) => sum + height, 0) / heights.length;
};

describe('the cards of a pivot (#888, D16)', () => {
  it('takes the cards not drawn yet to be as high as those that are', async () => {
    const { host } = await showReaders(inCards);
    expect(cards().length).toBeLessThan(WARDS);
    expect(Math.abs(heightPerCard() - meanOfDrawn())).toBeLessThan(meanOfDrawn() * 0.1);

    // The cards of the rows of the app are higher: they say nothing of those of a pivot.
    host.groupBy.set([]);
    host.pivot.set(null);
    await settle();
    const ofRows = heightPerCard();
    expect(Math.abs(ofRows - meanOfDrawn())).toBeLessThan(meanOfDrawn() * 0.1);

    host.groupBy.set(['ward']);
    host.pivot.set({ columns: [], values: [] });
    await settle();
    expect(heightPerCard()).toBeLessThan(ofRows * 0.9);
    expect(Math.abs(heightPerCard() - meanOfDrawn())).toBeLessThan(meanOfDrawn() * 0.1);
  });

  it('draws its own cards, also when the app has a template for those of its rows', async () => {
    const { host } = await showReaders((h) => {
      h.cardBelow.set(100);
      h.hasCardTemplate.set(true);
    });
    expect(gridElement().querySelector('.own-card')).toBeNull();
    expect(cards()).toHaveLength(3);
    expect(gridElement().textContent).toContain('2025, Sum of Hours');
    host.groupBy.set([]);
    host.pivot.set(null);
    await settle();
    expect(gridElement().querySelectorAll('.own-card').length).toBeGreaterThan(0);
  });
});
