/* The ground of a bed and of its areas, in garden coordinates. See docs/activities.md, "Base dressing". */

import type { RectCm } from './geometry';

/** A bed, or one of its areas, in garden coordinates. */
export function absoluteFootprint(bed: RectCm, area?: RectCm): RectCm {
  return area
    ? { xCm: bed.xCm + area.xCm, yCm: bed.yCm + area.yCm, widthCm: area.widthCm, lengthCm: area.lengthCm }
    : { xCm: bed.xCm, yCm: bed.yCm, widthCm: bed.widthCm, lengthCm: bed.lengthCm };
}
