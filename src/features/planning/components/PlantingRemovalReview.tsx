import type { Suggestion } from '@/domain/activities/draftActivityPlan';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import type { SeedbedPlanLine } from '@/domain/seedbed/recordedSeedbed';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Removal = {
  id: string;
  title: string;
  activityType: string;
  seedbedPlan?: readonly SeedbedPlanLine[];
  suggestion?: Suggestion;
  removeCrops: boolean;
};

export function PlantingRemovalReview({
  id,
  removals,
  pending,
  onUndo,
  onSave,
}: {
  id: string;
  removals: readonly Removal[];
  pending: boolean;
  onUndo: (id: string) => void;
  onSave: () => void;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const heading = `${id}-heading`;
  const removesTransplants = removals.some((row) => row.activityType === 'transplant' && row.seedbedPlan?.length);
  const removesSowings = removals.some(
    (row) => row.activityType === 'seedbed_sowing' && row.seedbedPlan?.length && !row.removeCrops,
  );
  const editsLayout = removals.some((row) => row.activityType === 'layout' && row.suggestion?.changes?.length);
  const editsAreas = removals.some((row) =>
    row.suggestion?.changes?.some((change) => change.facet === 'crop' || change.facet === 'mulch'),
  );
  const headingKey = removalHeadingKey(removals);
  const crops = new Map<
    string,
    {
      plant: SeedbedPlanLine['plant'];
      buffer: number;
      sources: Map<string, SeedbedPlanLine['sources'][number] & { sowing: boolean }>;
    }
  >();
  for (const { plant, buffer, sources, sowing } of removals.flatMap((row) =>
    (row.seedbedPlan ?? []).map((line) => ({ ...line, sowing: row.activityType === 'seedbed_sowing' })),
  )) {
    const key = plantSelectionKey(plant);
    const crop = crops.get(key) ?? { plant, buffer: 0, sources: new Map() };
    crop.buffer = Math.max(crop.buffer, buffer);
    for (const source of sources)
      crop.sources.set(JSON.stringify([source.bedId, source.areaId]), { ...source, sowing });
    crops.set(key, crop);
  }

  return (
    <section
      id={id}
      aria-labelledby={heading}
      tabIndex={-1}
      className="space-y-3 rounded-xl border border-amber-300 p-3 dark:border-amber-700"
    >
      <h3 id={heading} className="text-sm font-semibold">
        {t(headingKey)}
      </h3>
      {(removesTransplants || removals.some((row) => row.removeCrops)) && (
        <p className="text-sm">{t('timeline.sowingRemovalHelp')}</p>
      )}
      {removesTransplants && <p className="text-sm">{t('timeline.transplantRemovalHelp')}</p>}
      {removesSowings && <p className="text-sm">{t('timeline.unplanSowingHelp')}</p>}
      {editsLayout && <p className="text-sm">{t('timeline.removeLayoutHelp')}</p>}
      {editsAreas && !removesTransplants && <p className="text-sm">{t('timeline.removeAreaWorkHelp')}</p>}
      <ul className="space-y-2 text-sm">
        {[...crops].map(([key, { plant, buffer, sources }]) => (
          <li key={key}>
            <strong>{display.plant(plant)}</strong>
            {!!sources.size && (
              <ul className="pl-3">
                {[...sources].map(([id, source]) => (
                  <li key={id}>
                    {t(source.sowing ? 'seedbed.sowingSourceArea' : 'seedbed.sourceArea', {
                      bed: source.bedName,
                      area: source.areaNumber,
                      count: source.count,
                    })}
                  </li>
                ))}
              </ul>
            )}
            {buffer > 0 && <p>{t('timeline.sowingRemovalExtras', { count: buffer })}</p>}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2 [&>button]:w-auto">
        {removals.map((row) => (
          <Button key={row.id} type="button" variant="secondary" disabled={pending} onClick={() => onUndo(row.id)}>
            {t('timeline.undoSowingRemoval', { activity: row.title })}
          </Button>
        ))}
        <Button type="button" disabled={pending} onClick={onSave}>
          {t('timeline.saveDraftChanges')}
        </Button>
      </div>
    </section>
  );
}

// Sowings only, plantings only, or a mix of activities.
function removalHeadingKey(removals: readonly Removal[]): TranslationKey {
  if (removals.every((row) => row.activityType === 'seedbed_sowing')) return 'timeline.sowingRemovals';
  return removals.every((row) => row.activityType === 'transplant')
    ? 'timeline.plantingRemovals'
    : 'timeline.pendingActivityRemovals';
}
