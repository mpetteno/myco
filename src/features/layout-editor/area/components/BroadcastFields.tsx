import { MAX_SOWING_DENSITY, sowingQuantity } from '@/domain/layout/areaPlan';
import type { BroadcastArea } from '@/domain/layout/areaPlan';
import { pickerKey, plantSelectionKey } from '@/domain/layout/plantingPlan';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { CropCultivarFields } from '@/features/layout-editor/planting/components/CropCultivarFields';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ErrorText } from '@/shared/ui/ErrorText';
import { keyedByText } from '@/shared/ui/listKeys';
import { NumberField } from '@/shared/ui/NumberField';
import { SMALLEST_POSITIVE_AMOUNT } from '@/shared/ui/numberInput';
import { SelectField } from '@/shared/ui/SelectField';

/** The sowing of a broadcast area: its crop or seed mixture, the density and the seed it needs. */
export function BroadcastFields({ area, editor }: { area: BroadcastArea; editor: BedEditor }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { draft } = editor;
  const savedMixture =
    area.purpose === 'green_manure' && area.sowing.kind === 'mixture' ? area.sowing.mixture : undefined;
  const quantity =
    (area.purpose === 'crop' && area.sowing.kind === 'crop') ||
    (area.purpose === 'green_manure' && area.sowing.kind === 'mixture')
      ? sowingQuantity(area)
      : null;
  return (
    <>
      {area.purpose === 'crop' && draft.catalogue && (
        <CropCultivarFields
          key={area.id}
          searchable
          idPrefix="broadcast"
          catalogue={draft.catalogue}
          crop={area.sowing.kind === 'crop' ? area.sowing.crop : undefined}
          onPlant={draft.choosePlant}
        />
      )}
      {savedMixture && (
        <SelectField
          id="seed-mixture"
          label={t('editor.seedMixture')}
          value={savedMixture.id}
          onChange={(event) => draft.choosePlant(pickerKey('mixture', event.target.value))}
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
                  { id: savedMixture.id, version: savedMixture.version },
                  'name',
                  savedMixture.name,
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
              {keyedByText(area.sowing.mixture.components, (component) => plantSelectionKey(component.crop)).map(
                ({ key, item: component }, index) => (
                  <NumberField
                    key={key}
                    id={`broadcast-component-${index}`}
                    label={`${display.plant(component.crop)} · ${component.percentage}%`}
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
  );
}
