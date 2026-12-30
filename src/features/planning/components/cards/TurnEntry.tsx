import type { PlannedTurn } from '@/domain/activities/planTurns';
import { isRecommendedDay } from '@/domain/advice/activityTiming';
import { DateChoice } from '@/features/planning/components/timing/DateChoice';
import type { CardTurns } from '@/features/planning/types/transplantDays';
import { statusLabels } from '@/features/planning/utils/statusLabels';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { warningText } from '@/shared/ui/classNames';
import { DateField } from '@/shared/ui/DateField';
import { formatDay } from '@/shared/units/days';

type Props = { turn: PlannedTurn; turns: CardTurns; disabled: boolean; commitDisabled: boolean };

/** One turn of an area planted a part at a time: its plants, its date to choose or to follow, and the button that records it. */
export function TurnEntry({ turn, turns, disabled, commitDisabled }: Props) {
  const { t, locale } = useI18n();
  const { onDate, onShow, onRecord } = turns;
  const { id, number, of, status, day, plants, timing } = turn;
  // Moving or recording a turn would leave behind a change of its plants that is not saved yet.
  const changing = turns.changing.has(id);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p className="font-medium">
          {t('planning.turnPlants', { number, of, count: plants })}
          {status !== 'draft' && ` · ${t(statusLabels[status])} · ${formatDay(day, locale)}`}
        </p>
        {day && (
          <Button type="button" variant="link" className="-ml-2" onClick={() => onShow(day)}>
            {t('planning.showTurnPlants')}
          </Button>
        )}
      </div>
      {status === 'draft' && (
        <>
          <DateField
            id={`turn-date-${id}`}
            label={t('planning.turnDate', { number })}
            value={day}
            disabled={disabled}
            onDay={(next) => onDate(id, next)}
          />
          <DateChoice
            date={day}
            suggestedDay={timing?.suggestedDay}
            onSuggested={(next) => onDate(id, next)}
            onClear={() => onDate(id, '')}
          />
        </>
      )}
      <MovedAdvice turn={turn} disabled={commitDisabled} onMove={changing ? undefined : turns.onMove} />
      {status !== 'completed' && !changing && (
        <Button type="button" width="auto" variant="secondary" disabled={commitDisabled} onClick={() => onRecord(id)}>
          {t('planning.recordTurn', { number })}
        </Button>
      )}
    </div>
  );
}

// A scheduled turn that no longer follows the one before it as advised: the day it would have now,
// and the button that moves it there unless `onMove` is absent.
function MovedAdvice({
  turn: { id, number, status, day, timing },
  disabled,
  onMove,
}: { turn: PlannedTurn; disabled: boolean } & Partial<Pick<CardTurns, 'onMove'>>) {
  const { t, locale } = useI18n();
  const advised = timing?.suggestedDay;
  if (status !== 'planned' || number === 1 || !timing || !advised || isRecommendedDay(timing, day)) return null;
  const date = formatDay(advised, locale);
  return (
    <div className="space-y-2">
      <p className={warningText}>{t('planning.turnMoved', { date })}</p>
      {onMove && (
        <Button type="button" width="auto" variant="secondary" disabled={disabled} onClick={() => onMove(id, advised)}>
          {t('planning.moveTurn', { date })}
        </Button>
      )}
    </div>
  );
}
