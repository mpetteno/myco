/*
 * Which thing of a drawing an arrow key selects: Right and Down go to the next one, Left and Up to
 * the one before, and both wrap around. With nothing selected, the first or the last.
 */

/** The place in a list of `count` things an arrow key moves the selection to, from `current`, or from -1 for none. */
export function arrowIndex(key: string, current: number, count: number): number {
  const direction = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
  if (current >= 0) return (current + direction + count) % count;
  return direction === 1 ? 0 : count - 1;
}
