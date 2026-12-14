import { BackButton } from '@/shared/ui/BackButton';

import { useWorkspaceNavigation } from './workspaceNavigationContext';

export function WorkspaceBack({ onBack, children }: { onBack: () => void; children: string }) {
  const navigation = useWorkspaceNavigation();
  return <BackButton label={children} onClick={() => (navigation ? navigation.request(onBack) : onBack())} />;
}
