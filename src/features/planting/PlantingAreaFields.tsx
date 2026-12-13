import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { NumberField } from '../../shared/ui/NumberField';
import type { Catalogue } from '../catalogue/catalogue';
import type { GardenDimensions } from '../garden/garden';
import { balancedAreaLayout } from './balancedAreaLayout';
import { CropCultivarFields } from './CropCultivarFields';
import { PlantClearanceFields } from './PlantClearanceFields';
import type { BedPlantingPlan, PlantingArea } from './plantingPlan';
import { RowLayoutFields } from './RowLayoutFields';

type PlantingAreaFieldsProps = {
  area: PlantingArea;
  plan: BedPlantingPlan;
  bed: GardenDimensions;
  catalogue: Catalogue;
  showRowLayout?: boolean;
  onPlant: (id: string) => void;
  onChange: (values: Partial<PlantingArea>) => void;
};

export function PlantingAreaFields({
  area,
  plan,
  bed,
  catalogue,
  onPlant,
  onChange,
  showRowLayout = true,
}: PlantingAreaFieldsProps) {
  const { t } = useI18n();
  const layout = area.plantSpacingCm > 0 && area.rowSpacingCm > 0 ? balancedAreaLayout(area) : null;
  return (
    <fieldset className="space-y-3 rounded-lg border border-stone-200 p-3 dark:border-stone-700">
      <legend className="px-1 text-sm font-medium">{t('editor.plantRows')}</legend>
      <CropCultivarFields searchable catalogue={catalogue} plant={area.plant} onPlant={onPlant} />
      {showRowLayout && <RowLayoutFields area={area} onChange={onChange} />}
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <NumberField
            id="planting-plant-spacing"
            label={t('editor.betweenPlants')}
            min={0}
            step="any"
            required
            value={area.plantSpacingCm > 0 ? area.plantSpacingCm : ''}
            onChange={(event) => onChange({ plantSpacingCm: Number(event.target.value) })}
          />
        </div>
        <div className="shrink-0">
          <Button
            type="button"
            variant="secondary"
            aria-label={t('editor.resetPlants')}
            title={t('editor.restoreSpacing')}
            disabled={area.plant.plantSpacingCm === null}
            onClick={() => onChange({ plantSpacingCm: area.plant.plantSpacingCm! })}
          >
            {t('editor.reset')}
          </Button>
        </div>
      </div>
      {layout &&
        !layout.error &&
        layout.rows > 1 &&
        area.plant.rowSpacingCm !== null &&
        layout.rowStep < area.plant.rowSpacingCm && (
          <p role="status" className="text-sm text-red-700 dark:text-red-400">
            {t('editor.rowWarning', { actual: layout.rowStep, recommended: area.plant.rowSpacingCm })}
          </p>
        )}
      <PlantClearanceFields area={area} plan={plan} bed={bed} onChange={onChange} />
    </fieldset>
  );
}
