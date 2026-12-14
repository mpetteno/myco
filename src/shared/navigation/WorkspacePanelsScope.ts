/*
 * The slot through which the app hands the workspace menu the Account and Help screens.
 * See docs/architecture.md, "Layers".
 */

import { createContext } from 'react';
import type { ComponentType } from 'react';

import type { AppUser } from '@/shared/account/appUser';

/**
 * The workspace menu opens two screens that belong to features: Account and
 * Help. Shared code may not import a feature, so the app supplies both here, in
 * app/shell/WorkspaceShell.tsx. Outside the shell the menu offers neither.
 */
export type WorkspacePanels = {
  Account: ComponentType<{ user: AppUser; beforeSignOut?: () => Promise<string | null> }>;
  Help: ComponentType<{ onBack: () => void }>;
};

export const WorkspacePanelsScope = createContext<WorkspacePanels | null>(null);
