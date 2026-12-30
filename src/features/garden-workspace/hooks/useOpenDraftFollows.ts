/*
 * The open draft follows the garden. Work recorded in the garden changes the open drafts in the
 * database, each one version on, so the draft the editor holds would no longer save. When the
 * list of drafts shows the open one at a later version than the editor last saved, the draft is
 * read again and opened in its place, on the bed its editor had open. A bed that shows a plan
 * the draft has not taken stays as it is: its save says the draft changed.
 * See docs/actual-state.md, "Open drafts follow the garden".
 */

import { useEffect, useEffectEvent, useRef } from 'react';

import type { WorkspaceState } from '@/features/garden-workspace/types/workspaceTypes';
import { loadDraft } from '@/features/records/api/draftRepository';

// The parts of the workspace this hook reads.
type Parts = Pick<WorkspaceState, 'drafts' | 'draftEditor' | 'draftListed' | 'isAlive' | 'model' | 'now' | 'send'>;

/** Opens the open draft again once the database has changed it. */
export function useOpenDraftFollows(workspace: Parts): void {
  const saved = workspace.model.openDraft?.saved;
  const listed = workspace.drafts.find((item) => item.id === saved?.id);
  const behind = !!saved && !!listed && !listed.closedAt && listed.version > saved.version;
  // The version being read: the list may answer again before the draft does.
  const reading = useRef<string>(undefined);

  const follow = useEffectEvent(async (id: string, version: number) => {
    const editor = workspace.draftEditor.current;
    if (editor?.bedUnsaved?.() || reading.current === `${id}:${version}`) return;
    reading.current = `${id}:${version}`;
    // What the editor still sends goes first: its answer may be the very version the list shows.
    await editor?.finishSaves?.();
    // A failed read leaves the draft as it is, until the list shows it changed again.
    const value = await loadDraft(id).catch(() => undefined);
    reading.current = undefined;
    const open = workspace.now().openDraft?.saved;
    if (!value || !workspace.isAlive() || value.closedAt) return;
    if (open?.id !== id || value.version <= open.version || editor?.bedUnsaved?.()) return;
    workspace.send({ type: 'draftOpened', draft: value, bedId: editor?.getEditingBedId?.() ?? undefined });
    workspace.draftListed(value);
  });

  useEffect(() => {
    if (behind && saved && listed) void follow(saved.id, listed.version);
  }, [behind, saved, listed]);
}
