import { useEffect, useState } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { plantSelectionKey } from '../planting/plantingPlan';
import type { SeedbedEvent, SeedbedPlanType } from '../seedbed/recordedSeedbed';
import { formatPlanningDay, formatPlanningRange, isRecommendedDay, isRegionalDay } from '../suggestions/activityTiming';
import type { ActivityTiming } from '../suggestions/activityTiming';
import { moonPhaseForDay, moonPhaseOn } from '../suggestions/moonCalendar';
import type { PrimaryMoonPhase } from '../suggestions/moonCalendar';
import { WorkMonthGrid } from '../work-calendar/WorkMonthGrid';
import type { ActivityReview, Suggestion } from './draftActivityPlan';
import { needsGroundPreparation, plantingActivity, seedbedShortages } from './draftActivityTiming';

export function ActivityWindow({ timing, details = false }: { timing: ActivityTiming; details?: boolean }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  if (timing.regional) return <p className="text-sm">{t('planning.window', { range: formatPlanningRange(locale, timing.regional) })}</p>;
  if (!details) return <p className="text-sm">{t(timing.issue === 'noSharedWindow' ? 'planning.noSharedWindow'
    : timing.crops.length > 1 ? 'planning.incompleteWindow' : timing.crops[0]?.status === 'unavailable'
      ? 'planning.calendarUnavailable' : 'planning.calendarUnknown')}</p>;
  return <div className="space-y-2 text-sm">
    <ActivityWindow timing={timing} />
    {timing.crops.length > 1 && <ul className="space-y-1">
      {timing.crops.map(({ plant, status, windows }) => <li key={plantSelectionKey(plant)}>
        {display.plant(plant)} · {windows.length ? windows.map(range => formatPlanningRange(locale, range)).join(' · ')
          : t(status === 'unavailable' ? 'planning.calendarUnavailable' : status === 'unknown' ? 'planning.calendarUnknown' : 'planning.nextYearEmpty')}
      </li>)}
    </ul>}
  </div>;
}

