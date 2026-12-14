import { useState } from 'react';

import { validMulchMeasurement } from '@/domain/catalogue/mulchCatalogue';
import { MAX_SOWING_DENSITY, sowingQuantity } from '@/domain/layout/areaPlan';
import type { AreaKind, AreaPurpose } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { GRID_SIZE_CM } from '@/domain/layout/garden';
import {
  defaultMulchWeightPerUnit,
  estimateMulchLayer,
  formatMulchEstimate,
  mulchEstimateSettings,
} from '@/domain/layout/mulchEstimate';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { patternComponents } from '@/domain/layout/rowPattern';
import { useCatalogueText } from '@/features/catalogue/localization/CatalogueTranslationsProvider';
import type { BedEditor } from '@/features/layout-editor/bed/useBedEditor';
import { CropCultivarFields } from '@/features/layout-editor/planting/CropCultivarFields';
import { RowPatternFields } from '@/features/layout-editor/planting/RowPatternFields';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { fieldGroup, dividedSection } from '@/shared/ui/classNames';
import { ErrorText } from '@/shared/ui/ErrorText';
import { useScopedId } from '@/shared/ui/FieldScope';
import { GeometryForm } from '@/shared/ui/GeometryForm';
import { Hint } from '@/shared/ui/Hint';
import { keyedByText } from '@/shared/ui/listKeys';
import { NumberField } from '@/shared/ui/NumberField';
import { SMALLEST_POSITIVE_AMOUNT } from '@/shared/ui/numberInput';
import { SelectField } from '@/shared/ui/SelectField';
import { Sheet } from '@/shared/ui/Sheet';

