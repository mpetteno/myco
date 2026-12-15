import type { ReactNode } from 'react';

import type { LifecycleStatistics } from '@/domain/records/plantOutcomes';
import { PlantStatistics } from '@/features/actual-state/components/PlantStatistics';
import type { WorkspaceScreen } from '@/features/garden-workspace/hooks/useWorkspaceController';

/** The plant statistics of the garden, or of one bed or area, once the work has loaded. */
export function recapStatistics(
  value: LifecycleStatistics,
  screen: WorkspaceScreen,
): ((bedId?: string, areaId?: string) => ReactNode) | undefined {
  if (!screen.workLoaded) return undefined;
  const incomplete = screen.seedbedError || screen.workError;
  return (bedId?: string, areaId?: string) => (
    <PlantStatistics
      statistics={bedId ? value.forScope(bedId, areaId) : value}
      scoped={!!bedId}
      incomplete={incomplete}
    />
  );
}
