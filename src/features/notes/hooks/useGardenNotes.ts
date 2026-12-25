/*
 * The state of a garden's notes screen: the form shown over the list or the note a delete is
 * asked about, the save in progress, the filters, and the focus and Back handling. Leaving a
 * changed form asks first. A saved or deleted note, or a refresh, reads every list of the
 * garden's notes again; the screen holds whether such a read runs and whether the last one
 * failed, for its list to say so. See docs/saved-gardens.md, "Garden Notes".
 */

import { isCancelledError, useQueryClient } from '@tanstack/react-query';
import { useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

import { noteTargetKey, wholeGarden } from '@/domain/notes/notes';
import type { Note, NoteTarget } from '@/domain/notes/notes';
import { deleteNote } from '@/features/notes/api/noteRepository';
import { notesKey } from '@/features/notes/api/queries';
import { useNoteFilters } from '@/features/notes/hooks/useNoteFilters';
import type { NoteFilterState } from '@/features/notes/hooks/useNoteFilters';
import type { NoteFormEvents } from '@/features/notes/hooks/useNoteForm';
import type {
  NoteListFilters,
  NotesDisplay,
  NotesEvents,
  NotesGarden,
  NotesListRead,
  NotesOpening,
  NoteScreen,
} from '@/features/notes/types/gardenNotes';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useBackStep } from '@/shared/navigation/AddressProvider';
import { backLevels } from '@/shared/navigation/backSteps';
import { useGuardedBack } from '@/shared/navigation/workspaceNavigationContext';

/** What the notes screen is opened with. */
export type NotesScreenOptions = {
  readonly garden: NotesGarden;
  readonly opening: NotesOpening;
  readonly display: NotesDisplay;
  readonly onClose: () => void;
  readonly events: NotesEvents;
  /** The screen's title and scrolled list, which the screen draws; the state holds no ref of its own. */
  readonly heading: RefObject<HTMLHeadingElement | null>;
  readonly scroll: RefObject<HTMLDivElement | null>;
};

/** The notes screen's state and what its parts can do. */
export type NotesScreenState = {
  readonly filters: NoteFilterState;
  readonly screen: NoteScreen | undefined;
  /** The note being edited or deleted. */
  readonly note: Note | undefined;
  /** The place a new or edited note starts on. */
  readonly initialTarget: NoteTarget;
  /** A form fills the screen. A delete is asked in a dialog over the list instead. */
  readonly screenOpen: boolean;
  /** The new note was opened directly, so leaving it closes the notes screen. */
  readonly direct: boolean;
  /**
   * The list is mounted, hidden behind any form, so it keeps the pages it has loaded. Notes opened
   * on a new note read no list until that first form closes.
   */
  readonly listShown: boolean;
  readonly pending: boolean;
  /** The open form was changed. */
  readonly dirty: boolean;
  /** The phone shows that a note was saved. */
  readonly saved: boolean;
  /** The reads of the notes this screen asked for. */
  readonly listRead: NotesListRead;
  /** What the open form tells the screen: a save running, a change, a save, Cancel and Discard. */
  readonly formEvents: NoteFormEvents;
  /** The notes the list shows: the place the screen was opened on, else the filters applied. */
  readonly feedFilters: NoteListFilters;
  /** Reads the garden's notes again. */
  readonly reload: () => void;
  readonly openScreen: (next: NoteScreen) => void;
  /** Leaves the open screen; a changed form is asked about first. */
  readonly goBack: () => void;
  /** Before the menu leaves the notes: closes an unchanged screen. A changed form is asked about by the
   * leave prompt the menu opens. Answers false while a save runs. */
  readonly beforeMenu: () => boolean;
  /** Deletes the note asked about and shows the list. Rejects when the delete failed. */
  readonly remove: () => Promise<void>;
  readonly applyFilters: () => void;
};

