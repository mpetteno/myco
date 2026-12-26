import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import { photographedWork } from '@/domain/calendar/workPhotos';

import { WorkPhotoList } from './WorkPhotoList';

type Props = { entry: CalendarEntry; disabled: boolean };

/** The photos of an entry of a calendar, with the button that adds or changes them; nothing for work not done. */
export function EntryPhotos({ entry, disabled }: Props) {
  const work = photographedWork(entry);
  return (
    work && <WorkPhotoList key={work.id} gardenId={entry.gardenId} work={work} name={entry.title} disabled={disabled} />
  );
}
