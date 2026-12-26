import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import { singleRowLayout } from '@/domain/layout/areaPlan';
import type { AreaPlan, PatternRowArea, SingleCrop } from '@/domain/layout/areaPlan';
import { balancedAreaLayout } from '@/domain/layout/balancedAreaLayout';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import type { SizeCm } from '@/domain/layout/garden';
import type { PlantClearances } from '@/domain/layout/plantClearances';
import { CropPickerField } from '@/features/catalogue/plants/components/CropPickerField';
import { useFieldReasons } from '@/features/layout-editor/area/hooks/useFieldReasons';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { fieldGroup } from '@/shared/ui/classNames';
import { ErrorText } from '@/shared/ui/ErrorText';
import { useScopedId } from '@/shared/ui/FieldScope';
import { LiveNumberField } from '@/shared/ui/LiveNumberField';

import { ActualPlantGap } from './ActualPlantGap';
import { PlantClearanceFields } from './PlantClearanceFields';

// The crop, plant spacing and clearances of a row of one crop.
type SingleCropRowFieldsProps = {
  area: PatternRowArea;
  crop: SingleCrop;
  plan: AreaPlan;
  bed: SizeCm;
  catalogue: PlantCatalogue;
  onCrop: (crop: CropSnapshot) => void;
  onPlantSpacing: (plantSpacingCm: number) => void;
  onClearances: (values: { clearancesCm: PlantClearances | undefined }) => void;
};

export function SingleCropRowFields({
  area,
  crop,
  plan,
  bed,
  catalogue,
  onCrop,
  onPlantSpacing,
  onClearances,
}: SingleCropRowFieldsProps) {
  const { t } = useI18n();
  const error = useFieldReasons(area);
  const gapId = useScopedId('planting-plant-gap');
  const layout =
    crop.plantSpacingCm > 0 && area.rowSpacingCm > 0 ? balancedAreaLayout(singleRowLayout(area, crop)) : null;
  return (
    <fieldset className={fieldGroup}>
      <legend className="px-1 text-sm font-medium">{t('editor.plantRows')}</legend>
      <CropPickerField catalogue={catalogue} crop={crop.crop} onCrop={onCrop} error={error('crop')} />
      <LiveNumberField
        id="planting-plant-spacing"
        label={t('editor.betweenPlants')}
        min={0}
        step="any"
        required
        value={crop.plantSpacingCm || ''}
        aria-describedby={gapId}
        error={error('plantSpacing')}
        onChange={(event) => onPlantSpacing(Number(event.target.value))}
        after={
          <Button
            type="button"
            variant="secondary"
            width="auto"
            aria-label={t('editor.resetPlants')}
            title={t('editor.restoreSpacing')}
            disabled={crop.crop.plantSpacingCm === null}
            onClick={() => {
              const spacing = crop.crop.plantSpacingCm;
              if (spacing !== null) onPlantSpacing(spacing);
            }}
          >
            {t('editor.reset')}
          </Button>
        }
      />
      <ActualPlantGap id={gapId} area={area} componentId="single" chosenCm={crop.plantSpacingCm} />
      {layout &&
        !layout.error &&
        layout.rows > 1 &&
        crop.crop.rowSpacingCm !== null &&
        layout.rowStepCm < crop.crop.rowSpacingCm && (
          <ErrorText role="status">
            {t('editor.rowWarning', { actual: layout.rowStepCm, recommended: crop.crop.rowSpacingCm })}
          </ErrorText>
        )}
      <PlantClearanceFields area={area} plan={plan} bed={bed} onChange={onClearances} />
    </fieldset>
  );
}
