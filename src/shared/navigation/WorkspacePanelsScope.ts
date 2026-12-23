/*
 * The slot through which the app hands the workspace menu the Account and Help screens.
 * See docs/architecture.md, "Layers".
 */

import { createContext } from 'react';
import type { ComponentType } from 'react';

import type { HelpTopic } from './helpTopics';

/**
 * The workspace menu opens two screens that belong to features: Account and
 * Help. Shared code may not import a feature, so the app supplies both here, in
 * app/shell/AppProviders.tsx. Outside the shell the menu offers neither.
 */
export type WorkspacePanels = {
  Account: ComponentType;
  /** `topic` is what the screen Help was opened from is about, if the guide has a topic of it. */
  Help: ComponentType<{ onBack: () => void; topic?: HelpTopic }>;
};

export const WorkspacePanelsScope = createContext<WorkspacePanels | null>(null);
