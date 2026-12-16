/*
 * The state of a garden's notes screen: the screen shown over the list, the save or delete in
 * progress, the filters, and the focus and Back handling. Leaving a changed form asks first.
 * See docs/saved-gardens.md, "Garden Notes".
 */

import { useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

import { targetKey, wholeGarden } from '@/domain/notes/noteModel';
import type { Note, NoteTarget } from '@/domain/notes/noteModel';
import { deleteNote } from '@/features/notes/api/noteRepository';
import { useNoteBrowserBack } from '@/features/notes/hooks/useNoteBrowserBack';
import { useNoteFilters } from '@/features/notes/hooks/useNoteFilters';
import type { NoteFilterState } from '@/features/notes/hooks/useNoteFilters';
import type { NotesDisplay, NotesEvents, NotesGarden, NotesOpening, Screen } from '@/features/notes/types/gardenNotes';
import { toDataError } from '@/shared/errors/dataError';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useGuardedBack } from '@/shared/navigation/workspaceNavigationContext';

/** What the notes screen is opened with. */
export type NotesScreenOptions = {
  readonly garden: NotesGarden;
  readonly opening: NotesOpening;
  readonly display: NotesDisplay;
  readonly onClose: () => void;
  readonly events: NotesEvents;
};

/** The notes screen's state and what its parts can do. */
export type NotesScreenState = {
  readonly heading: RefObject<HTMLHeadingElement | null>;
  readonly scroll: RefObject<HTMLDivElement | null>;
  readonly filters: NoteFilterState;
  readonly screen: Screen | undefined;
  /** The note being edited or deleted. */
  readonly note: Note | undefined;
  /** The place a new or edited note starts on. */
  readonly initialTarget: NoteTarget;
  /** A form fills the screen; on the phone a delete is asked in a sheet instead. */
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
  readonly error: TranslationKey | undefined;
  /** The phone shows that a note was saved. */
  readonly saved: boolean;
  /** Changes whenever the list has to be read again. */
  readonly refresh: number;
  readonly setPending: (pending: boolean) => void;
  readonly markDirty: () => void;
  readonly reload: () => void;
  readonly openScreen: (next: Screen) => void;
  /** Leaves the open screen; a changed form is asked about first. Answers whether it left at once. */
  readonly goBack: () => boolean;
  /** Before the menu leaves the notes: closes an unchanged screen. A changed form is asked about by the
   * leave prompt the menu opens. Answers false while a save or delete runs. */
  readonly beforeMenu: () => boolean;
  /** Drops the form's changes and shows the list, when the leave prompt's Discard is chosen. */
  readonly discard: () => void;
  readonly noteSaved: () => void;
  readonly remove: () => Promise<void>;
  readonly applyFilters: () => void;
};

export function useGardenNotes({ garden, opening, display, onClose, events }: NotesScreenOptions): NotesScreenState {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { phone, active = true } = display;
  const { onScreenChange, onSaved, onChange } = events;
  const heading = useRef<HTMLHeadingElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement>(null);
  const filters = useNoteFilters();
  const [screen, setScreen] = useState<Screen | undefined>(() =>
    opening.startInForm ? { kind: 'new', direct: true } : undefined,
  );
  const [pending, setPending] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<TranslationKey>();
  const [refresh, setRefresh] = useState(0);
  const [saved, setSaved] = useState(false);
  const note = screen && 'note' in screen ? screen.note : undefined;
  const original = note?.target ?? filters.applied.location ?? opening.defaultTarget ?? opening.target ?? wholeGarden;
  const initialTarget = garden.targets.find((option) => targetKey(option) === targetKey(original)) ?? original;
  const screenOpen = !!screen && (!phone || screen.kind !== 'delete');
  const direct = screen?.kind === 'new' && !!screen.direct;

  useNoteBrowserBack(!!phone && active && screenOpen, goBack);
  const guardedClose = useGuardedBack(closeScreen);
  useLayoutEffect(() => {
    if (!phone && scroll.current) scroll.current.scrollTop = 0;
    if (!active) return;
    const origin = !screen && returnFocus.current;
    if (origin && origin.isConnected) origin.focus({ preventScroll: true });
    else heading.current?.focus({ preventScroll: true });
    if (!screen) returnFocus.current = null;
  }, [active, phone, screen]);

  useLayoutEffect(() => onScreenChange?.(screenOpen), [onScreenChange, screenOpen]);

  function openScreen(next: Screen) {
    if (phone && document.activeElement instanceof HTMLElement) returnFocus.current = document.activeElement;
    setSaved(false);
    setScreen(next);
  }

  function showFeed() {
    setScreen(undefined);
    setDirty(false);
    setError(undefined);
  }

  function closeScreen() {
    if (direct) onClose();
    else showFeed();
  }

  function goBack() {
    if (pending) return false;
    if (!dirty) {
      closeScreen();
      return true;
    }
    // The form is registered with the leave prompt: its Save or Discard closes the screen.
    guardedClose();
    return false;
  }

  function beforeMenu() {
    if (pending) return false;
    if (!dirty) closeScreen();
    return true;
  }

  function noteSaved() {
    onChange?.();
    if (phone && direct && onSaved) {
      onSaved();
      return;
    }
    setSaved(!!phone);
    setRefresh((value) => value + 1);
    showFeed();
  }

  async function remove() {
    if (!note || pending) return;
    setPending(true);
    setError(undefined);
    try {
      await deleteNote(garden.id, note);
      onChange?.();
      setRefresh((value) => value + 1);
      showFeed();
    } catch (problem) {
      setError(toDataError(problem).messageKey ?? 'notes.deleteFailed');
    } finally {
      setPending(false);
    }
  }

  return {
    heading,
    scroll,
    filters,
    screen,
    listShown: !direct,
    note,
    initialTarget,
    screenOpen,
    direct,
    pending,
    dirty,
    error,
    saved,
    refresh,
    setPending,
    markDirty: () => setDirty(true),
    reload: () => setRefresh((value) => value + 1),
    openScreen,
    goBack,
    beforeMenu,
    discard: showFeed,
    noteSaved,
    remove,
    applyFilters: () => {
      filters.applySheet();
      if (scroll.current) scroll.current.scrollTop = 0;
    },
  };
}
