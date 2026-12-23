import type { ReactNode } from 'react';

import { AccountPanel } from '@/features/account/components/AccountPanel';
import { GuidePage } from '@/features/guide/components/GuidePage';
import { AddressProvider } from '@/shared/navigation/AddressProvider';
import { SheetMenuScope } from '@/shared/navigation/SheetMenuScope';
import type { SheetMenu } from '@/shared/navigation/SheetMenuScope';
import { WorkspaceMenu } from '@/shared/navigation/WorkspaceMenu';
import { WorkspacePanelsScope } from '@/shared/navigation/WorkspacePanelsScope';
import type { WorkspacePanels } from '@/shared/navigation/WorkspacePanelsScope';
import { UndoToastHost } from '@/shared/ui/UndoToastHost';

// Every screen header shows the workspace menu, so the menu lives in
// shared/navigation. The two feature screens it opens are wired here, and so is
// the menu that full phone sheets show, because the menu itself opens sheets.
// The app's one Undo message is held here too, over every screen, and so is the
// store that reads and writes the browser's address.
const panels: WorkspacePanels = { Account: AccountPanel, Help: GuidePage };

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <AddressProvider>
      <WorkspacePanelsScope value={panels}>
        <SheetMenuScope value={renderSheetMenu}>
          <UndoToastHost>{children}</UndoToastHost>
        </SheetMenuScope>
      </WorkspacePanelsScope>
    </AddressProvider>
  );
}

const renderSheetMenu: SheetMenu = (props) => <WorkspaceMenu {...props} />;
