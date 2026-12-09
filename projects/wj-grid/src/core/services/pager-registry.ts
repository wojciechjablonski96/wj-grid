import type { PagerPort } from '../contracts/pager-port';

/**
 * Each grid's pager port, by grid instance (#269, D2). A paginator is a sibling of the grid it
 * pages, not a descendant, so dependency injection cannot reach the grid; and a public member on
 * the grid would be a call an app could make by mistake. The grid registers its port when it is
 * built, the paginator looks it up from the instance its `for` input names. A `WeakMap`, so a
 * destroyed grid is collected with its port.
 */
const ports = new WeakMap<object, PagerPort>();

/** Registers a grid's port; called once, by the grid. */
export function registerPagerPort(grid: object, port: PagerPort): void {
  ports.set(grid, port);
}

/** The port of a grid, or `undefined` when `grid` is not one. */
export function pagerPortOf(grid: object): PagerPort | undefined {
  return ports.get(grid);
}
