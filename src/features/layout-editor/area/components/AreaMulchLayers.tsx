import { validMulchMeasurement } from '@/domain/catalogue/mulchCatalogue';
import {
  mulchEstimateSettings,
  estimateMulchLayer,
  defaultMulchWeightPerUnit,
  formatMulchEstimate,
} from '@/domain/layout/mulchEstimate';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { dividedSection, fieldGroup } from '@/shared/ui/classNames';
import { useScopedId } from '@/shared/ui/FieldScope';
import { Hint } from '@/shared/ui/Hint';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';

type MulchLayerEstimate = NonNullable<ReturnType<typeof estimateMulchLayer>>;

export function AreaMulchLayers({ editor }: { editor: BedEditor }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const controlsId = useScopedId('area-mulch-controls');
  const area = editor.draft.selected,
    catalogue = editor.mulchCatalogue;
  if (!area) return null;
  const materials = catalogue?.types
    .filter((type) => type.available !== false)
    .map((type) => ({ id: type.id, name: display.material(type, { captured: false }) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  return (
    <details id={controlsId} aria-label={t('editor.mulchArea')} className={dividedSection}>
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">
        {t(area.mulch.length === 1 ? 'editor.mulchLayerOne' : 'editor.mulchLayers', { count: area.mulch.length })}
      </summary>
      <ol className="space-y-3">
        {area.mulch.map((layer, index) => {
          const settings = mulchEstimateSettings(layer.material);
          const current = catalogue?.types.find((type) => type.id === layer.material.id && type.available !== false);
          const currentSettings = current && mulchEstimateSettings(current);
          const canAdoptSettings =
            settings &&
            currentSettings &&
            (settings.estimateMode !== currentSettings.estimateMode ||
              settings.defaultDepthCm !== currentSettings.defaultDepthCm);
          const estimate = estimateMulchLayer(area, layer);
          const defaultWeight = settings && defaultMulchWeightPerUnit(layer.material, settings.estimateMode);
          const invalidDepth = layer.depthCm !== undefined && !validMulchMeasurement(layer.depthCm);
          const invalidWeight = layer.weightPerUnit !== undefined && !validMulchMeasurement(layer.weightPerUnit);
          return (
            <li key={layer.id} className={fieldGroup}>
              <SelectField
                id={`mulch-layer-${layer.id}`}
                label={t(index === area.mulch.length - 1 ? 'editor.topLayer' : 'editor.layer', { number: index + 1 })}
                value={layer.material.id}
                onChange={(event) => editor.chooseMaterial(layer.id, event.target.value)}
              >
                {!catalogue?.types.some((type) => type.id === layer.material.id && type.available !== false) && (
                  <option value={layer.material.id}>
                    {t('editor.savedReference', { name: display.material(layer.material) })}
                  </option>
                )}
                {materials?.map((type) => (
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
                        editor.setLayerMeasurement(
                          layer.id,
                          'depthCm',
                          input.value === '' ? undefined : input.valueAsNumber,
                        );
                    }}
                  />
                  {settings.defaultDepthCm !== undefined && (
                    <Hint>
                      {t('mulch.usingDefaultDepth', { depth: settings.defaultDepthCm.toLocaleString(locale) })}
                    </Hint>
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
                      editor.setLayerMeasurement(
                        layer.id,
                        'weightPerUnit',
                        input.value === '' ? undefined : input.valueAsNumber,
                      );
                  }}
                />
              )}
              {canAdoptSettings && (
                <Button variant="secondary" onClick={() => editor.useCatalogueLayerSettings(layer.id)}>
                  {t('mulch.useCatalogueSettings')}
                </Button>
              )}
              {estimate && (
                <LayerEstimate estimate={estimate} invalidDepth={invalidDepth} invalidWeight={invalidWeight} />
              )}
              <div className="grid grid-cols-3 gap-2">
                <Button
                  variant="secondary"
                  disabled={index === 0}
                  aria-label={t('editor.moveLayerDown', { number: index + 1 })}
                  onClick={() => editor.reorderLayer(layer.id, -1)}
                >
                  {t('editor.lower')}
                </Button>
                <Button
                  variant="secondary"
                  disabled={index === area.mulch.length - 1}
                  aria-label={t('editor.moveLayerUp', { number: index + 1 })}
                  onClick={() => editor.reorderLayer(layer.id, 1)}
                >
                  {t('editor.higher')}
                </Button>
                <Button
                  variant="danger"
                  aria-label={t('editor.removeLayer', { number: index + 1 })}
                  onClick={() => editor.removeLayer(layer.id)}
                >
                  {t('editor.remove')}
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
      <Button
        variant="secondary"
        disabled={
          editor.draft.loading || !catalogue?.types.some((type) => type.available !== false) || area.mulch.length >= 8
        }
        onClick={editor.addLayer}
      >
        {t('editor.addMulch')}
      </Button>
    </details>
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
