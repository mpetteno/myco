/*
 * The notes panel of the garden workspace, beside its navigation model. Nothing here talks to
 * the backend: the workspace's data is useWorkspaceData.ts's.
 */

import { useLayoutEffect, useRef, useState } from 'react';

import type { NotesLocation, WorkspaceNotes } from '@/features/garden-workspace/types/workspaceTypes';

/** The notes panel, and the focus it gives back when it closes. */
export function useWorkspaceNotes(): WorkspaceNotes {
  const [notes, setNotes] = useState<NotesLocation>();
  const [externalNoteRevision, setExternalNoteRevision] = useState(0);
  const notesOrigin = useRef<HTMLElement>(null);

  function openNotes(location: NotesLocation, origin?: HTMLElement) {
    notesOrigin.current = origin ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setNotes(location);
  }

  useLayoutEffect(() => {
    if (notes || !notesOrigin.current) return;
    const origin = notesOrigin.current;
    notesOrigin.current = null;
    if (origin.isConnected && !origin.closest('[hidden], [inert]')) origin.focus({ preventScroll: true });
  }, [notes]);

  return {
    notes,
    externalNoteRevision,
    openNotes,
    closeNotes: () => setNotes(undefined),
    noteChanged: () => setExternalNoteRevision((value) => value + 1),
  };
}
