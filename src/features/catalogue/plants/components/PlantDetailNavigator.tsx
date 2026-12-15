import type { PlantDetailProps } from '@/features/catalogue/plants/types/plantDetail';
import { WorkspaceNavigation } from '@/shared/navigation/WorkspaceNavigation';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';

import { PlantDetailContent } from './PlantDetailContent';

/** Detail navigation owns only the current browsing sequence; the originating list stays mounted. */
export function PlantDetailNavigator(props: PlantDetailProps) {
  const navigation = useWorkspaceNavigation();
  return navigation ? (
    <PlantDetailContent {...props} />
  ) : (
    <WorkspaceNavigation destination="catalogue" onNavigate={props.onBack}>
      <PlantDetailContent {...props} />
    </WorkspaceNavigation>
  );
}
