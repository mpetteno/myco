import type { OutcomeMode } from '@/features/actual-state/hooks/useOutcomeMode';
import type { SavePlantOutcome } from '@/features/actual-state/types/inspectionPage';
import { TransplantPositionPicker } from '@/features/planning/components/work/TransplantPositionPicker';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Sheet } from '@/shared/ui/Sheet';

import { PlantOutcomeForm } from './PlantOutcomeForm';

type Props = {
  bedId: string;
  outcome: OutcomeMode;
  onPlantOutcome?: SavePlantOutcome;
  onReloadPlants?: () => void;
};

export function OutcomeDialogs({ bedId, outcome, onPlantOutcome, onReloadPlants }: Props) {
  const { t } = useI18n();
  const { mode, picking, kind } = outcome;
  const { plantLayout } = picking;
  return (
    <>
      {mode && picking.positionList && plantLayout && (
        <Sheet title={t('plants.selectByRow')} onClose={() => picking.setPositionList(false)} full>
          <TransplantPositionPicker
            layout={plantLayout}
            selected={picking.positions}
            selectable={picking.selectablePositions}
            onChange={picking.setPositions}
            heading={t('plants.selectPositions')}
          />
        </Sheet>
      )}
      {mode && kind && plantLayout && onPlantOutcome && (
        <PlantOutcomeForm
          kind={kind}
          layout={plantLayout}
          positions={picking.positionSet}
          fields={outcome.fields}
          onFields={outcome.setFields}
          onClose={() => outcome.setKind(undefined)}
          onReload={() => {
            outcome.setKind(undefined);
            picking.setPositions([]);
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
