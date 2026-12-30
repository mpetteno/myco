import type { ReactNode } from 'react';

import { AreaCare } from '@/features/calendar/components/AreaCare';
import { PlaceGuidance } from '@/features/calendar/components/PlaceGuidance';
import type { CareGarden } from '@/features/calendar/types/careDue';

/**
 * The care of one area of the garden as last recorded, or without an area how to look after
 * what its bed has; none while another garden is shown.
 */
export function renderAreaCare(
  garden: CareGarden | undefined,
): ((bedId: string, areaId?: string) => ReactNode) | undefined {
  if (!garden) return undefined;
  return (bedId: string, areaId?: string) =>
    areaId ? (
      <AreaCare garden={garden} bedId={bedId} areaId={areaId} />
    ) : (
      <PlaceGuidance garden={garden} bedId={bedId} />
    );
}
