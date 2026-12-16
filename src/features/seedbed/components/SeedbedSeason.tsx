import { monthNumberOf } from '@/domain/calendar/days';
import type { PlantingSeason } from '@/domain/catalogue/plantingCalendar';
import { regionalCalendar, seedbedWindow } from '@/domain/catalogue/plantingCalendar';
import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { dayKey, parseDay } from '@/domain/records/gardenHistory';
import type { SeedbedPlant } from '@/domain/seedbed/seedbed';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { TextField } from '@/shared/ui/TextField';

const seasonMessages = {
  now: 'seedbed.inSeason',
  unknown: 'seedbed.unknown',
  outside: 'seedbed.outside',
  unavailable: 'seedbed.unavailable',
} as const satisfies Record<PlantingSeason, TranslationKey>;

type Props = {
  references: ReferenceData;
  location?: GardenLocation;
  crop: SeedbedPlant;
  date: string;
  onDate: (date: string) => void;
};

/** Whether a crop is in its seedbed sowing window on a chosen day, with the calendar's notes. */
export function SeedbedSeason({ references, location, crop: plant, date, onDate }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const profile = regionalCalendar(references, location);
  const { season, active } = seedbedWindow(references, location, plant, monthNumberOf(date));
  if (!profile) return <p>{t('suggestions.calendarMissing')}</p>;
  return (
    <>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <TextField
            id="seedbed-advice-date"
            label={t('suggestions.date')}
            type="date"
            value={date}
            onChange={(event) => {
              if (parseDay(event.target.value)) onDate(event.target.value);
            }}
          />
        </div>
        <Button variant="secondary" onClick={() => onDate(dayKey())}>
          {t('suggestions.today')}
        </Button>
      </div>
      <p>{t(seasonMessages[season])}</p>
      {active.map((entry) => {
        const notes = display.field('plant_calendar_entries', { id: entry.id }, 'notes', entry.notes);
        return notes ? <p key={entry.id}>{notes}</p> : null;
      })}
    </>
  );
}
