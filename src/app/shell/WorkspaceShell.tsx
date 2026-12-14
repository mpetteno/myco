import type { ReactNode } from 'react';

import { AccountPanel } from '@/features/account/components/AccountPanel';
import { GuidePage } from '@/features/guide/components/GuidePage';
import { WorkspacePanelsScope } from '@/shared/navigation/WorkspacePanelsScope';
import type { WorkspacePanels } from '@/shared/navigation/WorkspacePanelsScope';

// Every screen header shows the workspace menu, so the menu lives in
// shared/navigation. The two feature screens it opens are wired here.
const panels: WorkspacePanels = { Account: AccountPanel, Help: GuidePage };

export function WorkspaceShell({ children }: { children: ReactNode }) {
  return <WorkspacePanelsScope value={panels}>{children}</WorkspacePanelsScope>;
}
