/*
 * What one step of the wheel means on a plan canvas: how far it scrolls and how much it zooms.
 * See docs/areas.md, "Editor".
 */

/** Pixels per wheel step: lines are 16 px, pages the canvas height, pixels themselves. */
export function wheelUnit(deltaMode: number, pageHeight: number): number {
  if (deltaMode === 1) return 16;
  return deltaMode === 2 ? pageHeight : 1;
}

/** How much one wheel event zooms: a pinch's small steps count double, and one event never more than about twice. */
export function wheelZoom(event: WheelEvent, unit: number): number {
  const delta = event.deltaY * unit;
  const [limit, strength] = event.ctrlKey ? [60, 0.01] : [160, 0.005];
  return Math.exp(-Math.max(-limit, Math.min(limit, delta)) * strength);
}
