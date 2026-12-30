/*
 * Where the phone workspace stands: its tab, the activity or bed opened over it, the notes
 * opened over that, and where the focus and the scroll go back to when each one closes.
 */

import { useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

import type { NoteTarget } from '@/domain/notes/notes';
import type {
  PhoneDetail,
  PhoneDisplay,
  PhoneNoteView,
  PhoneTab,
} from '@/features/garden-workspace/types/phoneWorkspace';
import type { PhoneNoteMode } from '@/features/notes/components/PhoneNoteActions';
import { useBackStep } from '@/shared/navigation/AddressProvider';
import { backLevels } from '@/shared/navigation/backSteps';
import { focusIfShown } from '@/shared/ui/focusIfShown';

type SavedScroll = { element: HTMLDivElement; top: number };

/** The phone workspace's place, the elements it keeps track of, and the ways to move. */
export type PhoneNavigation = {
  readonly tab: PhoneTab;
  readonly detail: PhoneDetail | undefined;
  readonly noteView: PhoneNoteView | undefined;
  /** The notes tab has been opened once, so its list stays mounted. */
  readonly notesVisited: boolean;
  readonly noteSaved: boolean;
  /** Says that a note was saved, until the person moves on. */
  readonly showNoteSaved: () => void;
  readonly refs: {
    readonly heading: RefObject<HTMLHeadingElement | null>;
    readonly detailHeading: RefObject<HTMLHeadingElement | null>;
    readonly recapScroll: RefObject<HTMLDivElement | null>;
    readonly agendaScroll: RefObject<HTMLDivElement | null>;
    readonly detailScroll: RefObject<HTMLDivElement | null>;
  };
  readonly chooseTab: (next: PhoneTab) => void;
  readonly openDetail: (next: PhoneDetail) => void;
  readonly closeDetail: () => void;
  readonly openNotes: (target: NoteTarget, mode: PhoneNoteMode, origin: HTMLElement) => void;
  readonly closeNotes: () => void;
  /** The element to focus when the workspace is shown again; by default the one focused now. */
  readonly returnFocusTo: (element?: HTMLElement | null) => void;
  /** Keeps the recap's scroll, to put it back when the workspace is shown again. */
  readonly saveRecapScroll: () => void;
};

export function usePhoneNavigation({ active, visible }: PhoneDisplay, recordPending: boolean): PhoneNavigation {
  const [tab, setTab] = useState<PhoneTab>('recap');
  const [detail, setDetail] = useState<PhoneDetail>();
  const [noteView, setNoteView] = useState<PhoneNoteView>();
  const [notesVisited, setNotesVisited] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const focusOnReturn = useRef<HTMLElement>(null);
  const detailOrigin = useRef<HTMLElement>(null);
  const noteOrigin = useRef<HTMLElement>(null);
  const recapScroll = useRef<HTMLDivElement>(null);
  const agendaScroll = useRef<HTMLDivElement>(null);
  const detailScroll = useRef<HTMLDivElement>(null);
  const noteReturnScroll = useRef<SavedScroll>(null);
  const savedScroll = useRef<SavedScroll>(null);
  useBackStep(backLevels.tab, tab === 'recap' ? undefined : { onClick: () => chooseTab('recap') });
  useBackStep(backLevels.detail, detail && { onClick: closeDetail, disabled: recordPending });

  useLayoutEffect(() => {
    if (!active || !visible || noteView) return;
    if (noteReturnScroll.current) {
      const { element, top } = noteReturnScroll.current;
      element.scrollTop = top;
      noteReturnScroll.current = null;
    }
    if (!detail && savedScroll.current) {
      const { element, top } = savedScroll.current;
      element.scrollTop = top;
      savedScroll.current = null;
    }
    const origin = focusOnReturn.current;
    if (!focusIfShown(origin)) (detail ? detailHeading : heading).current?.focus({ preventScroll: true });
    focusOnReturn.current = null;
  }, [active, visible, tab, detail, noteView]);

  function chooseTab(next: PhoneTab) {
    if (next === 'notes') setNotesVisited(true);
    setNoteSaved(false);
    setTab(next);
  }

  function openDetail(next: PhoneDetail) {
    const scroll = (tab === 'activities' ? agendaScroll : recapScroll).current;
    if (scroll) savedScroll.current = { element: scroll, top: scroll.scrollTop };
    detailOrigin.current = activeElement();
    setNoteSaved(false);
    setDetail(next);
  }

  function closeDetail() {
    focusOnReturn.current = detailOrigin.current;
    setDetail(undefined);
  }

  function openNotes(target: NoteTarget, mode: PhoneNoteMode, origin: HTMLElement) {
    noteOrigin.current = origin;
    const scroll = detail ? detailScroll.current : recapScroll.current;
    noteReturnScroll.current = scroll && { element: scroll, top: scroll.scrollTop };
    setNoteSaved(false);
    setNoteView({ target, mode });
  }

  function closeNotes() {
    focusOnReturn.current = noteOrigin.current;
    setNoteView(undefined);
  }

  function returnFocusTo(element: HTMLElement | null = activeElement()) {
    focusOnReturn.current = element;
  }

  function saveRecapScroll() {
    if (recapScroll.current) savedScroll.current = { element: recapScroll.current, top: recapScroll.current.scrollTop };
  }

  return {
    tab,
    detail,
    noteView,
    notesVisited,
    noteSaved,
    showNoteSaved: () => setNoteSaved(true),
    refs: { heading, detailHeading, recapScroll, agendaScroll, detailScroll },
    chooseTab,
    openDetail,
    closeDetail,
    openNotes,
    closeNotes,
    returnFocusTo,
    saveRecapScroll,
  };
}

// The focused element, when it is one the workspace can focus again.
function activeElement(): HTMLElement | null {
  return document.activeElement instanceof HTMLElement ? document.activeElement : null;
}
