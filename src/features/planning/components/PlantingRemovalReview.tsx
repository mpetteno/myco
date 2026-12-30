import type { ActivityType } from '@/domain/activities/activities';
import type { ActivityProposal } from '@/domain/activities/activityProposals';
import { areaKey } from '@/domain/layout/areaPlan';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { SeedbedLine } from '@/domain/seedbed/recordedSeedbed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type RemovalLine = {
  id: string;
  title: string;
  activityType: ActivityType;
  seedbedLines?: readonly SeedbedLine[];
  proposal?: ActivityProposal;
};

type Props = {
  id: string;
  removals: readonly RemovalLine[];
  busy: boolean;
  onUndo: (id: string) => void;
  onSave: () => void;
};

export function PlantingRemovalReview({ id, removals, busy, onUndo, onSave }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const heading = `${id}-heading`;
  const removesTransplants = removals.some((row) => row.activityType === 'transplant' && row.seedbedLines?.length);
  const removesSowings = removals.some((row) => row.activityType === 'seedbed_sowing' && row.seedbedLines?.length);
  const editsLayout = removals.some(
    (row) => (row.activityType === 'layout' || row.activityType === 'composter') && row.proposal?.changes?.length,
  );
  const editsAreas = removals.some((row) =>
    row.proposal?.changes?.some((change) => ['crop', 'crop-sowing', 'mulch'].includes(change.facet)),
  );
  const headingKey = removalHeadingKey(removals);
  const removedCrops = new Map<
    string,
    {
      crop: SeedbedLine['crop'];
      buffer: number;
      sources: Map<string, SeedbedLine['sources'][number]>;
    }
  >();
  for (const { crop, buffer, sources } of removals.flatMap((row) => row.seedbedLines ?? [])) {
    const key = cropSelectionKey(crop);
    const removal = removedCrops.get(key) ?? { crop, buffer: 0, sources: new Map() };
    removal.buffer = Math.max(removal.buffer, buffer);
    for (const source of sources) removal.sources.set(areaKey(source), source);
    removedCrops.set(key, removal);
  }

  return (
    <section
      id={id}
      aria-labelledby={heading}
      tabIndex={-1}
      className="space-y-3 rounded-xl border border-amber-300 p-3 dark:border-amber-700"
    >
      <h2 id={heading} className="text-sm font-semibold">
        {t(headingKey)}
      </h2>
      {removesTransplants && <p className="text-sm">{t('planning.sowingRemovalHelp')}</p>}
      {removesTransplants && <p className="text-sm">{t('planning.transplantRemovalHelp')}</p>}
      {removesSowings && <p className="text-sm">{t('planning.unplanSowingHelp')}</p>}
      {editsLayout && <p className="text-sm">{t('planning.removeLayoutHelp')}</p>}
      {editsAreas && !removesTransplants && <p className="text-sm">{t('planning.removeAreaWorkHelp')}</p>}
      <ul className="space-y-2 text-sm">
        {[...removedCrops].map(([key, { crop, buffer, sources }]) => (
          <li key={key}>
            <strong>{display.crop(crop)}</strong>
            {!!sources.size && (
              <ul className="pl-3">
                {[...sources].map(([id, source]) => (
                  <li key={id}>
                    {t('seedbed.sourceArea', {
                      bed: source.bedName,
                      area: source.areaNumber,
                      count: source.count,
                    })}
                  </li>
                ))}
              </ul>
            )}
            {buffer > 0 && <p>{t('planning.sowingRemovalExtras', { count: buffer })}</p>}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2 [&>button]:w-auto">
        {removals.map((row) => (
          <Button key={row.id} type="button" variant="secondary" disabled={busy} onClick={() => onUndo(row.id)}>
            {t('planning.undoRemoval', { activity: row.title })}
          </Button>
        ))}
        <Button type="button" disabled={busy} onClick={onSave}>
          {t('planning.saveDraftChanges')}
        </Button>
      </div>
    </section>
  );
}

// Sowings only, plantings only, or a mix of activities.
function removalHeadingKey(removals: readonly RemovalLine[]): TranslationKey {
  if (removals.every((row) => row.activityType === 'seedbed_sowing')) return 'planning.sowingRemovals';
  return removals.every((row) => row.activityType === 'transplant')
    ? 'planning.plantingRemovals'
    : 'planning.activityRemovals';
}
