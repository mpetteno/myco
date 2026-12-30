import { useState } from 'react';

import { areaClearances } from '@/domain/layout/areaMeasurements';
import { rowClearanceSettings } from '@/domain/layout/areaPlan';
import type { AreaPlan, PatternRowArea } from '@/domain/layout/areaPlan';
import { GRID_SIZE_CM } from '@/domain/layout/garden';
import type { SizeCm } from '@/domain/layout/garden';
import { previewPlan } from '@/domain/layout/planPreview';
import { clearanceSides, clearancesOrDefault, clearanceSideLabels } from '@/domain/layout/plantClearances';
import type { ClearanceSide, PlantClearances } from '@/domain/layout/plantClearances';
import { useFieldReasons } from '@/features/layout-editor/area/hooks/useFieldReasons';
import { useChanged } from '@/shared/hooks/useChanged';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { dividedSection } from '@/shared/ui/classNames';
import { Disclosure } from '@/shared/ui/Disclosure';
import { useScopedId } from '@/shared/ui/FieldScope';
import { Hint } from '@/shared/ui/Hint';
import { LiveNumberField } from '@/shared/ui/LiveNumberField';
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
    values = clearancesOrDefault(clearances);
  const prefix = useScopedId('plant-clearance');
  const error = useFieldReasons(area);
  const invalid = !!error('clearance');
  // A border to correct opens the part it is in; closing it is up to the person.
  const [open, setOpen] = useState(invalid);
  if (useChanged([invalid]) && invalid) setOpen(true);
  const actual = invalid ? {} : areaClearances(area, previewPlan(plan, bed, { planned: true }));
  const measured = (cm: number | undefined) => (cm === undefined ? '—' : formatLength(cm, locale));
  return (
    <Disclosure
      inline
      className={dividedSection}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      title={t('editor.clearances')}
    >
      <div className="space-y-3">
        <Hint size="sm">{t('editor.clearanceHelp')}</Hint>
        <Hint>{t('editor.defaultClearance', { distance: formatLength(clearances.defaultClearanceCm, locale) })}</Hint>
        <div className="grid grid-cols-2 gap-3">
          {clearanceSides.map((side) => (
            <div key={side} className="space-y-1">
              <LiveNumberField
                id={`plant-clearance-${side}`}
                label={t(clearanceSideLabels[side])}
                min={0}
                step={GRID_SIZE_CM}
                value={values[side]}
                emptyValue={clearances.defaultClearanceCm}
                aria-describedby={`${prefix}-${side}-actual`}
                error={error('clearance', side)}
                onChange={(event) => onChange({ clearancesCm: withSide(area.clearancesCm, side, event.target.value) })}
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
      </div>
    </Disclosure>
  );
}

// The clearances with one side as typed; an emptied field gives the side its default back.
function withSide(
  clearances: PlantClearances | undefined,
  side: ClearanceSide,
  typed: string,
): PlantClearances | undefined {
  if (typed !== '') return { ...clearances, [side]: Number(typed) };
  const { [side]: _emptied, ...others } = clearances ?? {};
  return Object.keys(others).length ? others : undefined;
}
