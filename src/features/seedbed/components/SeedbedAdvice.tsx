import { useEffect, useState } from 'react';

import { monthNumberOf } from '@/domain/calendar/days';
import type { PlantingSeason } from '@/domain/catalogue/plantingCalendar';
import { regionalCalendar, seedbedWindow } from '@/domain/catalogue/plantingCalendar';
import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { dayKey, parseDay } from '@/domain/records/gardenHistory';
import type { SeedbedPlant } from '@/domain/seedbed/seedbed';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { loadReferenceData } from '@/features/catalogue/reference/api/referenceRepository';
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

export function SeedbedAdvice({
  userId,
  location,
  plant,
}: {
  userId: string;
  location?: GardenLocation;
  plant: SeedbedPlant;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const [date, setDate] = useState(dayKey);
  const [attempt, setAttempt] = useState(0);
  const [references, setReferences] = useState<ReferenceData | null>();
  const region = location?.regionCode;
  useEffect(() => {
    if (!region) return;
    let active = true;
    setReferences(undefined);
    void loadReferenceData(userId).then(
      (value) => {
        if (active) setReferences(value);
      },
      () => {
        if (active) setReferences(null);
      },
    );
    return () => {
      active = false;
    };
  }, [userId, region, attempt]);

  const profile = regionalCalendar(references ?? null, location);
  const { season, active } = seedbedWindow(references ?? null, location, plant, monthNumberOf(date));
  return (
    <section
      aria-label={t('seedbed.sowingAdvice')}
      className="space-y-2 border-t border-stone-200 pt-3 text-sm dark:border-stone-800"
    >
      <h3 className="font-semibold">{t('seedbed.sowingAdvice')}</h3>
      {!region ? (
        <p>{t('suggestions.regionMissing')}</p>
      ) : references === undefined ? (
        <p role="status">{t('suggestions.loading')}</p>
      ) : references === null ? (
        <>
          <p role="alert">{t('seedbed.adviceFailed')}</p>
          <Button variant="secondary" onClick={() => setAttempt((value) => value + 1)}>
            {t('suggestions.retry')}
          </Button>
        </>
      ) : !profile ? (
        <p>{t('suggestions.calendarMissing')}</p>
      ) : (
        <>
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <TextField
                id="seedbed-advice-date"
                label={t('suggestions.date')}
                type="date"
                value={date}
                onChange={(event) => {
                  if (parseDay(event.target.value)) setDate(event.target.value);
                }}
              />
            </div>
            <Button variant="secondary" onClick={() => setDate(dayKey())}>
              {t('suggestions.today')}
            </Button>
          </div>
          <p>{t(seasonMessages[season])}</p>
          {active.map((entry) => {
            const notes = display.field('plant_calendar_entries', { id: entry.id }, 'notes', entry.notes);
            return notes ? <p key={entry.id}>{notes}</p> : null;
          })}
        </>
      )}
    </section>
  );
}
