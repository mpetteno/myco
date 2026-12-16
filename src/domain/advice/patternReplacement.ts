/*
 * Swaps the crop of one entry in a mixed row pattern, as advice proposes it. Every plant must
 * stay where it is: a crop that would move, add or drop a point is refused, so the advice and
 * its rotation evidence keep to the same ground.
 * See docs/suggestions.md, "Replacing one crop in a mixed pattern".
 */

import type { BedAreaPlan } from '@/domain/layout/areaPlan';
import type { GardenDimensions } from '@/domain/layout/garden';
import { previewAreaPlan } from '@/domain/layout/patternGeometry';
import type { PatternPreview } from '@/domain/layout/patternGeometry';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import type { RowComponent } from '@/domain/layout/rowPattern';

export type PatternReplacementIssue =
  | 'suggestions.componentMissing'
  | 'suggestions.patternIncomplete'
  | 'suggestions.patternInvalid'
  | 'suggestions.patternChangesLayout'
  | 'suggestions.alreadySelected';

export type PatternReplacement =
  | { readonly plan: BedAreaPlan; readonly preview: PatternPreview; readonly issue?: never }
  | { readonly issue: PatternReplacementIssue; readonly plan?: never; readonly preview?: never };

/** The entry of a row area whose crop is swapped, and the crop it gets. */
export type CropSwap = { readonly areaId: string; readonly componentId: string; readonly crop: PlantSnapshot };

/** Replace one snapshot, retaining all chosen distances, IDs, lengths and other content. */
export function replacePatternCrop(
  plan: BedAreaPlan,
  bed: GardenDimensions,
  { areaId, componentId, crop: plant }: CropSwap,
  before = previewAreaPlan(plan, bed),
): PatternReplacement {
  const area = plan.areas.find((area) => area.id === areaId);
  if (
    !area ||
    area.kind !== 'rows' ||
    area.pattern.kind === 'single' ||
    !area.pattern.entries.some((entry) => entry.id === componentId)
  )
    return { issue: 'suggestions.componentMissing' };
  if (before.error) return { issue: 'suggestions.patternIncomplete' };
  const current = area.pattern.entries.find((entry) => entry.id === componentId)!;
  const keys = Object.keys({ ...current.crop, ...plant }) as readonly (keyof PlantSnapshot)[];
  if (keys.every((key) => current.crop[key] === plant[key])) return { issue: 'suggestions.alreadySelected' };
  const pattern = area.pattern;
  const replace = <T extends RowComponent>(entry: T): T =>
    entry.id === componentId ? { ...entry, crop: plant } : entry;
  const updatedPattern = { ...pattern, entries: pattern.entries.map(replace) };
  const next: BedAreaPlan = {
    ...plan,
    areas: plan.areas.map((candidate) =>
      candidate.id === areaId
        ? {
            ...area,
            pattern: updatedPattern,
          }
        : candidate,
    ),
  };
  const preview = previewAreaPlan(next, bed);
  if (preview.error) return { issue: 'suggestions.patternInvalid' };
  if (!sameLayout(before, preview)) return { issue: 'suggestions.patternChangesLayout' };
  return { plan: next, preview };
}

// Snapshot changes must preserve the complete point layout, including the
// target's count, so advice and rotation footprints stay tied to the same ground.
function sameLayout(before: PatternPreview, after: PatternPreview): boolean {
  return (
    before.points.length === after.points.length &&
    before.points.every((point, index) => {
      const other = after.points[index];
      return (
        point.areaId === other.areaId &&
        point.componentId === other.componentId &&
        point.rowIndex === other.rowIndex &&
        point.xCm === other.xCm &&
        point.yCm === other.yCm
      );
    })
  );
}
