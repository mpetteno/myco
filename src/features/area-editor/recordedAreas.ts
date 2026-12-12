import type { Bed, BedBounds } from '../beds/bed';
import type { PlanArea } from './areaPlan';

function sameBounds(first: BedBounds, second: BedBounds) {
  return first.xCm === second.xCm && first.yCm === second.yCm &&
    first.widthCm === second.widthCm && first.lengthCm === second.lengthCm;
}

export function recordedAreas(bed: Bed, mulch: boolean): PlanArea[] {
  if (bed.areaPlan) return bed.areaPlan.areas;
  if (mulch) return (bed.mulchPlan?.areas ?? []).map(area => ({ ...area, kind: 'unplanted', purpose: 'crop', mulch: area.layers }));
  return (bed.plantingPlan?.areas ?? []).map(area => ({ ...area, kind: 'rows', purpose: 'crop', name: '',
    mulch: bed.mulchPlan?.areas.find(cover => sameBounds(cover, area))?.layers ?? [],
  }));
}

export function recordedBedAreas(bed: Bed): PlanArea[] {
  if (bed.areaPlan) return bed.areaPlan.areas;
  const planting = recordedAreas(bed, false);
  const separateMulch = recordedAreas(bed, true).filter(cover => !planting.some(area => sameBounds(area, cover)));
  return [...planting, ...separateMulch];
}
