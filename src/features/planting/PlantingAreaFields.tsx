import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { NumberField } from '../../shared/ui/NumberField';
import type { BedAreaPlan } from '../area-editor/areaPlan';
import { singleRowLayout } from '../area-editor/areaPlanV6';
import type { PatternRowArea, SingleCrop } from '../area-editor/areaPlanV6';
import type { Catalogue } from '../catalogue/catalogue';
import type { GardenDimensions } from '../garden/garden';
import { balancedAreaLayout } from './balancedAreaLayout';
import { CropCultivarFields } from './CropCultivarFields';
import { PlantClearanceFields } from './PlantClearanceFields';
import type { PlantClearances } from './plantClearances';

/** The crop, plant spacing and clearances of a row of one crop. */
type PlantingAreaFieldsProps = {
  area: PatternRowArea;
  crop: SingleCrop;
  plan: BedAreaPlan;
  bed: GardenDimensions;
  catalogue: Catalogue;
  onPlant: (id: string) => void;
  onPlantSpacing: (plantSpacingCm: number) => void;
  onClearances: (values: { clearancesCm: PlantClearances | undefined }) => void;
};

export function PlantingAreaFields({
  area,
  crop,
  plan,
  bed,
  catalogue,
  onPlant,
  onPlantSpacing,
  onClearances,
}: PlantingAreaFieldsProps) {
  const { t } = useI18n();
  const layout =
    crop.plantSpacingCm > 0 && area.rowSpacingCm > 0 ? balancedAreaLayout(singleRowLayout(area, crop)) : null;
  return (
    <fieldset className="space-y-3 rounded-lg border border-stone-200 p-3 dark:border-stone-700">
      <legend className="px-1 text-sm font-medium">{t('editor.plantRows')}</legend>
      <CropCultivarFields searchable catalogue={catalogue} plant={crop.plant} onPlant={onPlant} />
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
            disabled={crop.plant.plantSpacingCm === null}
            onClick={() => onPlantSpacing(crop.plant.plantSpacingCm!)}
          >
            {t('editor.reset')}
          </Button>
        </div>
      </div>
      {layout &&
        !layout.error &&
        layout.rows > 1 &&
        crop.plant.rowSpacingCm !== null &&
        layout.rowStep < crop.plant.rowSpacingCm && (
          <p role="status" className="text-sm text-red-700 dark:text-red-400">
            {t('editor.rowWarning', { actual: layout.rowStep, recommended: crop.plant.rowSpacingCm })}
          </p>
        )}
      <PlantClearanceFields area={area} plan={plan} bed={bed} onChange={onClearances} />
    </fieldset>
  );
}
