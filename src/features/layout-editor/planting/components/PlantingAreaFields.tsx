import type { Catalogue } from '@/domain/catalogue/catalogue';
import { singleRowLayout } from '@/domain/layout/areaPlan';
import type { BedAreaPlan, PatternRowArea, SingleCrop } from '@/domain/layout/areaPlan';
import { balancedAreaLayout } from '@/domain/layout/balancedAreaLayout';
import type { GardenDimensions } from '@/domain/layout/garden';
import type { PlantClearances } from '@/domain/layout/plantClearances';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import { CropCultivarFields } from '@/features/catalogue/plants/components/CropCultivarFields';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { fieldGroup } from '@/shared/ui/classNames';
import { ErrorText } from '@/shared/ui/ErrorText';
import { NumberField } from '@/shared/ui/NumberField';

import { PlantClearanceFields } from './PlantClearanceFields';

// The crop, plant spacing and clearances of a row of one crop.
type PlantingAreaFieldsProps = {
  area: PatternRowArea;
  crop: SingleCrop;
  plan: BedAreaPlan;
  bed: GardenDimensions;
  catalogue: Catalogue;
  onCrop: (plant: PlantSnapshot) => void;
  onPlantSpacing: (plantSpacingCm: number) => void;
  onClearances: (values: { clearancesCm: PlantClearances | undefined }) => void;
};

export function PlantingAreaFields({
  area,
  crop,
  plan,
  bed,
  catalogue,
  onCrop,
  onPlantSpacing,
  onClearances,
}: PlantingAreaFieldsProps) {
  const { t } = useI18n();
  const layout =
    crop.plantSpacingCm > 0 && area.rowSpacingCm > 0 ? balancedAreaLayout(singleRowLayout(area, crop)) : null;
  return (
    <fieldset className={fieldGroup}>
      <legend className="px-1 text-sm font-medium">{t('editor.plantRows')}</legend>
      <CropCultivarFields searchable catalogue={catalogue} crop={crop.crop} onCrop={onCrop} />
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <NumberField
            id="planting-plant-spacing"
            label={t('editor.betweenPlants')}
            min={0}
            step="any"
            required
            value={crop.plantSpacingCm > 0 ? crop.plantSpacingCm : ''}
            onChange={(event) => onPlantSpacing(Number(event.target.value))}
          />
        </div>
        <div className="shrink-0">
          <Button
            type="button"
            variant="secondary"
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
        </div>
      </div>
      {layout &&
        !layout.error &&
        layout.rows > 1 &&
        crop.crop.rowSpacingCm !== null &&
        layout.rowStep < crop.crop.rowSpacingCm && (
          <ErrorText role="status">
            {t('editor.rowWarning', { actual: layout.rowStep, recommended: crop.crop.rowSpacingCm })}
          </ErrorText>
        )}
      <PlantClearanceFields area={area} plan={plan} bed={bed} onChange={onClearances} />
    </fieldset>
  );
}
