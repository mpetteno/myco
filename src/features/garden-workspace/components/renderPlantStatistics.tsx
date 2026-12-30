import type { ReactNode } from 'react';

import { PlantStatistics } from '@/features/actual-state/components/PlantStatistics';
import type { PlantStatisticsData } from '@/features/garden-workspace/types/workspaceScreens';

/** The plant statistics of the garden, or of one bed or area, once the work has loaded. */
export function renderPlantStatistics({
  value,
  loaded,
  incomplete,
}: PlantStatisticsData): ((bedId?: string, areaId?: string) => ReactNode) | undefined {
  if (!loaded) return undefined;
  return (bedId?: string, areaId?: string) => (
    <PlantStatistics
      statistics={bedId ? value.forScope(bedId, areaId) : value}
      scoped={!!bedId}
      incomplete={incomplete}
    />
  );
}