type Conversion = 'broadcast' | 'green_manure';
export function AreaFields({ bed, editor }: { bed: Bed; editor: BedEditor }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { draft } = editor,
    area = draft.selected;
  const [conversion, setConversion] = useState<Conversion | null>(null),
    [retained, setRetained] = useState('');
  if (!area) return null;
  const mixed = area.kind === 'rows' && area.pattern.kind !== 'single';
  const entries = area.kind === 'rows' ? patternComponents(area.pattern) : [];
  const requestConversion = (next: Conversion) => {
    setRetained(entries[0]?.id ?? '');
    setConversion(next);
  };
  const savedMixture =
    area.kind === 'broadcast' && area.purpose === 'green_manure' && area.sowing.kind === 'mixture'
      ? area.sowing.mixture
      : undefined;
  const quantity =
    area.kind === 'broadcast' &&
    ((area.purpose === 'crop' && area.sowing.kind === 'crop') ||
      (area.purpose === 'green_manure' && area.sowing.kind === 'mixture'))
      ? sowingQuantity(area)
      : null;
  return (
    <div className="space-y-4">
      <SelectField
        id="area-purpose"
        label={t('editor.purpose')}
        value={area.purpose}
        onChange={(event) => {
          const purpose = event.target.value as AreaPurpose;
          if (mixed && purpose === 'green_manure') requestConversion('green_manure');
          else draft.changePurpose(purpose);
        }}
      >
        <option value="crop">{t('editor.harvestCrop')}</option>
        <option value="green_manure">{t('editor.greenManure')}</option>
      </SelectField>
      {area.purpose === 'crop' && (
        <SelectField
          id="area-kind"
          label={t('editor.plantingMethod')}
          value={area.kind === 'unplanted' ? '' : area.kind}
          onChange={(event) => {
            const kind = event.target.value as AreaKind;
            if (mixed && kind === 'broadcast') requestConversion('broadcast');
            else draft.changeKind(kind);
          }}
        >
          {area.kind === 'unplanted' && (
            <option value="" disabled>
              {t('editor.choosePlantingMethod')}
            </option>
          )}
          <option value="rows">{t('editor.plantRows')}</option>
          <option value="broadcast">{t('editor.broadcast')}</option>
        </SelectField>
      )}
      {area.kind === 'rows' && draft.catalogue && (
        <RowPatternFields key={`pattern:${area.id}`} area={area} bed={bed} editor={editor} />
      )}
      {area.kind === 'broadcast' && (
        <>
          {area.purpose === 'crop' && draft.catalogue && (
            <CropCultivarFields
              key={area.id}
              searchable
              idPrefix="broadcast"
              catalogue={draft.catalogue}
              plant={area.sowing.kind === 'crop' ? area.sowing.plant : undefined}
              onPlant={draft.choosePlant}
            />
          )}
          {savedMixture && (
            <SelectField
              id="seed-mixture"
              label={t('editor.seedMixture')}
              value={savedMixture.id}
              onChange={(event) => draft.choosePlant(`mixture:${event.target.value}`)}
            >
              {!savedMixture.id && (
                <option value="" disabled>
                  {t('editor.chooseMixture')}
                </option>
              )}
              {savedMixture.id && !draft.mixtures.some((mixture) => mixture.id === savedMixture.id) && (
                <option value={savedMixture.id}>
                  {t('editor.savedReference', {
                    name: display.field(
                      'seed_mixtures',
                      savedMixture.id,
                      'name',
                      savedMixture.name,
                      savedMixture.version,
                    ),
                  })}
                </option>
              )}
              {draft.mixtures
                .map((mixture) => ({ id: mixture.id, name: display.name('seed_mixtures', mixture) }))
                .sort((a, b) => a.name.localeCompare(b.name, locale))
                .map((mixture) => (
                  <option key={mixture.id} value={mixture.id}>
                    {mixture.name}
                  </option>
                ))}
            </SelectField>
          )}
          {savedMixture && !savedMixture.id && !draft.loading && !draft.mixtures.length && (
            <ErrorText role="alert">{t('editor.noMixtures')}</ErrorText>
          )}
          <NumberField
            id="broadcast-density"
            label={t('editor.sowingDensity')}
            unit="g/m²"
            min={SMALLEST_POSITIVE_AMOUNT}
            max={MAX_SOWING_DENSITY}
            step="any"
            required
            value={area.density || ''}
            onChange={(event) => draft.updateArea(area.id, { density: Number(event.target.value) })}
          />
          {quantity && (
            <div className="space-y-3">
              <NumberField
                id="broadcast-total"
                label={t('editor.totalSeed')}
                unit="g"
                readOnly
                value={Math.round(quantity.total)}
              />
              {area.sowing.kind === 'mixture' && (
                <fieldset className="space-y-3">
                  <legend className="text-sm font-medium">{t('editor.mixtureComponents')}</legend>
                  {keyedByText(area.sowing.mixture.components, (component) => plantSelectionKey(component.plant)).map(
                    ({ key, item: component }, index) => (
                      <NumberField
                        key={key}
                        id={`broadcast-component-${index}`}
                        label={`${display.plant(component.plant)} · ${component.percentage}%`}
                        unit="g"
                        readOnly
                        value={Math.round(quantity.components[index].grams)}
                      />
                    ),
                  )}
                </fieldset>
              )}
            </div>
          )}
        </>
      )}
      {conversion && (
        <Sheet
          title={conversion === 'broadcast' ? t('editor.useBroadcast') : t('editor.useGreenManure')}
          onClose={() => setConversion(null)}
        >
          <div className="space-y-4">
            <p>{t(conversion === 'broadcast' ? 'editor.broadcastConversionHelp' : 'editor.greenConversionHelp')}</p>
            {conversion === 'broadcast' && (
              <SelectField
                id="conversion-retained-crop"
                label={t('editor.retainCrop')}
                value={retained}
                onChange={(event) => setRetained(event.target.value)}
              >
                {entries.map((entry, index) => (
                  <option key={entry.id} value={entry.id}>
                    {index + 1}. {entry.plant.id ? display.plant(entry.plant) : t('editor.chooseCrop')}
                  </option>
                ))}
              </SelectField>
            )}
            <Button
              onClick={() => {
                if (conversion === 'broadcast') draft.changeKind('broadcast', 'crop', retained);
                else draft.changePurpose('green_manure');
                setConversion(null);
              }}
            >
              {t('editor.changeMethod')}
            </Button>
            <Button variant="secondary" onClick={() => setConversion(null)}>
              {t('editor.keepMixed')}
            </Button>
          </div>
        </Sheet>
      )}
      <AreaMulchLayers editor={editor} />
      <GeometryForm
        key={area.id}
        id="area-bounds"
        container="bed"
        gridCm={GRID_SIZE_CM}
        size
        value={area}
        onSave={(next) => draft.bounds(area.id, next)}
      />
    </div>
  );
}
function AreaMulchLayers({ editor }: { editor: BedEditor }) {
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
                <div aria-live="polite" className="space-y-1 text-sm">
                  <p>
                    {invalidDepth
                      ? t('mulch.invalidDepth')
                      : estimate.quantity === null
                        ? t('mulch.depthNeeded')
                        : t('mulch.estimate', { quantity: formatMulchEstimate(estimate, locale) })}
                  </p>
                  {invalidWeight ? (
                    <p>{t('mulch.invalidWeight')}</p>
                  ) : (
                    estimate.quantity !== null && estimate.weightKg === null && <Hint>{t('mulch.weightNeeded')}</Hint>
                  )}
                </div>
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
