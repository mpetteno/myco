import type { CardTurns } from '@/features/planning/types/transplantDays';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { detailCard, doneCard, warningText } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';

import { TurnEntry } from './TurnEntry';

type Props = {
  turns: CardTurns;
  /** Turns off what changes a date: a request is running, or the plan has to be saved or refreshed first. */
  disabled: boolean;
  /** Turns off what changes the calendar. */
  commitDisabled: boolean;
};

/** The turns of an area planted a part at a time, each with its plants, its date and the one advised. */
export function TurnList({ turns, disabled, commitDisabled }: Props) {
  const { t } = useI18n();
  const { list } = turns;
  const issue = list.map(({ timing }) => timing?.issue).find((value) => value !== undefined);
  const dated = list.filter(({ day, timing }) => day || timing?.suggestedDay).length;
  return (
    <section aria-label={t('planning.turns')} className="space-y-2">
      <h3 className="font-semibold">{t('planning.turns')}</h3>
      <ol className="space-y-2">
        {list.map((turn) => (
          <li key={turn.id} className={turn.status === 'completed' ? doneCard : detailCard}>
            <TurnEntry turn={turn} turns={turns} disabled={disabled} commitDisabled={commitDisabled} />
          </li>
        ))}
      </ol>
      {issue === 'noTurnInterval' && <p className={`text-sm ${warningText}`}>{t('planning.turnDaysMissing')}</p>}
      {issue === 'seasonOver' && (
        <p className={`text-sm ${warningText}`}>{t('planning.turnsInSeason', { count: dated })}</p>
      )}
      <Hint>{t('planning.turnsHelp')}</Hint>
    </section>
  );
}
