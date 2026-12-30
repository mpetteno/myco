/*
 * Swaps the crop of one entry in a mixed row pattern, as advice proposes it. Every plant must
 * stay where it is: a crop that would move, add or drop a point is refused, so the advice and
 * its rotation evidence keep to the same ground.
 * See docs/suggestions.md, "Replacing one crop in a mixed pattern".
 */

import type { AreaPlan } from '@/domain/layout/areaPlan';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import type { SizeCm } from '@/domain/layout/garden';
import { previewPlan } from '@/domain/layout/planPreview';
import type { PlanPreview } from '@/domain/layout/planPreview';
import type { RowComponent } from '@/domain/layout/rowPattern';
import { withStandingPlants } from '@/domain/layout/standingPlants';
import { sameData } from '@/shared/types/sameData';

export type PatternReplacementIssue =
  | 'suggestions.componentMissing'
  | 'suggestions.patternIncomplete'
  | 'suggestions.patternInvalid'
  | 'suggestions.patternChangesLayout'
  | 'suggestions.alreadySelected';

export type PatternReplacement =
  | { readonly plan: AreaPlan; readonly preview: PlanPreview; readonly issue?: never }
  | { readonly issue: PatternReplacementIssue; readonly plan?: never; readonly preview?: never };

/** The entry of a row area whose crop is swapped, and the crop it gets. */
export type CropSwap = { readonly areaId: string; readonly componentId: string; readonly crop: CropSnapshot };

/** Replace one snapshot, retaining all chosen distances, IDs, lengths and other content. */
export function replacePatternCrop(
  plan: AreaPlan,
  bed: SizeCm,
  { areaId, componentId, crop }: CropSwap,
): PatternReplacement {
  const before = previewPlan(plan, bed);
  const area = plan.areas.find((area) => area.id === areaId);
  if (!area || area.kind !== 'rows' || area.pattern.kind === 'single') return { issue: 'suggestions.componentMissing' };
  const current = area.pattern.components.find((entry) => entry.id === componentId);
  if (!current) return { issue: 'suggestions.componentMissing' };
  if (before.error) return { issue: 'suggestions.patternIncomplete' };
  if (sameData(current.crop, crop)) return { issue: 'suggestions.alreadySelected' };
  const pattern = area.pattern;
  const replace = <T extends RowComponent>(component: T): T =>
    component.id === componentId ? { ...component, crop } : component;
  const updatedPattern = { ...pattern, components: pattern.components.map(replace) };
  const next: AreaPlan = {
    ...plan,
    areas: plan.areas.map((candidate) =>
      candidate.id === areaId ? withStandingPlants(area, { ...area, pattern: updatedPattern }, bed) : candidate,
    ),
  };
  const preview = previewPlan(next, bed);
  if (preview.error) return { issue: 'suggestions.patternInvalid' };
  // Every position is compared, planted or not: a new crop fills those a harvest left empty.
  if (!sameLayout(previewPlan(plan, bed, { planned: true }), previewPlan(next, bed, { planned: true })))
    return { issue: 'suggestions.patternChangesLayout' };
  return { plan: next, preview };
}

// Snapshot changes must preserve the complete point layout, including the
// target's count, so advice and rotation footprints stay tied to the same ground.
function sameLayout(before: PlanPreview, after: PlanPreview): boolean {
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
