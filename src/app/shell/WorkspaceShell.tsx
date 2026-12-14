import type { ReactNode } from 'react';

import { AccountPanel } from '@/features/account/components/AccountPanel';
import { GuidePage } from '@/features/guide/components/GuidePage';
import { SheetMenuScope } from '@/shared/navigation/SheetMenuScope';
import type { SheetMenu } from '@/shared/navigation/SheetMenuScope';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { WorkspacePanelsScope } from '@/shared/navigation/WorkspacePanelsScope';
import type { WorkspacePanels } from '@/shared/navigation/WorkspacePanelsScope';

// Every screen header shows the workspace menu, so the menu lives in
// shared/navigation. The two feature screens it opens are wired here, and so is
// the menu that full phone sheets show, because the menu itself opens sheets.
const panels: WorkspacePanels = { Account: AccountPanel, Help: GuidePage };

export function WorkspaceShell({ children }: { children: ReactNode }) {
  return (
    <WorkspacePanelsScope value={panels}>
      <SheetMenuScope value={renderSheetMenu}>{children}</SheetMenuScope>
    </WorkspacePanelsScope>
  );
}

const renderSheetMenu: SheetMenu = (props) => <WorkspaceNav {...props} />;
