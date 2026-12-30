/*
 * The slot through which the app hands a full phone sheet its workspace menu. The menu itself
 * opens sheets, so Sheet reads it from here instead of importing it. See docs/architecture.md, "Layers".
 * Beside it, the scope that tells that menu which of its entries the sheet is.
 */

import { createContext } from 'react';
import type { ReactNode } from 'react';

const sheetPanels = ['account', 'help'] as const;

/** A screen of the workspace menu that opens as a sheet. */
export type SheetPanel = (typeof sheetPanels)[number];

/** Renders the menu a full phone sheet shows in its header. */
export type SheetMenu = (props: { disabled?: boolean }) => ReactNode;

/** Supplied by app/shell/AppProviders.tsx. Outside the shell a full phone sheet shows no menu. */
export const SheetMenuScope = createContext<SheetMenu | null>(null);

/**
 * Which entry of the menu the sheet inside is. The screen that opens Account or Help as a sheet
 * sets it around the sheet, and the menu in the sheet's header marks that entry as the current one.
 */
export const SheetPanelScope = createContext<SheetPanel | undefined>(undefined);
