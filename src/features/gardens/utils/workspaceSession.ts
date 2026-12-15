/*
 * What a browser tab remembers between reloads, in session storage and per signed-in account:
 * the destination, the open garden, and for each garden the page, view and draft last shown.
 * A value that does not parse is ignored, and the workspace works without storage.
 * See docs/saved-gardens.md, "Garden identity and draft layouts".
 */

import type { Destination } from '@/shared/navigation/workspaceNavigationContext';

export type GardenWorkspacePage = 'inspect' | 'drafts';

export type GardenWorkspaceView = 'layout' | 'seedbed';

/** What the layout editor is showing: the whole garden, one bed, or one area of a bed. */
export type EditorContext = 'garden' | 'bed' | 'area';

/** Where the workspace of a garden was left in this tab. */
export type GardenView = { page: GardenWorkspacePage; view: GardenWorkspaceView; draftId?: string; phoneMap: boolean };

export function readDestination(userId: string): Destination {
  const value = read(`myco:workspace:${userId}:destination`);
  return value === 'catalogue' || value === 'calendar' ? value : 'gardens';
}

export function writeDestination(userId: string, destination: Destination): void {
  write(`myco:workspace:${userId}:destination`, destination);
}

export function readActiveGarden(userId: string): string | null {
  return read(`myco:workspace:${userId}:garden`);
}

export function writeActiveGarden(userId: string, gardenId: string | null): void {
  write(`myco:workspace:${userId}:garden`, gardenId);
}

export function readGardenView(userId: string, gardenId: string): GardenView | undefined {
  const saved = read(`myco:workspace:${userId}:view:${gardenId}`);
  if (!saved) return;
  try {
    const value: Partial<GardenView> | null = JSON.parse(saved);
    if (value?.page !== 'inspect' && value?.page !== 'drafts') return;
    if (value.view !== 'layout' && value.view !== 'seedbed') return;
    const draftId = value.page === 'drafts' && typeof value.draftId === 'string' ? value.draftId : undefined;
    return { page: value.page, view: value.view, draftId, phoneMap: value.phoneMap === true };
  } catch {
    return;
  }
}

export function writeGardenView(userId: string, gardenId: string, view: GardenView): void {
  write(`myco:workspace:${userId}:view:${gardenId}`, JSON.stringify(view));
}

function read(key: string) {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, value);
  } catch {
    // The workspace can still operate when tab storage is unavailable.
  }
}
