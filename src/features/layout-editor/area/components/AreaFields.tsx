import { useState } from 'react';

import { MAX_SOWING_DENSITY, sowingQuantity } from '@/domain/layout/areaPlan';
import type { AreaKind, AreaPurpose } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { GRID_SIZE_CM } from '@/domain/layout/garden';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { patternComponents } from '@/domain/layout/rowPattern';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { CropCultivarFields } from '@/features/layout-editor/planting/components/CropCultivarFields';
import { RowPatternFields } from '@/features/layout-editor/planting/components/RowPatternFields';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { GeometryForm } from '@/shared/ui/GeometryForm';
import { keyedByText } from '@/shared/ui/listKeys';
import { NumberField } from '@/shared/ui/NumberField';
import { SMALLEST_POSITIVE_AMOUNT } from '@/shared/ui/numberInput';
import { SelectField } from '@/shared/ui/SelectField';
import { Sheet } from '@/shared/ui/Sheet';

import { AreaMulchLayers } from './AreaMulchLayers';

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
