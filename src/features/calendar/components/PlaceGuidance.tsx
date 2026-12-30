import { careAdvice } from '@/domain/calendar/careDue';
import { cropsByArea } from '@/domain/calendar/careStanding';
import type { PlanArea } from '@/domain/layout/areaPlan';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { usePlaceGuidance } from '@/features/calendar/hooks/usePlaceGuidance';
import type { CareGarden } from '@/features/calendar/types/careDue';

import { CropGuidance } from './CropGuidance';
import { ManureGuidance } from './ManureGuidance';

type Props = {
  /** The garden as last recorded. */
  garden: CareGarden;
  bedId: string;
  /** The one area the indications are of; the whole bed when absent. */
  areaId?: string;
};

/**
 * How to look after what a bed of the garden has, or one area of it: the crops that stand there,
 * each once, and each seed mixture sown there as green manure, as a whole.
 * See docs/activities.md, "Care after planting".
 */
export function PlaceGuidance({ garden, bedId, areaId }: Props) {
  const bed = garden.beds.find(({ id }) => id === bedId);
  const areas = (bed ? cropsByArea(bed) : []).filter(({ area }) => !areaId || area.id === areaId);
  const sown = [...new Map(areas.flatMap(({ area }) => sownMixture(area) ?? []).map((mix) => [mix.id, mix])).values()];
  const crops = [
    ...new Map(areas.flatMap((entry) => entry.crops).map((crop) => [cropSelectionKey(crop), crop])).values(),
  ];
  const { references, mixtures } = usePlaceGuidance(sown.length > 0);
  const advice = references ? careAdvice({ ...garden, rules: references.care_rules, place: { bedId, areaId } }) : [];
  return (
    <>
      <CropGuidance crops={crops} references={references} location={garden.location} advice={advice} />
      {sown.map((mixture) => (
        <ManureGuidance key={mixture.id} mixture={mixtures?.find(({ id }) => id === mixture.id) ?? mixture} />
      ))}
    </>
  );
}

// The mixture an area of green manure is sown with.
function sownMixture(area: PlanArea) {
  if (area.kind !== 'broadcast' || area.purpose !== 'green_manure' || area.sowing.kind !== 'mixture') return undefined;
  return area.sowing.mixture;
}
