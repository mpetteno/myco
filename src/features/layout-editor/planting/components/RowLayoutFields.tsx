import type { PatternRowArea } from '@/domain/layout/areaPlan';
import { DEFAULT_AREA_ROWS, MAX_AREA_ROWS, FALLBACK_ROW_SPACING_CM } from '@/domain/layout/plantingPlan';
import type { RowDirection } from '@/domain/layout/plantingPlan';
import { patternComponents } from '@/domain/layout/rowPattern';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';

export function RowLayoutFields({
  area,
  onChange,
}: {
  area: PatternRowArea;
  onChange: (values: Partial<Pick<PatternRowArea, 'rowDirection' | 'rowCount' | 'rowSpacingCm'>>) => void;
}) {
  const { t } = useI18n();
  const { pattern } = area,
    mixed = pattern.kind !== 'single';
  return (
    <>
      <SelectField
        id="planting-area-direction"
        label={t('editor.rowsRun')}
        value={area.rowDirection}
        onChange={(event) => onChange({ rowDirection: event.target.value as RowDirection })}
      >
        <option value="length">{t('editor.alongLength')}</option>
        <option value="width">{t('editor.alongWidth')}</option>
      </SelectField>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <TextField
            id="planting-row-count"
            label={t('editor.rowCount')}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_AREA_ROWS}
            step={1}
            placeholder={t('editor.automatic')}
            value={area.rowCount ?? ''}
            onChange={(event) => {
              const rowCount = event.target.value === '' ? null : Number(event.target.value);
              onChange({
                rowCount,
                ...(pattern.kind === 'single' && rowCount !== null && !(area.rowSpacingCm > 0)
                  ? { rowSpacingCm: pattern.plant.rowSpacingCm ?? FALLBACK_ROW_SPACING_CM }
                  : {}),
              });
            }}
          />
        </div>
        <div className="shrink-0">
          <Button
            type="button"
            variant="secondary"
            aria-label={t('editor.resetRowCount')}
            title={t('editor.resetToRows', { count: DEFAULT_AREA_ROWS })}
            onClick={() => onChange({ rowCount: DEFAULT_AREA_ROWS })}
          >
            {t('editor.reset')}
          </Button>
        </div>
      </div>
      {(mixed || area.rowCount == null) && (
        <div className="flex items-end gap-2">
          <NumberField
            id="planting-row-spacing"
            label={mixed ? t('editor.rowTarget') : t('editor.betweenRows')}
            min={mixed ? 0.000001 : 0}
            step="any"
            required
            value={area.rowSpacingCm > 0 ? area.rowSpacingCm : ''}
            onChange={(event) => onChange({ rowSpacingCm: Number(event.target.value) })}
          />
          {mixed && (
            <Button
              variant="secondary"
              aria-label={t('editor.resetRows')}
              onClick={() => {
                const entries = patternComponents(pattern);
                onChange({
                  rowSpacingCm: entries.every((entry) => entry.plant.rowSpacingCm !== null)
                    ? Math.max(...entries.map((entry) => entry.plant.rowSpacingCm!))
                    : 0,
                });
              }}
            >
              {t('editor.reset')}
            </Button>
          )}
        </div>
      )}
    </>
  );
}
