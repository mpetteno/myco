import { withAreaNumbers } from '@/domain/activities/areaMark';
import type { TransplantCardGroup } from '@/domain/activities/planCards';
import { DraftActivityDisclosure } from '@/features/planning/components/DraftActivityDisclosure';
import { PlantingMethodButtons } from '@/features/planning/components/rows/PlantingMethodButtons';
import { ActivityReadiness } from '@/features/planning/components/timing/ActivityReadiness';
import { usePlannerView } from '@/features/planning/hooks/plannerContext';
import { useTransplantCard } from '@/features/planning/hooks/useTransplantCard';
import type { TransplantDay } from '@/features/planning/types/transplantDays';
import { statusLabels } from '@/features/planning/utils/statusLabels';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { warningText } from '@/shared/ui/classNames';

import { PlanItemCard } from './PlanItemCard';
import { PlantingCare } from './PlantingCare';
import { TransplantDateCard } from './TransplantDateCard';
import { TransplantDaySowing } from './TransplantDaySowing';
import { TurnList } from './TurnList';

/** An area's transplants of one crop as a card: its days, the positions each one takes and the sowing behind them. */
export function TransplantCard({ card, done, care }: { card: TransplantCardGroup; done: boolean; care: number }) {
  const { t } = useI18n();
  const { review, today, seedbedEvents, disabled, hasRemovals, needsDraftSave, transplantTimingActivity } =
    usePlannerView();
  const { cropKey, days } = useTransplantCard(card);
  if (!days)
    return card.items
      .filter((item) => item.kind !== 'draft')
      .map((item) => (
        <DraftActivityDisclosure
          key={item.id}
          title={withAreaNumbers(item.activity.title, item.activity.areaNumbers)}
          summary={t(statusLabels[item.kind])}
          done={item.kind === 'completed'}
        >
          {cropKey && <p className={warningText}>{t('planning.fixTransplantArea')}</p>}
          <PlanItemCard item={item} />
        </DraftActivityDisclosure>
      ));
  const { line, currentDraft } = days;
  return (
    <DraftActivityDisclosure id={card.id} title={days.title} summary={days.summary} care={care} done={done}>
      {!days.hasWork && (
        <PlantingMethodButtons scope={card.proposal} method="transplant" disabled={disabled || hasRemovals} />
      )}
      {days.turns && <TurnList turns={days.turns} disabled={disabled} commitDisabled={disabled || needsDraftSave} />}
      <TransplantDateCard
        calendar={days.calendar}
        positions={days.positions}
        selection={days.selection}
        disabled={disabled}
        commitDisabled={disabled || needsDraftSave}
        actions={days.actions}
        renderSowing={
          line ? (entry, count) => <TransplantDaySowing entry={entry} line={line} count={count} /> : undefined
        }
      />
      {currentDraft && (
        <ActivityReadiness
          review={review}
          proposal={transplantTimingActivity(currentDraft)}
          events={seedbedEvents}
          today={today}
          outdoor
        />
      )}
      <PlantingCare
        activity={card.proposal}
        cropKey={cropKey}
        day={plannedDay(days.calendar.dates)}
        planted={days.calendar.dates.some(({ status }) => status === 'completed')}
      />
    </DraftActivityDisclosure>
  );
}

// The first day the card's transplants still to do are planned for.
function plannedDay(dates: readonly TransplantDay[]): string | undefined {
  return dates
    .filter(({ status, date }) => date && (status === 'draft' || status === 'planned'))
    .map(({ date }) => date)
    .sort()[0];
}
