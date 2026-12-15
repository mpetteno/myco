import { actualClearances, getAreaMeasurements, layoutClearances } from '@/domain/layout/areaMeasurements';
import { rowClearances, singleRowLayout } from '@/domain/layout/areaPlan';
import type { BedAreaPlan, PatternRowArea } from '@/domain/layout/areaPlan';
import { GRID_SIZE_CM, isOnGridCm } from '@/domain/layout/garden';
import type { GardenDimensions } from '@/domain/layout/garden';
import {
  clearanceSides,
  effectiveClearances,
  validateClearances,
  clearanceSideLabels,
} from '@/domain/layout/plantClearances';
import type { PlantClearances } from '@/domain/layout/plantClearances';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { dividedSection } from '@/shared/ui/classNames';
import { useScopedId } from '@/shared/ui/FieldScope';
import { Hint } from '@/shared/ui/Hint';
import { NumberField } from '@/shared/ui/NumberField';

export function PlantClearanceFields({
  area,
  plan,
  bed,
  onChange,
}: {
  area: PatternRowArea;
  plan: BedAreaPlan;
  bed: GardenDimensions;
  onChange: (values: { clearancesCm: PlantClearances | undefined }) => void;
}) {
  const { t } = useI18n();
  const clearances = rowClearances(area),
    minimum = clearances.minimumClearanceCm,
    values = effectiveClearances(clearances);
  const prefix = useScopedId('plant-clearance');
  const invalid = validateClearances(clearances);
  const actual = invalid ? {} : measuredClearances(area, { plan, bed });
  return (
    <details className={dividedSection}>
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">{t('editor.clearances')}</summary>
      <Hint size="sm">{t('editor.clearanceHelp')}</Hint>
      <Hint>{t('editor.savedMinimum', { minimum })}</Hint>
      <div className="grid grid-cols-2 gap-3">
        {clearanceSides.map((side) => (
          <div key={side} className="space-y-1">
            <NumberField
              id={`plant-clearance-${side}`}
              label={t(clearanceSideLabels[side])}
              min={minimum}
              step={GRID_SIZE_CM}
              required
              value={values[side] || ''}
              aria-describedby={`${prefix}-${side}-actual`}
              aria-invalid={!isOnGridCm(values[side]) || values[side] < minimum}
              onChange={(event) =>
                onChange({ clearancesCm: { ...area.clearancesCm, [side]: Number(event.target.value) } })
              }
            />
            <Hint id={`${prefix}-${side}-actual`}>
              {t('editor.actual', { value: actual[side] === undefined ? '—' : `${actual[side]} cm` })}
            </Hint>
          </div>
        ))}
      </div>
      <Button
        variant="secondary"
        disabled={area.clearancesCm === undefined}
        onClick={() => onChange({ clearancesCm: undefined })}
      >
        {t('editor.resetClearances')}
      </Button>
    </details>
  );
}

// The clearances the row has now. A row of one crop is measured from its own layout, whatever the
// rest of the plan holds.
function measuredClearances(
  area: PatternRowArea,
  { plan, bed }: { plan: BedAreaPlan; bed: GardenDimensions },
): Partial<Record<string, number>> {
  if (area.pattern.kind === 'single') return layoutClearances(singleRowLayout(area, area.pattern));
  return actualClearances(getAreaMeasurements(plan, area, bed), area);
}
