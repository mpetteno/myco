/*
 * The workspace's save as the forms of recorded work under the garden's page reach it (care and
 * the care put aside, the materials spread, the photos of work): a change of the workspace like
 * any other, one at a time, with its kept request id. The activity a save answers shows at once
 * among the garden's work, and the work is read again; work of another garden, changed from the
 * full calendar, is read again before the save answers. The function is the same one for as long
 * as the workspace is open, so the forms that read it are not drawn again when the workspace
 * changes.
 */

import { useState } from 'react';

import type { WorkspaceState } from '@/features/garden-workspace/types/workspaceTypes';
import { workKey } from '@/features/records/api/queries';
import type { SaveWork, WorkChange } from '@/features/records/hooks/workSaveScope';
import { dataError } from '@/shared/errors/dataError';
import { useLatest } from '@/shared/hooks/useLatest';

import type { WorkspaceRefresh } from './useWorkspaceRefresh';

// The parts of the workspace this hook reads.
type Parts = Pick<WorkspaceState, 'garden' | 'sendChange' | 'isAlive' | 'activitiesSaved'>;

/** The save the garden's page offers the forms under it. */
export function useWorkspaceWorkSave(workspace: Parts, { refresh }: WorkspaceRefresh): SaveWork {
  async function save({ gardenId, key, send, marks = [] }: WorkChange) {
    const own = gardenId === workspace.garden.id;
    const sent = await workspace.sendChange({
      key,
      marks: own ? marks : [...marks, workKey(gardenId)],
      send: async (ids) => {
        const activity = await send(ids);
        if (!activity || !own || !workspace.isAlive()) return;
        workspace.activitiesSaved([activity]);
        void refresh('keepDay');
      },
    });
    // The form shows why it was not saved.
    if (sent.status === 'busy') throw dataError('workspace.busy');
    if (sent.status === 'failed') throw sent.failure;
  }
  // Called from a form's save, in a later render than the one that handed it over.
  const latest = useLatest(save);
  const [kept] = useState((): SaveWork => (change) => latest.current(change));
  return kept;
}
