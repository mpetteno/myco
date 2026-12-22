import { scopeLabel } from '@/domain/activities/activityProposals';
import type { DraftActivity } from '@/domain/activities/draftActivities';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import {
  MAX_DESTINATION_SEEDS,
  MAX_MANUAL_SEEDS,
  seedbedLinkKey,
  seedbedRecommendation,
} from '@/domain/seedbed/seedbed';
import { usePlannerActions, usePlannerView } from '@/features/planning/hooks/plannerContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { CountField } from '@/shared/ui/CountField';

/** The seeds a sowing takes: a count per destination area, or one quantity for a sowing with no destination. */
export function DraftRowSeedCounts({ row }: { row: DraftActivity }) {
  const { t } = useI18n();
  const { review, garden, reference } = usePlannerView();
  const { changeRow } = usePlannerActions();
  const seedbed = isSeedbedActivityType(row.activityType) ? row.activityType : undefined;
  return (
    <>
      {seedbed === 'seedbed_sowing' &&
        row.seedbedLines?.flatMap((line) =>
          line.sources.map((destination) => {
            const link = {
              bedId: destination.bedId,
              areaId: destination.areaId,
              cropKey: cropSelectionKey(line.crop),
            };
            const key = seedbedLinkKey(link);
            const target = destination.transplantTarget;
            const recommendation = target && seedbedRecommendation(target, line.crop, reference.references);
            return (
              <div key={key} className="space-y-1 text-sm">
                <CountField
                  label={t('timeline.seedbedSeedsFor', { area: scopeLabel(garden, review.base, destination, t) })}
                  count={destination.count}
                  minimum={1}
                  maximum={MAX_DESTINATION_SEEDS}
                  disabled={reference.loading}
                  onCount={(count) =>
                    changeRow(row.id, {
                      seedbedLines: row.seedbedLines?.map((value) =>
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
                    })
                  }
                />
                {!reference.loading && recommendation && <p>{t('seedbed.survivalSuggestion', recommendation)}</p>}
              </div>
            );
          }),
        )}
      {row.sowingBatchId &&
        row.seedbedLines
          ?.filter((line) => !line.sources.length)
          .map((line) => (
            <CountField
              key={cropSelectionKey(line.crop)}
              label={t('timeline.sowingSeedQuantity')}
              count={line.buffer}
              minimum={1}
              maximum={MAX_MANUAL_SEEDS}
              onCount={(count) => changeRow(row.id, { seedbedLines: [{ ...line, planned: count, buffer: count }] })}
            />
          ))}
    </>
  );
}
