import { WorkspaceNavigation } from '@/shared/navigation/WorkspaceNavigation';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';

import { CatalogueContent } from './CatalogueContent';
import type { CatalogueContentProps } from './CatalogueContent';

export function CataloguePage(props: CatalogueContentProps) {
  const navigation = useWorkspaceNavigation();
  return navigation ? (
    <CatalogueContent {...props} />
  ) : (
    <WorkspaceNavigation destination="catalogue" onNavigate={props.onBack}>
      <CatalogueContent {...props} />
    </WorkspaceNavigation>
  );
}
