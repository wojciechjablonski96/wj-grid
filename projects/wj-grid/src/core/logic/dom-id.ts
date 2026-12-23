/**
 * A column or group id as part of a DOM id: `aria-describedby` and the like hold a list of ids
 * separated by white space, which an id of the app's may contain. Different ids stay different.
 */
export function domIdPart(id: string): string {
  return encodeURIComponent(id);
}
