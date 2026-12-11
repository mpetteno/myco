import type { Bed } from '../beds/bed';
import type { PlanArea } from './areaPlan';

export function recordedAreas(bed: Bed, mulch: boolean): PlanArea[] {
  if (bed.areaPlan) return bed.areaPlan.areas;
  if (mulch) return (bed.mulchPlan?.areas ?? []).map(area => ({ ...area, kind: 'unplanted', purpose: 'crop', mulch: area.layers }));
  return (bed.plantingPlan?.areas ?? []).map(area => ({ ...area, kind: 'rows', purpose: 'crop', name: '',
    mulch: bed.mulchPlan?.areas.find(layer => layer.xCm === area.xCm && layer.yCm === area.yCm &&
      layer.widthCm === area.widthCm && layer.lengthCm === area.lengthCm)?.layers ?? [],
  }));
}
