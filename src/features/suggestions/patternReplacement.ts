import type { BedAreaPlan } from '../area-editor/areaPlan';
import type { GardenDimensions } from '../garden/garden';
import { previewAreaPlanV6 } from '../planting/patternGeometry';
import type { PatternPreview } from '../planting/patternGeometry';
import type { PlantSnapshot } from '../planting/plantingPlan';
import type { RowComponent } from '../planting/rowPattern';

export type PatternReplacementIssue =
  | 'suggestions.componentMissing'
  | 'suggestions.patternIncomplete'
  | 'suggestions.patternInvalid'
  | 'suggestions.patternChangesLayout'
  | 'suggestions.alreadySelected';
export type PatternReplacement =
  | { plan: BedAreaPlan; preview: PatternPreview; issue?: never }
  | { issue: PatternReplacementIssue; plan?: never; preview?: never };

/** Replace one snapshot, retaining all chosen distances, IDs, lengths and other content. */
export function replacePatternCrop(
  plan: BedAreaPlan,
  bed: GardenDimensions,
  areaId: string,
  componentId: string,
  plant: PlantSnapshot,
  before = previewAreaPlanV6(plan, bed),
): PatternReplacement {
  const area = plan.areas.find((area) => area.id === areaId);
  if (
    plan.version !== 6 ||
    !area ||
    area.kind !== 'rows' ||
    !('pattern' in area) ||
    area.pattern.kind === 'single' ||
    !area.pattern.entries.some((entry) => entry.id === componentId)
  )
    return { issue: 'suggestions.componentMissing' };
  if (before.error) return { issue: 'suggestions.patternIncomplete' };
  const current = area.pattern.entries.find((entry) => entry.id === componentId)!;
  const keys = Object.keys({ ...current.plant, ...plant }) as (keyof PlantSnapshot)[];
  if (keys.every((key) => current.plant[key] === plant[key])) return { issue: 'suggestions.alreadySelected' };
  const pattern = area.pattern;
  const replace = <T extends RowComponent>(entry: T): T => (entry.id === componentId ? { ...entry, plant } : entry);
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
  const preview = previewAreaPlanV6(next, bed);
  if (preview.error) return { issue: 'suggestions.patternInvalid' };
  // Snapshot changes must preserve the complete point layout, including the
  // target's count, so advice and rotation footprints stay tied to the same ground.
  if (
    before.points.length !== preview.points.length ||
    before.points.some((point, index) => {
      const other = preview.points[index];
      return (
        point.areaId !== other.areaId ||
        point.componentId !== other.componentId ||
        point.rowIndex !== other.rowIndex ||
        point.xCm !== other.xCm ||
        point.yCm !== other.yCm
      );
    })
  )
    return { issue: 'suggestions.patternChangesLayout' };
  return { plan: next, preview };
}
