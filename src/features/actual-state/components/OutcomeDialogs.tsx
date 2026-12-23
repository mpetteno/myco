import type { PlantOutcomeRecording } from '@/features/actual-state/hooks/usePlantOutcome';
import type { SavePlantOutcome } from '@/features/actual-state/types/actualStatePage';
import { pickedCrops } from '@/features/actual-state/utils/plantOutcome';
import { TransplantPositionPicker } from '@/features/planning/components/work/TransplantPositionPicker';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Sheet } from '@/shared/ui/Sheet';

import { PlantOutcomeForm } from './PlantOutcomeForm';

type Props = {
  bedId: string;
  outcome: PlantOutcomeRecording;
  onPlantOutcome?: SavePlantOutcome;
  onReloadPlants?: () => void;
};

export function OutcomeDialogs({ bedId, outcome, onPlantOutcome, onReloadPlants }: Props) {
  const { t } = useI18n();
  const { outcomeModeOn: mode, kind, layout } = outcome;
  return (
    <>
      {mode && outcome.positionListOpen && layout && (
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
          crops={pickedCrops(layout.points, outcome.positionSet)}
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
