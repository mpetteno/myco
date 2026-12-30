/*
 * The app's one Undo message: what was removed, with a way to take it back for a few seconds.
 * A screen shows it through useUndoMessage. The shell holds the store (UndoToastHost), and the
 * UndoToast on top draws the message: the page's own, or that of the Sheet opened last, since
 * a Sheet covers what is under it. A second message takes the place of the first. The time
 * stops while the message is pointed at or holds the focus.
 */

import { createContext, useContext, useEffect, useRef } from 'react';

import type { Message } from '@/shared/i18n/i18n';

/** What a screen says after a removal. */
export type UndoMessage = {
  /** What was removed, such as "Bed removed", worded while the toast draws. */
  readonly message: Message;
  /** Takes the removal back. */
  readonly onUndo: () => void;
  /** What gets the focus once the removal is taken back: the restored item, or the part that holds it. */
  readonly focus: () => HTMLElement | null;
};

/** The message on screen and the places that can draw it. */
export type UndoMessagesState = {
  readonly shown: (UndoMessage & { readonly id: number }) | undefined;
  /** The places in the order they opened: the last one draws the message. */
  readonly places: readonly string[];
};

const undoHolds = ['pointer', 'focus'] as const;

/** What holds the time of a message: the pointer over it, or the focus in it. */
export type UndoHold = (typeof undoHolds)[number];

/** The store of the Undo message. */
export type UndoMessages = {
  readonly subscribe: (listener: () => void) => () => void;
  readonly state: () => UndoMessagesState;
  /** Shows a message in place of any other, and answers its id. */
  readonly show: (message: UndoMessage) => number;
  /** Takes the message away: the one with this id, or whichever is shown. */
  readonly dismiss: (id?: number) => void;
  /** Stops the time of the message until every hold is released. */
  readonly hold: (reason: UndoHold) => void;
  readonly release: (reason: UndoHold) => void;
  /** A place over the page that can draw the message opened. Answers how to close it. */
  readonly opened: (place: string) => () => void;
};

/** The place under every other: the page itself, whose UndoToast the host draws. */
export const pagePlace = 'page';

// How long a message stays, in milliseconds.
const SHOWN_MS = 8000;

/** The store, for the screens under UndoToastHost. Without one, a message is not shown. */
export const UndoMessagesContext = createContext<UndoMessages | undefined>(undefined);

/** A store with no message, and the page as its only place. */
export function createUndoMessages(): UndoMessages {
  const listeners = new Set<() => void>();
  const holds = new Set<UndoHold>();
  let state: UndoMessagesState = { shown: undefined, places: [pagePlace] };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastId = 0;

  // Draws the new state and starts the time of its message again, unless something holds it.
  function change(next: Partial<UndoMessagesState>) {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
    wait();
  }
  function wait() {
    clearTimeout(timer);
    if (state.shown && !holds.size) timer = setTimeout(() => dismiss(), SHOWN_MS);
  }
  function dismiss(id?: number) {
    if (state.shown && (id === undefined || state.shown.id === id)) change({ shown: undefined });
  }
  // The message moves to another place, where nothing points at it yet.
  function place(places: readonly string[]) {
    holds.clear();
    change({ places });
  }
  return {
    subscribe: (listener) => heard(listeners, listener),
    state: () => state,
    show: (message) => {
      lastId += 1;
      holds.clear();
      change({ shown: { ...message, id: lastId } });
      return lastId;
    },
    dismiss,
    hold: (reason) => {
      holds.add(reason);
      wait();
    },
    release: (reason) => {
      holds.delete(reason);
      wait();
    },
    opened: (name) => {
      place([...state.places, name]);
      return () => place(state.places.filter((item) => item !== name));
    },
  };
}

/**
 * The Undo message of one screen: `show` puts it up, and `dismiss` takes it away once what it
 * would undo is no longer the last change. It goes with the screen too: when the screen
 * closes, and while `visible` is false, as when the person went to another screen or page.
 */
export function useUndoMessage(visible = true): { show: (message: UndoMessage) => void; dismiss: () => void } {
  const messages = useContext(UndoMessagesContext);
  const shown = useRef<number>(undefined);
  useEffect(
    () => () => {
      if (shown.current !== undefined) messages?.dismiss(shown.current);
    },
    [messages],
  );
  useEffect(() => {
    if (!visible && shown.current !== undefined) messages?.dismiss(shown.current);
  }, [visible, messages]);
  return {
    show: (message) => {
      shown.current = messages?.show(message);
    },
    dismiss: () => {
      if (shown.current !== undefined) messages?.dismiss(shown.current);
    },
  };
}

// Adds a listener, and answers how to take it away.
function heard(listeners: Set<() => void>, listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
