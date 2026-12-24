import { plantOutcomeKinds } from '@/domain/records/plantOutcomes';
import type { PlantOutcomeRecording } from '@/features/actual-state/hooks/usePlantOutcome';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';

import { OutcomeCropShortcuts } from './OutcomeCropShortcuts';
import { outcomeActionLabels } from './PlantOutcomeForm';

type Props = { id: string; outcome: PlantOutcomeRecording; disabled?: boolean };

/**
 * The tools beside the bed while plants are picked: the status, the shortcuts and the actions. On a
 * phone held upright they are a bar under the drawing, which keeps the width of the screen.
 */
export function OutcomePlantTools({ id, outcome, disabled }: Props) {
  const { t } = useI18n();
  const { area, layout, positions, positionSet, selectable } = outcome;
  return (
    <aside
      id={id}
      aria-label={t('plants.selectPlants')}
      className="min-h-0 w-28 shrink-0 space-y-2 overflow-y-auto overscroll-contain border-l border-stone-200 bg-white p-1 sm:w-64 max-sm:portrait:max-h-1/2 max-sm:portrait:w-full max-sm:portrait:border-t max-sm:portrait:border-l-0 dark:border-stone-800 dark:bg-stone-900"
    >
      <div className="px-1">
        <StatusText>{selectionStatus(t, outcome)}</StatusText>
      </div>
      {layout && (
        <div className="grid gap-1 max-sm:portrait:grid-cols-2">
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
            {t('planning.clearPositions')}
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
        <div className="grid gap-1 border-t border-stone-200 pt-2 max-sm:portrait:grid-cols-3 dark:border-stone-800">
          {plantOutcomeKinds.map((action) => (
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

function selectionStatus(t: Translator, { area, positions }: PlantOutcomeRecording): string {
  if (!area) return t('plants.chooseArea');
  if (positions.length) return t('planning.selectedPositionCount', { count: positions.length });
  return t('plants.selectOnMap');
}
