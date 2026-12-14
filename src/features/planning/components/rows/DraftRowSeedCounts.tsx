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
import { usePlanner } from '@/features/planning/hooks/plannerContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { plainInput } from '@/shared/ui/classNames';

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
                <label className="block">
                  {t('timeline.seedbedSeedsFor', { area: scopeLabel(garden, review.base, destination, t) })}
                  <input
                    type="number"
                    min={1}
                    max={MAX_DESTINATION_SEEDS}
                    step={1}
                    inputMode="numeric"
                    className={plainInput}
                    disabled={!editable}
                    value={destination.count}
                    onChange={(event) => {
                      const count = Number(event.target.value);
                      if (!Number.isSafeInteger(count) || count < 1 || count > MAX_DESTINATION_SEEDS) return;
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
                </label>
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
            <label key={line.plant.id} className="block text-sm">
              {t('timeline.sowingSeedQuantity')}
              <input
                type="number"
                min={1}
                max={MAX_MANUAL_SEEDS}
                step={1}
                inputMode="numeric"
                className={plainInput}
                value={line.buffer}
                onChange={(event) => {
                  const count = Number(event.target.value);
                  if (Number.isSafeInteger(count) && count >= 1 && count <= MAX_MANUAL_SEEDS)
                    changeRow(row.id, { seedbedPlan: [{ ...line, planned: count, buffer: count }] });
                }}
              />
            </label>
          ))}
    </>
  );
}
