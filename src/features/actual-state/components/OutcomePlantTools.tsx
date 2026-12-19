import type { PlantOutcomeKind } from '@/domain/records/plantOutcomes';
import type { PlantOutcome } from '@/features/actual-state/hooks/usePlantOutcome';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { OutcomeCropShortcuts } from './OutcomeCropShortcuts';
import { outcomeActionLabels } from './PlantOutcomeForm';

type Props = { id: string; outcome: PlantOutcome; disabled?: boolean };

/** The tools beside the bed while plants are picked: the status, the shortcuts and the actions. */
export function OutcomePlantTools({ id, outcome, disabled }: Props) {
  const { t } = useI18n();
  const { area, layout, positions, positionSet, selectable } = outcome;
  return (
    <aside
      id={id}
      aria-label={t('plants.selectPlants')}
      data-canvas-side="right"
      className="min-h-0 w-28 shrink-0 space-y-2 overflow-y-auto overscroll-contain border-l border-stone-200 bg-white p-1 sm:w-64 dark:border-stone-800 dark:bg-stone-900"
    >
      <p role="status" className="px-1 text-sm">
        {selectionStatus(t, outcome)}
      </p>
      {layout && (
        <div className="grid gap-1">
          <Button
            type="button"
            variant="secondary"
            className="px-2!"
            disabled={disabled || selectable.every((position) => positionSet.has(position))}
            onClick={() => outcome.choosePositions(selectable)}
          >
            {t('plants.selectAll')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="px-2!"
            disabled={disabled || !positions.length}
            onClick={() => outcome.choosePositions([])}
          >
            {t('timeline.clearPositions')}
          </Button>
          {outcome.crops.size > 1 && <OutcomeCropShortcuts outcome={outcome} disabled={disabled} />}
          <Button
            type="button"
            variant="secondary"
            className="px-2!"
            disabled={disabled}
            onClick={() => outcome.showPositionList(true)}
          >
            {t('plants.selectByRow')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="px-2!"
            disabled={disabled}
            onClick={() => outcome.changeArea()}
          >
            {t('plants.changeArea')}
          </Button>
        </div>
      )}
      {!!area && (
        <div className="grid gap-1 border-t border-stone-200 pt-2 dark:border-stone-800">
          {(Object.keys(outcomeActionLabels) as readonly PlantOutcomeKind[]).map((action) => (
            <Button
              key={action}
              type="button"
              variant="secondary"
              className="px-2!"
              disabled={disabled || !positions.length}
              onClick={() => outcome.chooseKind(action)}
            >
              {t(outcomeActionLabels[action])}
            </Button>
          ))}
        </div>
      )}
    </aside>
  );
}

function selectionStatus(t: Translator, { area, positions }: PlantOutcome): string {
  if (!area) return t('plants.chooseArea');
  if (positions.length) return t('timeline.selectedPositionCount', { count: positions.length });
  return t('plants.selectOnMap');
}
