import { defaultMulchWeightPerUnit, mulchEstimateSettings } from '@/domain/layout/mulchEstimate';
import type { MulchAmountField, MulchLayer } from '@/domain/layout/mulchPlan';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useMaterialLooks } from '@/features/catalogue/mulch-materials/hooks/useMaterialLooks';
import type { MulchOffer } from '@/features/layout-editor/area/hooks/useMulchOffer';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';
import { LiveNumberField } from '@/shared/ui/LiveNumberField';
import { SelectField } from '@/shared/ui/SelectField';

type Props = {
  /** The name of the field of the material. */
  label: string;
  layer: MulchLayer;
  offer: MulchOffer;
  /** Why an amount cannot be saved. */
  depthError?: string;
  weightError?: string;
  onMaterial: (id: string) => void;
  onMeasure: (field: MulchAmountField, value: number | undefined) => void;
};

/** What a mulch layer is made of, how deep it is and what it weighs. */
export function MulchMaterialFields({ label, layer, offer, depthError, weightError, onMaterial, onMeasure }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { available, materials } = offer;
  const looks = useMaterialLooks();
  const settings = mulchEstimateSettings(layer.material);
  const defaultWeight =
    settings && defaultMulchWeightPerUnit(layer.material, settings.estimateMode, looks.get(layer.material.id));
  return (
    <>
      <SelectField
        id={`mulch-layer-${layer.id}`}
        label={label}
        value={layer.material.id}
        onChange={(event) => onMaterial(event.target.value)}
      >
        {!available.has(layer.material.id) && (
          <option value={layer.material.id}>
            {t('editor.savedReference', { name: display.material(layer.material) })}
          </option>
        )}
        {materials.map((type) => (
          <option key={type.id} value={type.id}>
            {type.name}
          </option>
        ))}
      </SelectField>
      {settings?.estimateMode === 'bulk' && (
        <>
          <LiveNumberField
            id={`mulch-depth-${layer.id}`}
            label={t('mulch.layerDepth')}
            step="any"
            value={layer.depthCm ?? ''}
            error={depthError}
            onChange={(event) => {
              const input = event.currentTarget;
              onMeasure('depthCm', input.value === '' ? undefined : input.valueAsNumber);
            }}
          />
          {settings.defaultDepthCm !== undefined && (
            <Hint>{t('mulch.usingDefaultDepth', { depth: settings.defaultDepthCm.toLocaleString(locale) })}</Hint>
          )}
        </>
      )}
      {settings && (
        <LiveNumberField
          id={`mulch-weight-${layer.id}`}
          label={t(settings.estimateMode === 'bulk' ? 'mulch.bulkDensity' : 'mulch.sheetWeight')}
          unit={settings.estimateMode === 'bulk' ? 'kg/m³' : 'kg/m²'}
          step="any"
          value={layer.weightPerUnit ?? ''}
          placeholder={defaultWeight?.toLocaleString(locale, { maximumFractionDigits: 2 })}
          error={weightError}
          onChange={(event) => {
            const input = event.currentTarget;
            onMeasure('weightPerUnit', input.value === '' ? undefined : input.valueAsNumber);
          }}
        />
      )}
    </>
  );
}
