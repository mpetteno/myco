import { scopeLabel } from '@/domain/activities/draftActivityPlan';
import type { PlannerRow } from '@/domain/activities/plannerRows';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { isSeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import {
  MAX_DESTINATION_SEEDS,
  MAX_MANUAL_SEEDS,
  seedbedLinkKey,
  seedbedRecommendation,
} from '@/domain/seedbed/seedbed';
import { CountField } from '@/features/planning/components/CountField';
import { usePlanner } from '@/features/planning/hooks/plannerContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

/** The seeds a sowing takes: a count per destination area, or one quantity for a sowing with no destination. */
export function DraftRowSeedCounts({ row }: { row: PlannerRow }) {
  const { t } = useI18n();
  const { review, garden, reference, seedbedLinks, transplantOptionsByLink, changeRow, overrideSowingCount } =
    usePlanner();
  const seedbed = isSeedbedPlanType(row.activityType) ? row.activityType : undefined;
  return (
    <>
      {seedbed === 'seedbed_sowing' &&
        row.seedbedPlan?.flatMap((line) =>
          line.sources.map((destination) => {
            const link = {
              bedId: destination.bedId,
              areaId: destination.areaId,
              cropKey: plantSelectionKey(line.plant),
            };
            const key = seedbedLinkKey(link);
            const currentLink = seedbedLinks.get(key);
            const target =
              destination.transplantTarget ??
              (!row.sowingBatchId ? (currentLink?.sowTarget ?? transplantOptionsByLink.get(key)?.planned) : undefined);
            const recommendation = target && seedbedRecommendation(target, line.plant, reference.references);
            const editable = reference.loaded && (!!row.sowingBatchId || !!currentLink);
            return (
              <div key={key} className="space-y-1 text-sm">
                <CountField
                  label={t('timeline.seedbedSeedsFor', { area: scopeLabel(garden, review.base, destination, t) })}
                  count={destination.count}
                  minimum={1}
                  maximum={MAX_DESTINATION_SEEDS}
                  disabled={!editable}
                  onCount={(count) => {
                    if (row.sowingBatchId)
                      changeRow(row.id, {
                        seedbedPlan: row.seedbedPlan?.map((value) =>
                          value === line
                            ? {
                                ...line,
                                planned: line.planned - destination.count + count,
                                sources: line.sources.map((value) =>
                                  value === destination ? { ...value, count } : value,
                                ),
                              }
                            : value,
                        ),
                      });
                    else overrideSowingCount(link, count);
                  }}
                />
                {reference.loaded && recommendation && <p>{t('seedbed.survivalSuggestion', recommendation)}</p>}
                {editable && !row.sowingBatchId && currentLink?.sowCount !== undefined && (
                  <Button type="button" width="auto" variant="secondary" onClick={() => overrideSowingCount(link)}>
                    {t('seedbed.useSuggestedQuantity')}
                  </Button>
                )}
              </div>
            );
          }),
        )}
      {row.sowingBatchId &&
        row.seedbedPlan
          ?.filter((line) => !line.sources.length)
          .map((line) => (
            <CountField
              key={line.plant.id}
              label={t('timeline.sowingSeedQuantity')}
              count={line.buffer}
              minimum={1}
              maximum={MAX_MANUAL_SEEDS}
              onCount={(count) => changeRow(row.id, { seedbedPlan: [{ ...line, planned: count, buffer: count }] })}
            />
          ))}
    </>
  );
}
