import { outcomeTakes, plantOutcomeKinds } from '@/domain/records/plantOutcomes';
import type { PlantOutcomeKind } from '@/domain/records/plantOutcomes';
import type { PlantOutcomeRecording } from '@/features/actual-state/hooks/usePlantOutcome';
import { pickedAmong, plantCount } from '@/features/actual-state/utils/plantOutcome';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';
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
  const { layout, areas, pickedCount, selectable, picked } = outcome;
  // Picked plants at the end of their cycle can only be harvested.
  const harvestOnly = pickedAmong(outcome.finished, picked) > 0;
  const refused = (action: PlantOutcomeKind) => harvestOnly && !outcomeTakes(action, 'finished');
  return (
    <aside
      id={id}
      aria-label={t('plants.selectPlants')}
      className="min-h-0 w-28 shrink-0 space-y-2 overflow-y-auto overscroll-contain border-l border-stone-200 bg-white p-1 sm:w-64 max-sm:portrait:max-h-1/2 max-sm:portrait:w-full max-sm:portrait:border-t max-sm:portrait:border-l-0 dark:border-stone-800 dark:bg-stone-900"
    >
      <div className="px-1">
        <StatusText>{selectionStatus(t, outcome)}</StatusText>
      </div>
      <div className="grid gap-1 max-sm:portrait:grid-cols-2">
        {areas.length > 1 && <OutcomeScope outcome={outcome} disabled={disabled} />}
        <Button
          type="button"
          variant="secondary"
          className="px-2!"
          disabled={disabled || pickedAmong(selectable, picked) === plantCount(selectable)}
          onClick={() => outcome.addPlants(selectable)}
        >
          {t('plants.selectAll')}
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="px-2!"
          disabled={disabled || !pickedCount}
          onClick={outcome.clearPlants}
        >
          {t('planning.clearPositions')}
        </Button>
        {outcome.crops.size > 1 && <OutcomeCropShortcuts outcome={outcome} disabled={disabled} />}
        {layout && (
          <Button
            type="button"
            variant="secondary"
            className="px-2!"
            disabled={disabled}
            onClick={() => outcome.showPositionList(true)}
          >
            {t('plants.selectByRow')}
          </Button>
        )}
      </div>
      <div className="grid gap-1 border-t border-stone-200 pt-2 max-sm:portrait:grid-cols-2 dark:border-stone-800">
        {plantOutcomeKinds.map((action) => (
          <Button
            key={action}
            type="button"
            variant="secondary"
            className="px-2!"
            disabled={disabled || !pickedCount || refused(action)}
            onClick={() => outcome.chooseKind(action)}
          >
            {t(outcomeActionLabels[action])}
          </Button>
        ))}
        {harvestOnly && (
          <div className="px-1 max-sm:portrait:col-span-2">
            <Hint>{t('plants.harvestOnly')}</Hint>
          </div>
        )}
      </div>
    </aside>
  );
}

// The area the shortcuts work on, or the whole bed. The plants already picked stay picked.
function OutcomeScope({ outcome, disabled }: Omit<Props, 'id'>) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <div className="max-sm:portrait:col-span-2">
      <SelectField
        id="bed-selection-area"
        label={t('plants.selectIn')}
        value={outcome.area ?? ''}
        disabled={disabled}
        onChange={(event) => outcome.changeArea(event.target.value || undefined)}
      >
        <option value="">{t('plants.wholeBed')}</option>
        {outcome.areas.map(({ area, number }) => (
          <option key={area.id} value={area.id}>
            {t('editor.areaNumber', { number })} · {display.area(area, t)}
          </option>
        ))}
      </SelectField>
    </div>
  );
}

function selectionStatus(t: Translator, { plants, pickedCount }: PlantOutcomeRecording): string {
  if (!pickedCount) return t('plants.selectOnMap');
  const count = t('planning.selectedPositionCount', { count: pickedCount });
  return plants.length > 1 ? `${count} · ${t('plants.inAreas', { count: plants.length })}` : count;
}
