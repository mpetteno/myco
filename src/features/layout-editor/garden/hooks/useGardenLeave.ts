/*
 * Leaving the garden editor: to the garden picker, the calendar, signing out or deleting the
 * garden. Each waits for the queued saves first and stays put when one failed.
 */

import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import type { Bed } from '@/domain/layout/bed';
import type { GardenEditorActions, GardenPersistence } from '@/features/layout-editor/garden/types/gardenEditorActions';
import type { GardenPanel } from '@/features/layout-editor/garden/types/gardenPanel';
import type { GardenSession } from '@/features/layout-editor/garden/types/gardenSession';
import { GardenStorageError } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useWorkspaceBeforeSignOut } from '@/shared/navigation/workspaceNavigationContext';

/** What leaving needs: the session, the save queue, the screen's callbacks and the bed being edited. */
export type GardenLeaveScope = {
  readonly session: GardenSession;
  readonly persistence: GardenPersistence;
  readonly actions: GardenEditorActions;
  readonly setPanel: Dispatch<SetStateAction<GardenPanel | null>>;
  readonly editingBed: Bed | undefined;
  readonly bedDraftValid: boolean;
};

/** Whether the editor is leaving, and the ways out. */
export type GardenLeave = {
  readonly leaving: boolean;
  readonly beforeSignOut: () => Promise<string | null>;
  readonly chooseGardens: () => Promise<void>;
  readonly openCalendar: () => Promise<void>;
  readonly deleteCurrentGarden: () => Promise<void>;
};

export function useGardenLeave(scope: GardenLeaveScope): GardenLeave {
  const { session, persistence, actions, setPanel, editingBed, bedDraftValid } = scope;
  const { onChooseGardens, onOpenCalendar, onDeleteGarden } = actions;
  const { t } = useI18n();
  const [leaving, setLeaving] = useState(false);
  async function beforeSignOut() {
    if (session.hasLocalChanges?.()) return t('timeline.discardHelp');
    if (editingBed && !bedDraftValid) return t('editor.finishAreaSignout');
    return persistence.beforeLeaving();
  }
  useWorkspaceBeforeSignOut(beforeSignOut);
  async function chooseGardens() {
    if (leaving) return;
    setLeaving(true);
    const error = await persistence.beforeLeaving();
    if (!error) {
      setPanel(null);
      onChooseGardens();
    }
    setLeaving(false);
  }
  async function openCalendar() {
    if (leaving || !onOpenCalendar) return;
    setLeaving(true);
    setPanel(null);
    try {
      if (!(await persistence.beforeLeaving())) onOpenCalendar();
    } finally {
      setLeaving(false);
    }
  }
  async function deleteCurrentGarden() {
    const error = await persistence.beforeLeaving();
    if (error) throw new GardenStorageError(error, { conflict: persistence.status.conflict });
    await onDeleteGarden?.(persistence.getCurrent());
  }
  return { leaving, beforeSignOut, chooseGardens, openCalendar, deleteCurrentGarden };
}
