/*
 * The agenda filters of the work calendar. On a computer they apply as they change; on a
 * phone they are edited as a draft in a sheet and apply together.
 */

import { useState } from 'react';

import type { CalendarFilters } from '@/features/calendar/types/workCalendar';

/** The applied filters, the values the fields show, and the moves of the phone draft. */
export type WorkFilters = {
  readonly current: CalendarFilters;
  /** The draft while the phone sheet is open, else the applied filters. */
  readonly values: CalendarFilters;
  readonly count: number;
  readonly drafting: boolean;
  readonly change: (change: Partial<CalendarFilters>) => void;
  readonly startDraft: () => void;
  readonly clearDraft: () => void;
  readonly closeDraft: () => void;
  readonly applyDraft: () => void;
};

/** onStatus runs when an applied change picks another status. */
export function useWorkFilters(gardenId: string, onStatus: (status: string) => void): WorkFilters {
  const [scope, setScope] = useState('current'),
    [selected, setSelected] = useState<readonly string[]>([gardenId]);
  const [bed, setBed] = useState(''),
    [status, setStatus] = useState(''),
    [activity, setActivity] = useState('');
  const [draft, setDraft] = useState<CalendarFilters>();
  const current = { scope, selected, bed, status, activity };
  function apply(values: CalendarFilters) {
    setScope(values.scope);
    setSelected(values.selected);
    setBed(values.bed);
    setActivity(values.activity);
    if (values.status !== status) {
      setStatus(values.status);
      onStatus(values.status);
    }
  }
  return {
    current,
    values: draft ?? current,
    count: Number(scope !== 'current') + Number(!!bed) + Number(!!status) + Number(!!activity),
    drafting: !!draft,
    change: (change) => (draft ? setDraft({ ...draft, ...change }) : apply({ ...current, ...change })),
    startDraft: () => setDraft(current),
    clearDraft: () => setDraft({ scope: 'current', selected: [gardenId], bed: '', status: '', activity: '' }),
    closeDraft: () => setDraft(undefined),
    applyDraft: () => {
      if (draft) apply(draft);
      setDraft(undefined);
    },
  };
}
