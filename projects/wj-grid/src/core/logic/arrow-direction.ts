/** Where an arrow goes in what opens and closes: into it, or out of it; `null` for other keys. */
export function arrowDirection(event: KeyboardEvent, isRtl: boolean): 'in' | 'out' | null {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
    return null;
  }
  return (event.key === 'ArrowRight') === isRtl ? 'out' : 'in';
}