export function useGardenNotes({
  garden,
  opening,
  display,
  onClose,
  events,
  // Named as refs, so that the React Compiler lets the effects and handlers below use them.
  heading: headingRef,
  scroll: scrollRef,
}: NotesScreenOptions): NotesScreenState {
  const { active = true } = display;
  const phoneLayout = usePhoneLayout();
  const { onScreenChange, onSaved } = events;
  const client = useQueryClient();
  const returnFocus = useRef<HTMLElement>(null);
  const filters = useNoteFilters();
  const [screen, setScreen] = useState<NoteScreen | undefined>(() =>
    opening.startInForm ? { kind: 'new', direct: true } : undefined,
  );
  const [pending, setPending] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  // The reads of the notes asked for that are running, and whether the last one failed.
  const [reads, setReads] = useState({ running: 0, failed: false });
  const note = screen && 'note' in screen ? screen.note : undefined;
  const original = note?.target ?? filters.applied.location ?? opening.defaultTarget ?? opening.target ?? wholeGarden;
  const initialTarget = garden.targets.find((option) => noteTargetKey(option) === noteTargetKey(original)) ?? original;
  const screenOpen = !!screen && screen.kind !== 'delete';
  const direct = screen?.kind === 'new' && !!screen.direct;

  // On a phone the browser's Back closes a note, then the list, unless a tab of the workspace holds it.
  useBackStep(backLevels.noteForm, active && screenOpen ? { onClick: goBack } : undefined);
  useBackStep(backLevels.notes, active && !direct && !display.embedded ? { onClick: onClose } : undefined);
  const guardedClose = useGuardedBack(closeScreen);
  // On a computer a form takes the place of the list, so each starts at its top.
  // The refs come from the screen and never change; they are named for the hooks' lint.
  useLayoutEffect(() => {
    const list = scrollRef.current;
    if (!phoneLayout && list) list.scrollTop = 0;
  }, [phoneLayout, screenOpen, scrollRef]);
  useLayoutEffect(() => {
    // The dialog that asks about a delete takes the focus itself.
    if (!active || screen?.kind === 'delete') return;
    const origin = !screen && returnFocus.current;
    if (origin && origin.isConnected) origin.focus({ preventScroll: true });
    else headingRef.current?.focus({ preventScroll: true });
    if (!screen) returnFocus.current = null;
  }, [active, phoneLayout, screen, headingRef]);

  // The phone hides its header and tabs while a screen is open, so it is told, before it paints.
  // The screen stays this hook's own: focus and the browser's Back move it, and a screen can be
  // open from the start; held by the phone, it would be passed down through the notes tab and kept
  // in step on a computer as well.
  useLayoutEffect(() => onScreenChange?.(screenOpen), [onScreenChange, screenOpen]);

  // Every list of the garden's notes: those on screen are read again before this answers, which
  // it never does with a rejection. A read replaced by a newer one is no failure.
  function readAgain(): Promise<void> {
    setReads((now) => ({ running: now.running + 1, failed: false }));
    return client.invalidateQueries({ queryKey: notesKey(garden.id) }, { throwOnError: true }).then(
      () => setReads((now) => ({ ...now, running: now.running - 1 })),
      (problem: unknown) =>
        setReads((now) => ({ running: now.running - 1, failed: now.failed || !isCancelledError(problem) })),
    );
  }

  function openScreen(next: NoteScreen) {
    const returns = phoneLayout || next.kind === 'delete';
    if (returns && document.activeElement instanceof HTMLElement) returnFocus.current = document.activeElement;
    setSaved(false);
    setScreen(next);
  }

  function showFeed() {
    setScreen(undefined);
    setDirty(false);
  }

  function closeScreen() {
    if (direct) onClose();
    else showFeed();
  }

  function goBack() {
    if (pending) return;
    // The form is registered with the leave prompt: its Save or Discard closes the screen.
    if (dirty) guardedClose();
    else closeScreen();
  }

  function beforeMenu() {
    if (pending) return false;
    if (!dirty) closeScreen();
    return true;
  }

  function noteSaved() {
    void readAgain();
    if (phoneLayout && direct && onSaved) {
      onSaved();
      return;
    }
    setSaved(!!phoneLayout);
    showFeed();
  }

  async function remove() {
    if (!note) return;
    await deleteNote(garden.id, note);
    await readAgain();
    // The note's own button goes with it, so the focus returns to the title.
    returnFocus.current = null;
    showFeed();
  }

  return {
    filters,
    screen,
    listShown: !direct,
    note,
    initialTarget,
    screenOpen,
    direct,
    pending,
    dirty,
    saved,
    listRead: { pending: reads.running > 0, failed: reads.failed, retry: () => void readAgain() },
    // Discard drops the form's changes and shows the list.
    formEvents: {
      onPending: (saving) => setPending(saving),
      onDirty: () => setDirty(true),
      onSaved: noteSaved,
      onCancel: goBack,
      onDiscard: showFeed,
    },
    feedFilters: {
      target: opening.target ?? filters.applied.location,
      kind: filters.applied.kind,
      category: filters.applied.category,
    },
    reload: () => void readAgain(),
    openScreen,
    goBack,
    beforeMenu,
    remove,
    applyFilters: () => {
      filters.applySheet();
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
    },
  };
}
