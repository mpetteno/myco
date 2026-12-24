import type { TransplantCardGroup } from '@/domain/activities/planCards';
import { DraftActivityDisclosure } from '@/features/planning/components/DraftActivityDisclosure';
import { PlantingMethodButtons } from '@/features/planning/components/rows/PlantingMethodButtons';
import { ActivityReadiness } from '@/features/planning/components/timing/ActivityReadiness';
import { usePlannerView } from '@/features/planning/hooks/plannerContext';
import { useTransplantCard } from '@/features/planning/hooks/useTransplantCard';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { warningText } from '@/shared/ui/classNames';

import { PlanItemCard } from './PlanItemCard';
import { TransplantDateCard } from './TransplantDateCard';
import { TransplantDaySowing } from './TransplantDaySowing';

/** An area's transplants of one crop as a card: its days, the positions each one takes and the sowing behind them. */
export function TransplantCard({ card }: { card: TransplantCardGroup }) {
  const { t } = useI18n();
  const { review, today, seedbedEvents, disabled, hasRemovals, needsDraftSave, transplantTimingActivity } =
    usePlannerView();
  const { cropKey, days } = useTransplantCard(card);
  if (!days)
    return card.items
      .filter((item) => item.kind !== 'draft')
      .map((item) => (
        <DraftActivityDisclosure key={item.id} title={item.activity.title}>
          {cropKey && <p className={warningText}>{t('planning.fixTransplantArea')}</p>}
          <PlanItemCard item={item} />
        </DraftActivityDisclosure>
      ));
  const { line, currentDraft } = days;
  return (
    <DraftActivityDisclosure id={card.id} title={days.title} summary={days.summary}>
      {!days.areaHasWork && (
        <PlantingMethodButtons scope={card.proposal} method="transplant" disabled={disabled || hasRemovals} />
      )}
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
    </DraftActivityDisclosure>
  );
}
