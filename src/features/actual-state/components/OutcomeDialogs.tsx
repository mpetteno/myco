import type { PickedCrop, PlantOutcome } from '@/features/actual-state/hooks/usePlantOutcome';
import type { SavePlantOutcome } from '@/features/actual-state/types/inspectionPage';
import { TransplantPositionPicker } from '@/features/planning/components/work/TransplantPositionPicker';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Sheet } from '@/shared/ui/Sheet';

import { PlantOutcomeForm } from './PlantOutcomeForm';

type Props = {
  bedId: string;
  outcome: PlantOutcome;
  onPlantOutcome?: SavePlantOutcome;
  onReloadPlants?: () => void;
};

export function OutcomeDialogs({ bedId, outcome, onPlantOutcome, onReloadPlants }: Props) {
  const { t } = useI18n();
  const { mode, kind, layout } = outcome;
  return (
    <>
      {mode && outcome.positionList && layout && (
        <Sheet title={t('plants.selectByRow')} onClose={() => outcome.showPositionList(false)} full>
          <TransplantPositionPicker
            layout={layout}
            selected={outcome.positions}
            selectable={outcome.selectable}
            onChange={outcome.choosePositions}
            heading={t('plants.selectPositions')}
          />
        </Sheet>
      )}
      {mode && kind && layout && onPlantOutcome && (
        <PlantOutcomeForm
          kind={kind}
          layout={layout}
          crops={pickedCrops(outcome.crops, outcome.positionSet)}
          fields={outcome.fields}
          onFields={outcome.changeFields}
          onClose={() => outcome.chooseKind(undefined)}
          onReload={() => {
            outcome.reload();
            onReloadPlants?.();
          }}
          onSave={async (saved) => {
            await onPlantOutcome(bedId, saved);
            outcome.finish();
          }}
        />
      )}
    </>
  );
}

// Each crop with only the positions picked, in the order of the area's crops; a crop with none is
// left out. Worked out here: handing the hook's map to a function would stop the compiler keeping
// the area's plants in the hook.
function pickedCrops(crops: ReadonlyMap<string, PickedCrop>, picked: ReadonlySet<string>): Map<string, PickedCrop> {
  const groups = new Map<string, PickedCrop>();
  for (const [key, group] of crops) {
    const positions = group.positions.filter((id) => picked.has(id));
    if (positions.length) groups.set(key, { crop: group.crop, positions });
  }
  return groups;
}
