import { activityTypeLabels, plannedActivityTypes } from '@/domain/activities/activities';
import { scopeAreas, scopeLabel } from '@/domain/activities/activityProposals';
import type { DraftActivity } from '@/domain/activities/draftActivities';
import { rowProposal } from '@/domain/activities/draftActivities';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import { seedbedLinkKey } from '@/domain/seedbed/seedbed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { usePlannerActions, usePlannerView } from '@/features/planning/hooks/plannerContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Select } from '@/shared/ui/Select';

// The types a planned row can have: the seedbed's loss and discard are recorded, not planned.
const scopeTypes = ['layout', ...plannedActivityTypes] as const;

/** What an activity added by hand is about: its type, its bed and area and, for a transplant, its crop. */
export function DraftRowScope({ row }: { row: DraftActivity }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { review, garden, transplantOptionsByLink, scopedTransplantOptions } = usePlannerView();
  const { changeScope, chooseManualTransplant } = usePlannerActions();
  const bed = garden.beds.find((bed) => bed.id === row.bedId);
  const areas = bed ? scopeAreas(bed) : [];
  const seedbed = isSeedbedActivityType(row.activityType) ? row.activityType : undefined;
  const cropOptions =
    row.activityType === 'transplant' && !row.proposal && row.bedId ? scopedTransplantOptions(rowProposal(row)) : [];
  return (
    <>
      <label className="block text-sm">
        {t('activity.typeLabel')}
        <Select
          className="mt-1 w-full"
          value={row.activityType}
          values={scopeTypes}
          onChoose={(type) => changeScope(row, type, row.bedId, row.areaId)}
        >
          {scopeTypes.map((type) => (
            <option key={type} value={type}>
              {t(activityTypeLabels[type])}
            </option>
          ))}
        </Select>
      </label>
      {seedbed !== 'seedbed_sowing' && (
        <label className="block text-sm">
          {t('activity.scope')}
          <Select
            className="mt-1 w-full"
            value={row.bedId}
            onChange={(event) => changeScope(row, row.activityType, event.target.value)}
          >
            <option value="">{t('activity.wholeGarden')}</option>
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
          {t('planning.transplantCrop')}
          <Select
            className="mt-1 w-full"
            value={
              row.transplantCropKey && row.areaId
                ? seedbedLinkKey({ bedId: row.bedId, areaId: row.areaId, cropKey: row.transplantCropKey })
                : ''
            }
            onChange={(event) => chooseManualTransplant(row, row, transplantOptionsByLink.get(event.target.value))}
          >
            <option value="">{t('planning.chooseTransplantCrop')}</option>
            {cropOptions.map((line) => {
              const [destination] = line.sources;
              return (
                <option
                  key={seedbedLinkKey({ ...destination, cropKey: cropSelectionKey(line.crop) })}
                  value={seedbedLinkKey({ ...destination, cropKey: cropSelectionKey(line.crop) })}
                >
                  {display.crop(line.crop)}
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
