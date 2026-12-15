import type { SowingCardGroup } from '@/domain/activities/planCards';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { seedbedLinkKey, seedbedRecommendation } from '@/domain/seedbed/seedbed';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { DraftActivityDisclosure } from '@/features/planning/components/DraftActivityDisclosure';
import { DraftRow } from '@/features/planning/components/rows/DraftRow';
import { usePlanner } from '@/features/planning/hooks/plannerContext';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { PlanItemCard } from './PlanItemCard';
import type { SowingDate } from './SowingDateCard';
import { SowingDateCard } from './SowingDateCard';

/** One crop's seedbed sowings as a card: a calendar of their dates and the activity of the selected one. */
export function SowingCard({ card }: { card: SowingCardGroup }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const {
    today,
    seedbedEvents,
    reference,
    disabled,
    timingFor,
    seedbedLinks,
    transplantOptionsByLink,
    newDatedSowing,
    activeSowings,
    setActiveSowings,
    setError,
    changeRow,
    showNewSowing,
  } = usePlanner();
  const dates = card.items.map<SowingDate>((item) => {
    const event = item.kind === 'completed' ? seedbedEvents?.find((event) => event.taskId === item.id) : undefined;
    return {
      id: item.id,
      date: item.kind === 'draft' ? item.row.plannedDate : (item.row.completedDate ?? item.row.date),
      count: item.row.seedbedPlan?.[0]?.planned ?? 0,
      status: item.kind,
      actual: event?.changes.reduce((total, change) => total + change.sown, 0),
    };
  });
  const active =
    dates.find((entry) => entry.id === activeSowings[card.id]) ??
    dates.find((entry) => entry.status === 'draft') ??
    dates[0];
  const item = card.items.find((item) => item.id === active?.id);
  const line = item?.row.seedbedPlan?.[0];
  const title = line ? `${t('timeline.seedbed_sowing')} · ${display.plant(line.plant)}` : t('timeline.seedbed_sowing');
  const assignDate = (id: string, date: string) => {
    changeRow(id, { plannedDate: date });
    setActiveSowings((current) => ({ ...current, [card.id]: id }));
  };
  const addDate = (date: string) => {
    if (!line) return;
    if (!reference.loaded && line.sources.length) {
      setError(t('seedbed.loadingSurvival'));
      return;
    }
    const cropKey = plantSelectionKey(line.plant);
    const sources = line.sources.map((source) => {
      const key = seedbedLinkKey({ ...source, cropKey });
      const target =
        source.transplantTarget ??
        (!item?.row.sowingBatchId
          ? (seedbedLinks.get(key)?.sowTarget ?? transplantOptionsByLink.get(key)?.planned)
          : undefined);
      return target
        ? {
            ...source,
            transplantTarget: target,
            count: seedbedRecommendation(target, line.plant, reference.references).count,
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
      summary={t('timeline.sowingBatchCount', { count: dates.length })}
    >
      <SowingDateCard
        dates={dates}
        today={today}
        active={active}
        disabled={disabled}
        timing={item?.kind === 'draft' ? timingFor(item.row) : undefined}
        actions={{
          onSelect: (id) => setActiveSowings((current) => ({ ...current, [card.id]: id })),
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
