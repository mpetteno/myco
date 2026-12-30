import { parseGardenBedKey } from '@/domain/calendar/gardenBedKey';
import type { ShownWorkCalendar } from '@/features/calendar/hooks/useWorkCalendar';

import { DayPhotos } from './DayPhotos';

type Props = {
  /** The one day shown. */
  day: string;
  work: Pick<ShownWorkCalendar, 'covered' | 'entries' | 'filters'>;
  disabled: boolean;
};

/** The final photos of the day shown, for each garden covered; of one bed when the filters choose it. */
export function WorkDayPhotos({ day, work, disabled }: Props) {
  const { covered, entries, filters } = work;
  const bed = parseGardenBedKey(filters.current.bedKey);
  const gardens = covered.filter(({ id }) => !bed || bed.gardenId === id);
  return gardens.map(({ id, name }) => (
    <DayPhotos
      key={id}
      gardenId={id}
      gardenName={covered.length > 1 ? name : undefined}
      day={day}
      bedId={bed?.bedId}
      entries={entries.filter((entry) => entry.gardenId === id)}
      disabled={disabled}
    />
  ));
}
