/*
 * Opens a calendar entry in the timeline, one at a time. A failure is shown as the calendar's
 * error unless the calendar has gone away meanwhile.
 */

import { useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import type { WorkEntry } from '@/domain/activities/workModel';
import { taskError } from '@/features/calendar/api/taskErrors';
import type { TimelineWorkCalendar } from '@/features/calendar/types/workCalendar';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** Whether an entry is being opened, and how to open one. */
export type OpenEntry = { readonly opening: boolean; readonly open: (entry: WorkEntry) => Promise<void> };

export function useOpenEntry(timeline: TimelineWorkCalendar, setError: Dispatch<SetStateAction<string>>): OpenEntry {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const [opening, setOpening] = useState(false);
  const busy = useRef(false),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  async function open(entry: WorkEntry) {
    if (busy.current) return;
    busy.current = true;
    setOpening(true);
    setError('');
    try {
      await timeline.onEntry(entry);
    } catch (problem) {
      if (alive.current) setError(storageErrorText(taskError(problem), t));
    } finally {
      busy.current = false;
      if (alive.current) setOpening(false);
    }
  }
  return { opening, open };
}
