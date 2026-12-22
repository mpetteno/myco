import type { MulchType } from '@/domain/catalogue/mulchCatalogue';
import { validMulchMeasurement } from '@/domain/catalogue/mulchCatalogue';
import type { PlanArea } from '@/domain/layout/areaPlan';
import {
  mulchEstimateSettings,
  estimateMulchLayer,
  defaultMulchWeightPerUnit,
  formatMulchEstimate,
} from '@/domain/layout/mulchEstimate';
import type { MulchLayerEstimate } from '@/domain/layout/mulchEstimate';
import { catalogueLayerUpdate } from '@/domain/layout/mulchPlan';
import type { MulchLayer } from '@/domain/layout/mulchPlan';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { MulchLayerActions } from '@/features/layout-editor/bed/hooks/useMulchLayers';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { fieldGroup } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';

type Props = {
  area: PlanArea;
  layer: MulchLayer;
  /** The layer's place, counted from the bottom. */
  index: number;
  /** The catalogue's materials by id. */
  available: ReadonlyMap<string, MulchType>;
  /** The materials on offer, by name. */
  materials: readonly { readonly id: string; readonly name: string }[];
  actions: MulchLayerActions;
};

/** One mulch layer of an area: its material, its measurements, what it needs, and its place among the others. */
export function MulchLayerFields({ area, layer, index, available, materials, actions }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const settings = mulchEstimateSettings(layer.material);
  const canAdoptSettings = !!catalogueLayerUpdate(layer, available.get(layer.material.id));
  const estimate = estimateMulchLayer(area, layer);
  const defaultWeight = settings && defaultMulchWeightPerUnit(layer.material, settings.estimateMode);
  const invalidDepth = layer.depthCm !== undefined && !validMulchMeasurement(layer.depthCm);
  const invalidWeight = layer.weightPerUnit !== undefined && !validMulchMeasurement(layer.weightPerUnit);
  return (
    <li className={fieldGroup}>
      <SelectField
        id={`mulch-layer-${layer.id}`}
        label={t(index === area.mulch.length - 1 ? 'editor.topLayer' : 'editor.layer', { number: index + 1 })}
        value={layer.material.id}
        onChange={(event) => actions.chooseMaterial(layer.id, event.target.value)}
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
          <NumberField
            id={`mulch-depth-${layer.id}`}
            label={t('mulch.layerDepth')}
            step="any"
            value={layer.depthCm ?? ''}
            aria-invalid={invalidDepth || undefined}
            onChange={(event) => {
              const input = event.currentTarget;
              if (!input.validity.badInput)
                actions.setLayerMeasurement(layer.id, 'depthCm', input.value === '' ? undefined : input.valueAsNumber);
            }}
          />
          {settings.defaultDepthCm !== undefined && (
            <Hint>{t('mulch.usingDefaultDepth', { depth: settings.defaultDepthCm.toLocaleString(locale) })}</Hint>
          )}
        </>
      )}
      {settings && (
        <NumberField
          id={`mulch-weight-${layer.id}`}
          label={t(settings.estimateMode === 'bulk' ? 'mulch.bulkDensity' : 'mulch.sheetWeight')}
          unit={settings.estimateMode === 'bulk' ? 'kg/m³' : 'kg/m²'}
          step="any"
          value={layer.weightPerUnit ?? ''}
          placeholder={defaultWeight?.toLocaleString(locale, { maximumFractionDigits: 2 })}
          aria-invalid={invalidWeight || undefined}
          onChange={(event) => {
            const input = event.currentTarget;
            if (!input.validity.badInput)
              actions.setLayerMeasurement(
                layer.id,
                'weightPerUnit',
                input.value === '' ? undefined : input.valueAsNumber,
              );
          }}
        />
      )}
      {canAdoptSettings && (
        <Button variant="secondary" onClick={() => actions.adoptCatalogueSettings(layer.id)}>
          {t('mulch.useCatalogueSettings')}
        </Button>
      )}
      {estimate && <LayerEstimate estimate={estimate} invalidDepth={invalidDepth} invalidWeight={invalidWeight} />}
      <div className="grid grid-cols-3 gap-2">
        <Button
          variant="secondary"
          disabled={index === 0}
          aria-label={t('editor.moveLayerDown', { number: index + 1 })}
          onClick={() => actions.reorderLayer(layer.id, -1)}
        >
          {t('editor.lower')}
        </Button>
        <Button
          variant="secondary"
          disabled={index === area.mulch.length - 1}
          aria-label={t('editor.moveLayerUp', { number: index + 1 })}
          onClick={() => actions.reorderLayer(layer.id, 1)}
        >
          {t('editor.higher')}
        </Button>
        <Button
          variant="danger"
          aria-label={t('editor.removeLayer', { number: index + 1 })}
          onClick={() => actions.removeLayer(layer.id)}
        >
          {t('editor.remove')}
        </Button>
      </div>
    </li>
  );
}

// How much material a layer needs, or why that cannot be worked out yet.
function LayerEstimate({
  estimate,
  invalidDepth,
  invalidWeight,
}: {
  estimate: MulchLayerEstimate;
  invalidDepth: boolean;
  invalidWeight: boolean;
}) {
  const { t, locale } = useI18n();
  return (
    <div aria-live="polite" className="space-y-1 text-sm">
      <p>{estimateLine(estimate, { invalidDepth, t, locale })}</p>
      {invalidWeight ? (
        <p>{t('mulch.invalidWeight')}</p>
      ) : (
        estimate.quantity !== null && estimate.weightKg === null && <Hint>{t('mulch.weightNeeded')}</Hint>
      )}
    </div>
  );
}

function estimateLine(
  estimate: MulchLayerEstimate,
  { invalidDepth, t, locale }: { invalidDepth: boolean; t: Translator; locale: string },
): string {
  if (invalidDepth) return t('mulch.invalidDepth');
  if (estimate.quantity === null) return t('mulch.depthNeeded');
  return t('mulch.estimate', { quantity: formatMulchEstimate(estimate, locale) });
}
