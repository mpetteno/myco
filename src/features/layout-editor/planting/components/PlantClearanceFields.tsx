import { areaClearances } from '@/domain/layout/areaMeasurements';
import { rowClearanceSettings } from '@/domain/layout/areaPlan';
import type { AreaPlan, PatternRowArea } from '@/domain/layout/areaPlan';
import { GRID_SIZE_CM, isOnGridCm } from '@/domain/layout/garden';
import type { SizeCm } from '@/domain/layout/garden';
import { previewPlan } from '@/domain/layout/planPreview';
import {
  clearanceSides,
  clearancesOrMinimum,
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
import { formatLength } from '@/shared/units/length';

export function PlantClearanceFields({
  area,
  plan,
  bed,
  onChange,
}: {
  area: PatternRowArea;
  plan: AreaPlan;
  bed: SizeCm;
  onChange: (values: { clearancesCm: PlantClearances | undefined }) => void;
}) {
  const { t, locale } = useI18n();
  const clearances = rowClearanceSettings(area),
    minimum = clearances.minimumClearanceCm,
    values = clearancesOrMinimum(clearances);
  const prefix = useScopedId('plant-clearance');
  const invalid = validateClearances(clearances);
  const actual = invalid ? {} : areaClearances(area, previewPlan(plan, bed, { planned: true }));
  const measured = (cm: number | undefined) => (cm === undefined ? '—' : formatLength(cm, locale));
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
            <Hint id={`${prefix}-${side}-actual`}>{t('editor.actual', { value: measured(actual[side]) })}</Hint>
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
