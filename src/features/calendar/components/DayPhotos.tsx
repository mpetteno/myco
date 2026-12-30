import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import { dayPhotoPlaces } from '@/domain/calendar/workPhotos';
import { activityPlaceLabel } from '@/features/calendar/utils/activityPlace';
import { WorkPhotoList } from '@/features/records/components/WorkPhotoList';
import { useGardenPhotos } from '@/features/records/hooks/useWorkPhotos';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatDay } from '@/shared/units/days';

type Props = {
  gardenId: string;
  /** The garden's name, where the calendar shows several. */
  gardenName?: string;
  day: string;
  /** The bed looked at; without one, the whole garden. */
  bedId?: string;
  /** Shows with the garden every bed worked that day, also before it has photos. */
  everyBed?: boolean;
  /** The garden's work. */
  entries: readonly CalendarEntry[];
  disabled: boolean;
};

/** The final photos of a day with several activities completed: of the whole garden, and of its beds. */
export function DayPhotos({ gardenId, gardenName, day, bedId, everyBed, entries, disabled }: Props) {
  const { t, locale } = useI18n();
  const photos = useGardenPhotos(gardenId);
  const places = photos ? dayPhotoPlaces(photos, entries, { day, bedId, everyBed }) : [];
  if (!places.length) return null;
  const title = t('photo.ofDay');
  return (
    <section
      aria-label={gardenName ? `${title} · ${gardenName}` : title}
      className="space-y-3 rounded-xl border border-stone-200 bg-white p-3 text-sm dark:border-stone-700 dark:bg-stone-900"
    >
      <h3 className="font-semibold">{gardenName ? `${title} · ${gardenName}` : title}</h3>
      {places.map(({ of, bedName }) => {
        const place = activityPlaceLabel({ bedId: of.bedId, bedName }, t);
        return (
          <div key={of.id} className="space-y-2">
            <p className="text-xs font-medium">{place}</p>
            <WorkPhotoList
              gardenId={gardenId}
              work={of}
              name={`${place} · ${formatDay(day, locale)}`}
              disabled={disabled}
            />
          </div>
        );
      })}
    </section>
  );
}
