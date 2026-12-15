/*
 * The slot through which the app hands a full phone sheet its workspace menu. The menu itself
 * opens sheets, so Sheet reads it from here instead of importing it. See docs/architecture.md, "Layers".
 */

import { createContext } from 'react';
import type { ReactNode } from 'react';

/** A screen of the workspace menu that opens as a sheet. */
export type SheetPanel = 'account' | 'help';

/** Renders the menu a full phone sheet shows in its header. */
export type SheetMenu = (props: {
  /** Which entry of the menu the sheet is, so that the menu marks it as the current one. */
  currentPanel?: SheetPanel;
  disabled?: boolean;
}) => ReactNode;

/** Supplied by app/shell/WorkspaceShell.tsx. Outside the shell a full phone sheet shows no menu. */
export const SheetMenuScope = createContext<SheetMenu | null>(null);
