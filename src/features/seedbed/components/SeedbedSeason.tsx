import type { PlantingSeason } from '@/domain/catalogue/plantingCalendar';
import { regionalCalendar, seedbedWindow } from '@/domain/catalogue/plantingCalendar';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import type { SeedbedCrop } from '@/domain/seedbed/seedbed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { DateField } from '@/shared/ui/DateField';
import { localDay, monthNumberOf } from '@/shared/units/days';

const seasonMessages = {
  now: 'seedbed.inSeason',
  unknown: 'seedbed.unknown',
  outside: 'seedbed.outside',
  unavailable: 'seedbed.unavailable',
} as const satisfies Record<PlantingSeason, TranslationKey>;

type Props = {
  references: ReferenceTablesWithCrops;
  location?: GardenLocation;
  crop: SeedbedCrop;
  date: string;
  onDate: (date: string) => void;
};

/** Whether a crop is in its seedbed sowing window on a chosen day, with the calendar's notes. */
export function SeedbedSeason({ references, location, crop, date, onDate }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const profile = regionalCalendar(references, location);
  const { season, active } = seedbedWindow(references, location, crop, monthNumberOf(date));
  if (!profile) return <p>{t('suggestions.calendarMissing')}</p>;
  return (
    <>
      <DateField
        id="seedbed-advice-date"
        label={t('suggestions.date')}
        value={date}
        onDay={onDate}
        onToday={() => onDate(localDay())}
      />
      <p>{t(seasonMessages[season])}</p>
      {active.map((entry) => {
        const notes = display.field('plant_calendar_entries', { id: entry.id }, 'notes', entry.notes);
        return notes ? <p key={entry.id}>{notes}</p> : null;
      })}
    </>
  );
}
