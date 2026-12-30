/*
 * Where the garden workspace stands, held as one model: the page, Actual state's view and state
 * shown, the list of drafts, the open draft, the correction, the notes, the phone's screens,
 * the dialogs and the questions. It starts at the page, view and draft the address names for
 * this garden; under an address that names none, as the catalogue's or a calendar's, at the
 * page the person came from, and else at the garden's first. The moves send events; see
 * utils/workspaceModel.ts. An event changes the model at once (`now`), and the screen from the
 * next render. Two things here talk to the browser: the question before a tab closes on a
 * correction with changes, and the focus given back when the notes close.
 */

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

import type { NotesLocation, WorkspaceEvent, WorkspaceModel } from '@/features/garden-workspace/types/workspaceModel';
import type { WorkspacePosition } from '@/features/garden-workspace/types/workspaceTypes';
import { startingModel, startingView, workspaceReducer } from '@/features/garden-workspace/utils/workspaceModel';
import type { EditorBridge } from '@/features/layout-editor/garden/types/editorBridge';
import { useLatest } from '@/shared/hooks/useLatest';
import { useAddress } from '@/shared/navigation/AddressProvider';
import { focusIfShown } from '@/shared/ui/focusIfShown';
import { localDay } from '@/shared/units/days';

/** Where the workspace of one garden stands, and how to move it. */
export function useWorkspaceModel(gardenId: string, phoneLayout: boolean): WorkspacePosition {
  const { place, previous } = useAddress();
  const [initialView] = useState(() => startingView(place, previous, gardenId));
  const [model, setModel] = useState(() => startingModel(initialView, { phoneLayout, today: localDay() }));
  // The model at once, for the reads after an await: the state shows from the next render.
  const current = useRef(model);
  const [phoneVisited, setPhoneVisited] = useState(phoneLayout);
  if (phoneLayout && !phoneVisited) setPhoneVisited(true);
  const latest = useLatest(model);
  const shownStateRef = useLatest(model.shownState);
  const draftEditor = useRef<EditorBridge>(null);
  const correctionEditor = useRef<EditorBridge>(null);

  function send(event: WorkspaceEvent) {
    current.current = workspaceReducer(current.current, event);
    setModel(current.current);
  }
  const now = () => current.current;
  const rememberFocus = useNotesFocus(model.notes);
  useUnsavedCorrectionQuestion(now, correctionEditor);

  return {
    ...model,
    model,
    initialView,
    phoneLayout,
    phoneVisited,
    send,
    now,
    shownStateRef,
    bedForNextDraft: () => latest.current.bedIdForNextDraft,
    draft: model.openDraft?.opened,
    draftEditor,
    correctionEditor,
    correctionUnsaved: () => now().correctionDirty || !!correctionEditor.current?.bedUnsaved?.(),
    openNotes: (location, origin) => {
      rememberFocus(origin);
      send({ type: 'notesOpened', location });
    },
    closeNotes: () => send({ type: 'notesClosed' }),
  };
}

// Remembers what had the focus when the notes open, and gives it back when they close.
function useNotesFocus(notes: NotesLocation | undefined): (origin?: HTMLElement) => void {
  const notesOrigin = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    if (notes || !notesOrigin.current) return;
    const origin = notesOrigin.current;
    notesOrigin.current = null;
    focusIfShown(origin);
  }, [notes]);

  return (origin) => {
    notesOrigin.current = origin ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  };
}

// Closing the tab asks first while a correction has changes to lose.
function useUnsavedCorrectionQuestion(now: () => WorkspaceModel, correctionEditor: RefObject<EditorBridge | null>) {
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      const { correction, correctionDirty } = now();
      // A bed open in the correction's editor may show a plan the garden has not taken.
      if (correction && (correctionDirty || correctionEditor.current?.bedUnsaved?.())) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [now, correctionEditor]);
}
