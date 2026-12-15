import type { PlantOutcomeKind } from '@/domain/records/plantOutcomes';
import type { PlantPicking } from '@/features/actual-state/hooks/usePlantPicking';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { OutcomeCropShortcuts } from './OutcomeCropShortcuts';
import { outcomeActionLabels } from './PlantOutcomeForm';

type Props = {
  id: string;
  picking: PlantPicking;
  disabled?: boolean;
  onAction: (kind: PlantOutcomeKind) => void;
  onChangeArea: () => void;
};

export function OutcomePlantTools({ id, picking, disabled, onAction, onChangeArea }: Props) {
  const { t } = useI18n();
  const { plantArea, plantLayout, positions, positionSet, selectablePositions, setPositions } = picking;
  return (
    <aside
      id={id}
      aria-label={t('plants.selectPlants')}
      data-canvas-side="right"
      className="min-h-0 w-28 shrink-0 space-y-2 overflow-y-auto overscroll-contain border-l border-stone-200 bg-white p-1 sm:w-64 dark:border-stone-800 dark:bg-stone-900"
    >
      <p role="status" className="px-1 text-sm">
        {selectionStatus(t, picking)}
      </p>
      {plantLayout && (
        <div className="grid gap-1">
          <Button
            type="button"
            variant="secondary"
            className="px-2!"
            disabled={disabled || selectablePositions.every((position) => positionSet.has(position))}
            onClick={() => setPositions(selectablePositions)}
          >
            {t('plants.selectAll')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="px-2!"
            disabled={disabled || !positions.length}
            onClick={() => setPositions([])}
          >
            {t('timeline.clearPositions')}
          </Button>
          {picking.crops.size > 1 && <OutcomeCropShortcuts picking={picking} disabled={disabled} />}
          <Button
            type="button"
            variant="secondary"
            className="px-2!"
            disabled={disabled}
            onClick={() => picking.setPositionList(true)}
          >
            {t('plants.selectByRow')}
          </Button>
          <Button type="button" variant="secondary" className="px-2!" disabled={disabled} onClick={onChangeArea}>
            {t('plants.changeArea')}
          </Button>
        </div>
      )}
      {!!plantArea && (
        <div className="grid gap-1 border-t border-stone-200 pt-2 dark:border-stone-800">
          {(Object.keys(outcomeActionLabels) as readonly PlantOutcomeKind[]).map((action) => (
            <Button
              key={action}
              type="button"
              variant="secondary"
              className="px-2!"
              disabled={disabled || !positions.length}
              onClick={() => onAction(action)}
            >
              {t(outcomeActionLabels[action])}
            </Button>
          ))}
        </div>
      )}
    </aside>
  );
}

function selectionStatus(t: Translator, { plantArea, positions }: PlantPicking): string {
  if (!plantArea) return t('plants.chooseArea');
  if (positions.length) return t('timeline.selectedPositionCount', { count: positions.length });
  return t('plants.selectOnMap');
}
