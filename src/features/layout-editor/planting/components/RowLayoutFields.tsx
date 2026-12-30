import { useState } from 'react';

import type { PatternRowArea } from '@/domain/layout/areaPlan';
import {
  DEFAULT_AREA_ROWS,
  FALLBACK_ROW_SPACING_CM,
  MAX_AREA_ROWS,
  MAX_PLANTS_PER_BED,
  rowDirections,
} from '@/domain/layout/areaRows';
import { patternComponents, widestRowSpacingCm } from '@/domain/layout/rowPattern';
import { useFieldReasons } from '@/features/layout-editor/area/hooks/useFieldReasons';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { CheckboxField } from '@/shared/ui/CheckboxField';
import { Hint } from '@/shared/ui/Hint';
import { LiveNumberField } from '@/shared/ui/LiveNumberField';
import { SMALLEST_POSITIVE_AMOUNT } from '@/shared/ui/numberInput';
import { SelectField } from '@/shared/ui/SelectField';

export function RowLayoutFields({
  area,
  rowsShown,
  plantsLocked,
  onChange,
  onLockPlants,
}: {
  area: PatternRowArea;
  /** The rows the drawing shows, when they fit. */
  rowsShown: number | undefined;
  /** Whether resizing the area leaves its plants where they are. */
  plantsLocked: boolean;
  onChange: (values: Partial<Pick<PatternRowArea, 'rowDirection' | 'rowCount' | 'rowSpacingCm' | 'maxPlants'>>) => void;
  onLockPlants: (locked: boolean) => void;
}) {
  const { t } = useI18n();
  const { pattern } = area,
    mixed = pattern.kind !== 'single',
    automatic = area.rowCount === null;
  const error = useFieldReasons(area);
  // Rows in a given number fill the area whatever their distance, yet a plan must hold one: a mixed
  // pattern that has none asks for it, and keeps the field while it is typed.
  const missing = mixed && !(area.rowSpacingCm > 0);
  const [asked, setAsked] = useState(missing);
  if (missing && !asked) setAsked(true);
  // One crop in a given number of rows needs a row distance too, which only automatic rows show.
  const setRows = (rowCount: number | null) =>
    onChange({
      rowCount,
      ...(pattern.kind === 'single' && rowCount !== null && !(area.rowSpacingCm > 0)
        ? { rowSpacingCm: pattern.crop.rowSpacingCm ?? FALLBACK_ROW_SPACING_CM }
        : {}),
    });
  return (
    <>
      <SelectField
        id="planting-area-direction"
        label={t('editor.rowsRun')}
        value={area.rowDirection}
        values={rowDirections}
        onChoose={(rowDirection) => onChange({ rowDirection })}
      >
        <option value="length">{t('editor.alongLength')}</option>
        <option value="width">{t('editor.alongWidth')}</option>
      </SelectField>
      <LiveNumberField
        id="planting-row-count"
        label={t('editor.rowCount')}
        unit=""
        inputMode="numeric"
        min={1}
        max={MAX_AREA_ROWS}
        step={1}
        placeholder={t('editor.automatic')}
        value={area.rowCount ?? ''}
        error={error('rowCount')}
        onChange={(event) => setRows(event.target.value === '' ? null : Number(event.target.value))}
        after={
          <Button
            type="button"
            variant="secondary"
            width="auto"
            aria-pressed={automatic}
            onClick={() => setRows(automatic ? (rowsShown ?? DEFAULT_AREA_ROWS) : null)}
          >
            {t('editor.automatic')}
          </Button>
        }
      />
      {(automatic || (mixed && asked)) && (
        <LiveNumberField
          id="planting-row-spacing"
          label={mixed ? t('editor.rowTarget') : t('editor.betweenRows')}
          min={mixed ? SMALLEST_POSITIVE_AMOUNT : 0}
          step="any"
          required
          value={area.rowSpacingCm || ''}
          error={error('rowSpacing')}
          onChange={(event) => onChange({ rowSpacingCm: Number(event.target.value) })}
          after={
            mixed && (
              <Button
                variant="secondary"
                width="auto"
                aria-label={t('editor.resetRows')}
                onClick={() => onChange({ rowSpacingCm: widestRowSpacingCm(pattern) })}
              >
                {t('editor.reset')}
              </Button>
            )
          }
        />
      )}
      <LiveNumberField
        id="planting-max-plants"
        label={t('editor.maxPlants')}
        unit=""
        inputMode="numeric"
        min={patternComponents(pattern).length}
        max={MAX_PLANTS_PER_BED}
        step={1}
        placeholder={t('editor.maxPlantsNone')}
        value={area.maxPlants ?? ''}
        error={error('maxPlants')}
        onChange={(event) =>
          onChange({ maxPlants: event.target.value === '' ? undefined : Number(event.target.value) })
        }
        after={
          <CheckboxField
            id="planting-lock-plants"
            label={t('editor.lockPlants')}
            checked={plantsLocked}
            onChange={(event) => onLockPlants(event.target.checked)}
          />
        }
      />
      {plantsLocked && <Hint>{t('editor.lockPlantsHint')}</Hint>}
    </>
  );
}
