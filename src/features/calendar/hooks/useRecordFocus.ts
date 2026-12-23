/*
 * Where the focus goes when work recorded from its card takes the Record done button away with it,
 * as the list is read again after the dialog closed: the title of the card, or that of the agenda
 * when the card left the days or the status shown. While the dialog is open its sheet does the same.
 */

import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';

import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import { focusIfShown, nothingFocused } from '@/shared/ui/focusIfShown';

export type RecordFocus = {
  /** The agenda and its cards are marked `data-focus-place`, each with a title that takes the focus. */
  readonly agenda: RefObject<HTMLElement | null>;
  /** Remembers the entry whose Record done was pressed. */
  readonly pressed: (entry: CalendarEntry) => void;
};

/** `entries` are the entries the agenda shows. */
export function useRecordFocus(entries: readonly CalendarEntry[]): RecordFocus {
  const agenda = useRef<HTMLElement>(null);
  const waiting = useRef<string>(undefined);
  useLayoutEffect(() => {
    const id = waiting.current;
    if (!id || entries.some((entry) => entry.id === id && entry.activity?.status === 'planned')) return;
    waiting.current = undefined;
    if (!nothingFocused()) return;
    const title = (place: string) => agenda.current?.querySelector<HTMLElement>(`${place}[tabindex="-1"]`);
    focusIfShown(title(`[data-focus-place="${id}"] `) ?? title(''));
  }, [entries]);
  return {
    agenda,
    pressed: (entry) => {
      waiting.current = entry.id;
    },
  };
}
