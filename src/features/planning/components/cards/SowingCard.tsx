import type { SowingCardGroup } from '@/domain/activities/planCards';
import { DraftActivityDisclosure } from '@/features/planning/components/DraftActivityDisclosure';
import { DraftRow } from '@/features/planning/components/rows/DraftRow';
import { usePlannerView } from '@/features/planning/hooks/plannerContext';
import { useSowingCard } from '@/features/planning/hooks/useSowingCard';
import { statusLabels } from '@/features/planning/utils/statusLabels';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { PlanItemCard } from './PlanItemCard';
import { SowingDateCard } from './SowingDateCard';

/** One crop's seedbed sowings as a card: a calendar of their dates and the activity of the selected one. */
export function SowingCard({ card, done }: { card: SowingCardGroup; done: boolean }) {
  const { t } = useI18n();
  const { today, disabled, timingFor } = usePlannerView();
  const { title, dates, active, item, actions } = useSowingCard(card);
  return (
    <DraftActivityDisclosure
      id={card.id}
      title={title}
      summary={[t('planning.sowingBatchCount', { count: dates.length }), done && t(statusLabels.completed)]
        .filter(Boolean)
        .join(' · ')}
      done={done}
    >
      <SowingDateCard
        dates={dates}
        today={today}
        active={active}
        disabled={disabled}
        timing={item?.kind === 'draft' ? timingFor(item.row) : undefined}
        actions={actions}
      >
        {item &&
          (item.kind === 'draft' ? <DraftRow row={item.row} sharedSowingCalendar /> : <PlanItemCard item={item} />)}
      </SowingDateCard>
    </DraftActivityDisclosure>
  );
}
