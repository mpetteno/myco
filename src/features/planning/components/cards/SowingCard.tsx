import { itemDetails } from '@/domain/activities/draftActivities';
import type { SowingCardGroup } from '@/domain/activities/planCards';
import { seedbedRecommendation } from '@/domain/seedbed/seedbed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { DraftActivityDisclosure } from '@/features/planning/components/DraftActivityDisclosure';
import { DraftRow } from '@/features/planning/components/rows/DraftRow';
import { usePlannerActions, usePlannerView } from '@/features/planning/hooks/plannerContext';
import { dataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { PlanItemCard } from './PlanItemCard';
import type { SowingDate } from './SowingDateCard';
import { SowingDateCard } from './SowingDateCard';

/** One crop's seedbed sowings as a card: a calendar of their dates and the activity of the selected one. */
export function SowingCard({ card }: { card: SowingCardGroup }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { today, seedbedEvents, reference, disabled, timingFor, newDatedSowing, shownSowingByCard } = usePlannerView();
  const { showSowing, fail, changeRow, showNewSowing } = usePlannerActions();
  const dates = card.items.map<SowingDate>((item) => {
    const event = item.kind === 'completed' ? seedbedEvents?.find((event) => event.activityId === item.id) : undefined;
    return {
      id: item.id,
      date: item.kind === 'draft' ? item.row.plannedDate : (item.activity.completedDate ?? item.activity.date),
      count: itemDetails(item).seedbedLines?.[0]?.planned ?? 0,
      status: item.kind,
      actual: event?.changes.reduce((total, change) => total + change.sown, 0),
    };
  });
  const active =
    dates.find((entry) => entry.id === shownSowingByCard[card.id]) ??
    dates.find((entry) => entry.status === 'draft') ??
    dates[0];
  const item = card.items.find((item) => item.id === active?.id);
  const line = item && itemDetails(item).seedbedLines?.[0];
  const title = line
    ? `${t('activity.type.seedbed_sowing')} · ${display.crop(line.crop)}`
    : t('activity.type.seedbed_sowing');
  const assignDate = (id: string, date: string) => {
    changeRow(id, { plannedDate: date });
    showSowing(card.id, id);
  };
  const addDate = (date: string) => {
    if (!line) return;
    if (reference.loading && line.sources.length) {
      fail(dataError('seedbed.loadingSurvival'));
      return;
    }
    const sources = line.sources.map((source) => {
      const target = source.transplantTarget;
      return target
        ? {
            ...source,
            transplantTarget: target,
            count: seedbedRecommendation(target, line.crop, reference.references).count,
          }
        : source;
    });
    showNewSowing(
      newDatedSowing(
        { ...line, sources, planned: line.buffer + sources.reduce((total, source) => total + source.count, 0) },
        date,
      ),
    );
  };
  return (
    <DraftActivityDisclosure
      id={card.id}
      title={title}
      summary={t('planning.sowingBatchCount', { count: dates.length })}
    >
      <SowingDateCard
        dates={dates}
        today={today}
        active={active}
        disabled={disabled}
        timing={item?.kind === 'draft' ? timingFor(item.row) : undefined}
        actions={{
          onSelect: (id) => showSowing(card.id, id),
          onDate: assignDate,
          onAdd: addDate,
        }}
      >
        {item &&
          (item.kind === 'draft' ? <DraftRow row={item.row} sharedSowingCalendar /> : <PlanItemCard item={item} />)}
      </SowingDateCard>
    </DraftActivityDisclosure>
  );
}