export function ActivityReadiness({ review, row, events, today, outdoor = false }: {
  review: ActivityReview; row: Suggestion; events?: SeedbedEvent[]; today: string; outdoor?: boolean;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const shortages = seedbedShortages(row, events, today);
  const prepare = needsGroundPreparation(review, row);
  const activity = plantingActivity(row);
  const outdoorCheck = outdoor && (activity === 'direct_sowing' || activity === 'transplant');
  if (!shortages.length && !prepare && !outdoorCheck) return null;
  return <ul className="space-y-1 text-xs">
    {prepare && <li className="text-amber-800 dark:text-amber-300">{t('planning.prepareGround')}</li>}
    {shortages.map(({ plant, available, needed }) => <li key={plantSelectionKey(plant)} className="text-amber-800 dark:text-amber-300">
      {t('planning.seedbedShortage', { plant: display.plant(plant), available: available.toLocaleString(locale), needed: needed.toLocaleString(locale) })}
    </li>)}
    {outdoorCheck && <li className="text-stone-600 dark:text-stone-400">{t(activity === 'transplant' ? 'planning.transplantCheck' : 'planning.outdoorCheck')}</li>}
  </ul>;
}

const phaseSymbols: Record<PrimaryMoonPhase, string> = { new: '○', firstQuarter: '◑', full: '●', lastQuarter: '◐' };

export function ActivityTimingNotes({ timing, activity, showMoonNote = true }: {
  timing: ActivityTiming; activity?: SeedbedPlanType; showMoonNote?: boolean;
}) {
  const { t } = useI18n();
  const lunarMessage = timing.lunar === 'preferred' && timing.preference ? t('planning.moonPreferred', { phase: t(`planning.${timing.preference}`) })
    : timing.lunar === 'conflict' ? t('planning.moonConflict') : timing.lunar === 'noMatch' ? t('planning.moonNoMatch')
      : timing.lunar === 'unavailable' ? t('planning.moonUnavailable') : '';
  return <>
    {timing.issue === 'noReadinessOverlap' && <p className="text-sm text-amber-800 dark:text-amber-300">
      {t(activity === 'seedbed_sowing' ? 'planning.sowingNoOverlap' : 'planning.transplantNoOverlap')}
    </p>}
    {showMoonNote && lunarMessage && <p className="text-xs text-stone-600 dark:text-stone-400">{lunarMessage}</p>}
  </>;
}

export function ActivityDateAdvice({ timing, date, today, onDate, missingDate = false, constraint }: {
  timing?: ActivityTiming; date: string; today: string; onDate: (day: string) => void; missingDate?: boolean; constraint?: SeedbedPlanType;
}) {
  const { t, locale } = useI18n();
  const [month, setMonth] = useState<string>();
  const [open, setOpen] = useState(true);
  useEffect(() => { if (date) setMonth(date.slice(0, 7)); }, [date]);
  const suggestedDay = timing?.suggestedDay;
  const shown = month ?? (date || suggestedDay || timing?.regional?.start || today).slice(0, 7);
  const selectedPhase = moonPhaseForDay(date);
  return <div className="space-y-2">
    {timing && <ActivityWindow timing={timing} details />}
    {timing && <ActivityTimingNotes timing={timing} activity={constraint} />}
    {suggestedDay && <div className="inline-block">
      <Button type="button" variant="secondary" onClick={() => {
        onDate(suggestedDay);
        setMonth(suggestedDay.slice(0, 7));
      }}>{t('planning.useSuggestedDate', { date: formatPlanningDay(locale, suggestedDay) })}</Button>
    </div>}
    {date && <p className="text-sm font-medium">{t('planning.selectedDate', { date: formatPlanningDay(locale, date) })}</p>}
    {constraint && date && timing?.recommended.length && !isRecommendedDay(timing, date)
      ? <p role="status" className="text-sm text-amber-800 dark:text-amber-300">{t('planning.transplantDateOutside')}</p> : null}
    {missingDate && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{t('planning.calendarDateRequired')}</p>}
    <p aria-live="polite" aria-atomic="true" className="text-sm empty:sr-only">
      {date && (selectedPhase ? t('planning.selectedMoonPhase', { phase: t(`planning.${selectedPhase}`) })
        : t('planning.selectedMoonUnavailable'))}
    </p>
    <details className="space-y-2" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">{t('timeline.calendar')}</summary>
      {open && <WorkMonthGrid month={shown} day={date} entries={[]} onMonth={setMonth} onToday={() => setMonth(today.slice(0, 7))}
        onDay={day => { setMonth(day.slice(0, 7)); onDate(day); }} decorateDay={(day) => {
          const phase = moonPhaseOn(day);
          const recommended = timing && isRecommendedDay(timing, day);
          const regional = timing && isRegionalDay(timing, day);
          return {
            label: [formatPlanningDay(locale, day), recommended ? t('planning.recommended') : regional ? t('planning.regionalDays') : '',
              phase ? t(`planning.${phase}`) : ''].filter(Boolean).join(' · '),
            tone: recommended ? 'recommended' : regional ? 'regional' : undefined,
            badge: phase ? phaseSymbols[phase] : undefined,
          };
        }} legend={<ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-600 dark:text-stone-400">
          {!!timing?.recommended.length && <li><span aria-hidden="true" className="mr-1 inline-block size-2.5 rounded-xs bg-green-300 dark:bg-green-700" />{t('planning.recommended')}</li>}
          {timing?.regional && <li><span aria-hidden="true" className="mr-1 inline-block size-2.5 rounded-xs border border-stone-400" />{t('planning.regionalDays')}</li>}
          {Object.entries(phaseSymbols).map(([phase, symbol]) => <li key={phase}>
            <span aria-hidden="true">{symbol} </span>{t(`planning.${phase as PrimaryMoonPhase}`)}
          </li>)}
        </ul>} />}
    </details>
  </div>;
}
