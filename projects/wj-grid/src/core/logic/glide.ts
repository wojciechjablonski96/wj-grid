/** How long a thing takes to its new place, in ms. */
const DURATION = 150;
/** The shortest way that is worth a glide, in px. */
export const SHORTEST = 1;

/** Not with reduced motion, nor in forced colours, as the fades of the buttons (#854, D6). */
export function canGlide(): boolean {
  return (
    !matchMedia('(prefers-reduced-motion: reduce)').matches &&
    !matchMedia('(forced-colors: active)').matches
  );
}

/** How far each place is from the one it was, in px, for those that are elsewhere. */
export function waysBetween(
  from: ReadonlyMap<string, number>,
  now: ReadonlyMap<string, number>,
): ReadonlyMap<string, number> {
  const ways = new Map<string, number>();
  now.forEach((place, key) => {
    const way = (from.get(key) ?? place) - place;
    if (Math.abs(way) >= SHORTEST) {
      ways.set(key, way);
    }
  });
  return ways;
}

/**
 * The glides under way. Web Animations, and not a CSS transition: the render moves the elements in
 * the DOM, which ends transitions.
 */
export class Glides {
  /** Each with what waits for its end. */
  private readonly running = new Map<Animation, () => void>();

  /**
   * `element` is seen this far from its place, in px, and glides there. `done` runs once: when it is
   * there, or when the glides stop.
   */
  start(
    element: HTMLElement,
    { x = 0, y = 0 }: { x?: number; y?: number },
    done: () => void = () => undefined,
  ): void {
    const animation = element.animate(
      { translate: [`${x}px ${y}px`, 'none'] },
      { duration: DURATION, easing: 'ease-out' },
    );
    this.running.set(animation, done);
    animation.onfinish = () => {
      if (this.running.delete(animation)) {
        done();
      }
    };
  }

  /** Everything is at its place at once. */
  stop(): void {
    const stopped = [...this.running];
    this.running.clear();
    for (const [animation, done] of stopped) {
      animation.cancel();
      done();
    }
  }
}
