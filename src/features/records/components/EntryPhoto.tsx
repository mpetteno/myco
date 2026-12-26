import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import { photographedWork } from '@/domain/calendar/workPhotos';

import { WorkPhoto } from './WorkPhoto';

type Props = { entry: CalendarEntry; disabled: boolean };

/** The photo of an entry of a calendar, with the button that adds or changes it; nothing for work not done. */
export function EntryPhoto({ entry, disabled }: Props) {
  const work = photographedWork(entry);
  return (
    work && <WorkPhoto key={work.id} gardenId={entry.gardenId} work={work} name={entry.title} disabled={disabled} />
  );
}
