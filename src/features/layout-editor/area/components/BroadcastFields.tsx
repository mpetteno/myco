import { MAX_SOWING_DENSITY_G_PER_M2, sowingQuantity } from '@/domain/layout/areaPlan';
import type { BroadcastArea } from '@/domain/layout/areaPlan';
import { cropSelectionKey, withFormat } from '@/domain/layout/cropSnapshot';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { CropPickerField } from '@/features/catalogue/plants/components/CropPickerField';
import { useFieldReasons } from '@/features/layout-editor/area/hooks/useFieldReasons';
import type { BedCatalogues, BedPlanActions } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ErrorText } from '@/shared/ui/ErrorText';
import { keyedByText } from '@/shared/ui/listKeys';
import { LiveNumberField } from '@/shared/ui/LiveNumberField';
import { NumberField } from '@/shared/ui/NumberField';
import { SMALLEST_POSITIVE_AMOUNT } from '@/shared/ui/numberInput';
import { SelectField } from '@/shared/ui/SelectField';

/** The sowing of a broadcast area: its crop or seed mixture, the density and the seed it needs. */
export function BroadcastFields({
  area,
  catalogues,
  act,
}: {
  area: BroadcastArea;
  catalogues: BedCatalogues;
  act: BedPlanActions;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const error = useFieldReasons(area);
  const { catalogue, mixtures } = catalogues;
  const savedMixture =
    area.purpose === 'green_manure' && area.sowing.kind === 'mixture' ? area.sowing.mixture : undefined;
  const quantity =
    (area.purpose === 'crop' && area.sowing.kind === 'crop') ||
    (area.purpose === 'green_manure' && area.sowing.kind === 'mixture')
      ? sowingQuantity(area)
      : null;
  return (
    <>
      {area.purpose === 'crop' && catalogue && (
        <CropPickerField
          key={area.id}
          idPrefix="broadcast"
          catalogue={catalogue}
          crop={area.sowing.kind === 'crop' ? area.sowing.crop : undefined}
          onCrop={act.chooseCrop}
          onFormat={(format) => {
            const { sowing } = area;
            if (sowing.kind === 'crop')
              act.updateArea(area.id, { sowing: { ...sowing, crop: withFormat(sowing.crop, format) } });
          }}
          error={error('crop')}
        />
      )}
      {savedMixture && (
        <SelectField
          id="seed-mixture"
          label={t('editor.seedMixture')}
          value={savedMixture.id}
          error={error('mixture')}
          onChange={(event) => act.chooseMixture(event.target.value)}
        >
          {!savedMixture.id && (
            <option value="" disabled>
              {t('editor.chooseMixture')}
            </option>
          )}
          {savedMixture.id && !mixtures.some((mixture) => mixture.id === savedMixture.id) && (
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
          {mixtures
            .map((mixture) => ({ id: mixture.id, name: display.name('seed_mixtures', mixture) }))
            .sort((a, b) => a.name.localeCompare(b.name, locale))
            .map((mixture) => (
              <option key={mixture.id} value={mixture.id}>
                {mixture.name}
              </option>
            ))}
        </SelectField>
      )}
      {savedMixture && !savedMixture.id && !catalogues.loading && !mixtures.length && (
        <ErrorText role="alert">{t('editor.noMixtures')}</ErrorText>
      )}
      <LiveNumberField
        id="broadcast-density"
        label={t('editor.sowingDensity')}
        unit="g/m²"
        min={SMALLEST_POSITIVE_AMOUNT}
        max={MAX_SOWING_DENSITY_G_PER_M2}
        step="any"
        required
        value={area.density || ''}
        error={error('density')}
        onChange={(event) => act.updateArea(area.id, { density: Number(event.target.value) })}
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
              {keyedByText(area.sowing.mixture.components, (component) => cropSelectionKey(component.crop)).map(
                ({ key, item: component }, index) => (
                  <NumberField
                    key={key}
                    id={`broadcast-component-${index}`}
                    label={`${display.crop(component.crop)} · ${component.percentage.toLocaleString(locale, { maximumFractionDigits: 6 })}%`}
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
