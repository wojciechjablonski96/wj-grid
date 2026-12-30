import { ICON_PATHS, type IconName } from '../../core/logic/icon-paths';

/** The name of the first icon inside `element`, or `null` when it has none. */
export function iconIn(element: Element): IconName | null {
  const path = element.querySelector('wj-grid-icon path')?.getAttribute('d');
  const names = Object.keys(ICON_PATHS) as IconName[];
  return names.find((name) => ICON_PATHS[name] === path) ?? null;
}
