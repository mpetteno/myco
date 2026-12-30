import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { SeedMixtureComponent } from '@/domain/catalogue/seedMixture';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { inTextOrder } from '@/shared/i18n/textOrder';
import { Button } from '@/shared/ui/Button';
import { fieldGroup } from '@/shared/ui/classNames';
import { NumberField } from '@/shared/ui/NumberField';
import { SMALLEST_POSITIVE_AMOUNT } from '@/shared/ui/numberInput';
import { SelectField } from '@/shared/ui/SelectField';
import { FULL_PERCENT } from '@/shared/units/percent';

type Props = {
  catalogue: PlantCatalogue;
  component: SeedMixtureComponent;
  /** The row's place in the mixture, which names its fields. */
  index: number;
  disabled: boolean;
  /** False for the mixture's only crop. */
  removable: boolean;
  onUpdate: (values: Partial<SeedMixtureComponent>) => void;
  onRemove: () => void;
};

/** One crop of a seed mixture: the crop, an optional cultivar of it, and its share. */
export function MixtureComponentRow({ catalogue, component, index, disabled, removable, onUpdate, onRemove }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const crops = inTextOrder(catalogue.crops, (crop) => display.name('crops', crop), locale);
  const cultivars = inTextOrder(
    (catalogue.cultivars ?? []).filter((cultivar) => cultivar.cropId === component.cropId),
    (cultivar) => display.name('plant_cultivars', cultivar),
    locale,
  );
  return (
    <div className={fieldGroup}>
      <SelectField
        id={`mixture-crop-${index}`}
        label={t('catalogue.label.crop')}
        required
        value={component.cropId}
        disabled={disabled}
        onChange={(event) => onUpdate({ cropId: event.target.value, cultivarId: null })}
      >
        <option value="">{t('editor.chooseCrop')}</option>
        {crops.map((crop) => (
          <option key={crop.id} value={crop.id}>
            {display.name('crops', crop)}
          </option>
        ))}
      </SelectField>
      <SelectField
        id={`mixture-cultivar-${index}`}
        label={t('catalogue.cultivarOptional')}
        value={component.cultivarId ?? ''}
        disabled={disabled}
        onChange={(event) => onUpdate({ cultivarId: event.target.value || null })}
      >
        <option value="">{t('catalogue.anyCultivar')}</option>
        {cultivars.map((cultivar) => (
          <option key={cultivar.id} value={cultivar.id}>
            {display.name('plant_cultivars', cultivar)}
          </option>
        ))}
      </SelectField>
      <NumberField
        id={`mixture-percentage-${index}`}
        label={t('catalogue.percentageByWeight')}
        unit="%"
        min={SMALLEST_POSITIVE_AMOUNT}
        max={FULL_PERCENT}
        step="any"
        required
        value={component.percentage || ''}
        disabled={disabled}
        onChange={(event) => onUpdate({ percentage: Number(event.target.value) })}
      />
      <Button variant="secondary" disabled={disabled || !removable} onClick={onRemove}>
        {t('catalogue.removeComponent')}
      </Button>
    </div>
  );
}
