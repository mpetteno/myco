import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { cultivarChoices } from '@/features/catalogue/plants/utils/cropChoices';
import type { ChosenCrop } from '@/features/catalogue/plants/utils/cropChoices';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';

type CultivarFieldProps = {
  id: string;
  catalogue: PlantCatalogue;
  /** The crop planted, whose cultivars are offered; none without one. */
  crop: ChosenCrop | undefined;
  /** Takes the id of the cultivar chosen; empty for the crop alone. */
  onPick: (cultivarId: string) => void;
};

/** The cultivar of the crop planted, which may stay unspecified. With none to offer it is disabled and says so. */
export function CultivarField({ id, catalogue, crop, onPick }: CultivarFieldProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const choices = cultivarChoices(crop, catalogue, useCatalogueText(), i18n);
  return (
    <SelectField
      id={id}
      label={t('catalogue.cultivarOptional')}
      value={crop?.cultivarId ?? ''}
      disabled={!choices.length}
      onChange={(event) => onPick(event.target.value)}
    >
      <option value="">{t(crop && !choices.length ? 'planting.noCultivars' : 'planting.unspecifiedCultivar')}</option>
      {choices.map((cultivar) => (
        <option key={cultivar.id} value={cultivar.id}>
          {cultivar.name}
        </option>
      ))}
    </SelectField>
  );
}
