import { useEffect, useState } from 'react';

import { useCatalogueText } from '@/features/catalogue-localization/CatalogueTranslationsProvider';
import { regionalCalendar, seedbedWindow } from '@/features/catalogue-reference/plantingCalendar';
import type { ReferenceData } from '@/features/catalogue-reference/referenceModel';
import { loadReferenceData } from '@/features/catalogue-reference/referenceRepository';
import type { GardenLocation } from '@/features/gardens/gardenLocation';
import { dayKey, parseDay } from '@/features/history/gardenHistory';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { TextField } from '@/shared/ui/TextField';

import type { SeedbedPlant } from './seedbed';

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
  const { season, active } = seedbedWindow(references ?? null, location, plant, Number(date.slice(5, 7)));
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
          <p>{t(season === 'now' ? 'seedbed.inSeason' : `seedbed.${season}`)}</p>
          {active.map((entry) => {
            const notes = display.field('plant_calendar_entries', entry.id, 'notes', entry.notes);
            return notes ? <p key={entry.id}>{notes}</p> : null;
          })}
        </>
      )}
    </section>
  );
}
