import { useCareDue } from '@/features/calendar/hooks/useCareDue';
import type { CareGarden } from '@/features/calendar/types/careDue';

import { CareDueSection } from './CareDueSection';
import { PlaceGuidance } from './PlaceGuidance';

type Props = {
  /** The garden as last recorded. */
  garden: CareGarden;
  bedId: string;
  areaId: string;
};

/**
 * The care of one area of the garden: the care to do for the crops that stand there, whenever it
 * comes, and how to look after what the area has. Nothing is drawn for an area without either.
 */
export function AreaCare({ garden, bedId, areaId }: Props) {
  const care = useCareDue({ ...garden, place: { bedId, areaId } }, 'all');
  return (
    <>
      <CareDueSection care={care} headingLevel={3} />
      <PlaceGuidance garden={garden} bedId={bedId} areaId={areaId} />
    </>
  );
}
