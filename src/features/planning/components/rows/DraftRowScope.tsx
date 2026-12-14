import { scopeAreas, scopeLabel } from '@/domain/activities/draftActivityPlan';
import type { PlannerRow } from '@/domain/activities/plannerRows';
import { rowActivity } from '@/domain/activities/plannerRows';
import type { ActivityType } from '@/domain/activities/workModel';
import { activityTypeLabels, plannedActivityTypes } from '@/domain/activities/workModel';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { isSeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import { seedbedLinkKey } from '@/domain/seedbed/seedbed';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { usePlanner } from '@/features/planning/hooks/plannerContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Select } from '@/shared/ui/SelectField';

/** What an activity added by hand is about: its type, its bed and area and, for a transplant, its crop. */
export function DraftRowScope({ row }: { row: PlannerRow }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { review, garden, transplantOptionsByLink, scopedTransplantOptions, changeScope, chooseManualTransplant } =
    usePlanner();
  const bed = garden.beds.find((bed) => bed.id === row.bedId);
  const areas = bed ? scopeAreas(bed) : [];
  const seedbed = isSeedbedPlanType(row.activityType) ? row.activityType : undefined;
  const cropOptions =
    row.activityType === 'transplant' && !row.suggestion && row.bedId ? scopedTransplantOptions(rowActivity(row)) : [];
  return (
    <>
      <label className="block text-sm">
        {t('timeline.type')}
        <Select
          className="mt-1 w-full"
          value={row.activityType}
          onChange={(event) => changeScope(row, event.target.value as ActivityType, row.bedId, row.areaId)}
        >
          {(['layout', ...plannedActivityTypes] as const).map((type) => (
            <option key={type} value={type}>
              {t(activityTypeLabels[type])}
            </option>
          ))}
        </Select>
      </label>
      {seedbed !== 'seedbed_sowing' && (
        <label className="block text-sm">
          {t('timeline.scope')}
          <Select
            className="mt-1 w-full"
            value={row.bedId}
            onChange={(event) => changeScope(row, row.activityType, event.target.value)}
          >
            <option value="">{t('timeline.whole')}</option>
            {garden.beds.map((bed) => (
              <option key={bed.id} value={bed.id}>
                {bed.name}
              </option>
            ))}
          </Select>
        </label>
      )}
      {seedbed !== 'seedbed_sowing' && areas.length > 0 && (
        <label className="block text-sm">
          {t('workspace.area')}
          <Select
            className="mt-1 w-full"
            value={row.areaId ?? ''}
            onChange={(event) => changeScope(row, row.activityType, row.bedId, event.target.value || undefined)}
          >
            <option value="">{bed?.name}</option>
            {areas.map((id, index) => (
              <option key={id} value={id}>
                {t('editor.areaNumber', { number: index + 1 })}
              </option>
            ))}
          </Select>
        </label>
      )}
      {!!cropOptions.length && (
        <label className="block text-sm">
          {t('timeline.transplantCrop')}
          <Select
            className="mt-1 w-full"
            value={
              row.transplantCropKey && row.areaId
                ? seedbedLinkKey({ bedId: row.bedId, areaId: row.areaId, cropKey: row.transplantCropKey })
                : ''
            }
            onChange={(event) => chooseManualTransplant(row, row, transplantOptionsByLink.get(event.target.value))}
          >
            <option value="">{t('timeline.chooseTransplantCrop')}</option>
            {cropOptions.map((line) => {
              const [destination] = line.sources;
              return (
                <option
                  key={seedbedLinkKey({ ...destination, cropKey: plantSelectionKey(line.plant) })}
                  value={seedbedLinkKey({ ...destination, cropKey: plantSelectionKey(line.plant) })}
                >
                  {display.plant(line.plant)}
                  {!row.areaId && ` · ${scopeLabel(garden, review.base, destination, t)}`}
                </option>
              );
            })}
          </Select>
        </label>
      )}
    </>
  );
}
