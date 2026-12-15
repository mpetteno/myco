import type { Catalogue } from '@/domain/catalogue/catalogue';
import { MAX_MIXTURE_COMPONENTS } from '@/domain/catalogue/seedMixture';
import type { SeedMixtureComponent } from '@/domain/catalogue/seedMixture';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { fieldGroup } from '@/shared/ui/classNames';
import { NumberField } from '@/shared/ui/NumberField';
import { SMALLEST_POSITIVE_AMOUNT } from '@/shared/ui/numberInput';
import { SelectField } from '@/shared/ui/SelectField';
import { FULL_PERCENT } from '@/shared/units/percent';

type Props = {
  catalogue: Catalogue;
  components: readonly SeedMixtureComponent[];
  disabled: boolean;
  onUpdate: (index: number, values: Partial<SeedMixtureComponent>) => void;
  onChange: (components: readonly SeedMixtureComponent[]) => void;
};

/** The crops of a seed mixture, each with an optional cultivar and its share, and their total. */
export function MixtureComponentFields({ catalogue, components, disabled, onUpdate, onChange }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <fieldset className="space-y-3">
      <legend className="font-medium">{t('translation.components')}</legend>
      {components.map((component, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- the rows have no identity and every field is controlled; by position, the focus stays on the same control when a row is removed
        <div key={index} className={fieldGroup}>
          <SelectField
            id={`mixture-crop-${index}`}
            label={t('catalogue.label.crop')}
            required
            value={component.plantTypeId}
            disabled={disabled}
            onChange={(event) => onUpdate(index, { plantTypeId: event.target.value, cultivarId: null })}
          >
            <option value="">{t('editor.chooseCrop')}</option>
            {catalogue.plants.map((crop) => (
              <option key={crop.id} value={crop.id}>
                {display.name('plant_types', crop)}
              </option>
            ))}
          </SelectField>
          <SelectField
            id={`mixture-cultivar-${index}`}
            label={t('catalogue.cultivarOptional')}
            value={component.cultivarId ?? ''}
            disabled={disabled}
            onChange={(event) => onUpdate(index, { cultivarId: event.target.value || null })}
          >
            <option value="">{t('translation.anyCultivar')}</option>
            {catalogue.cultivars
              ?.filter((cultivar) => cultivar.plantTypeId === component.plantTypeId)
              .map((cultivar) => (
                <option key={cultivar.id} value={cultivar.id}>
                  {display.name('plant_cultivars', cultivar)}
                </option>
              ))}
          </SelectField>
          <NumberField
            id={`mixture-percentage-${index}`}
            label={t('translation.percentage')}
            unit="%"
            min={SMALLEST_POSITIVE_AMOUNT}
            max={FULL_PERCENT}
            step="any"
            required
            value={component.percentage || ''}
            disabled={disabled}
            onChange={(event) => onUpdate(index, { percentage: Number(event.target.value) })}
          />
          <Button
            variant="secondary"
            disabled={disabled || components.length === 1}
            onClick={() => onChange(components.filter((_, i) => i !== index))}
          >
            {t('translation.removeComponent')}
          </Button>
        </div>
      ))}
      <p role="status" className="text-sm">
        {t('translation.totalPercentage', {
          value: Number(components.reduce((sum, item) => sum + item.percentage, 0).toFixed(6)),
        })}
      </p>
      <Button
        variant="secondary"
        disabled={disabled || components.length >= MAX_MIXTURE_COMPONENTS}
        onClick={() => onChange([...components, { plantTypeId: '', cultivarId: null, percentage: 0 }])}
      >
        {t('translation.addComponent')}
      </Button>
    </fieldset>
  );
}
