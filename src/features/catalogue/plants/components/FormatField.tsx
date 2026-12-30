import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import { formatChoices } from '@/features/catalogue/plants/utils/cropChoices';
import type { ChosenCrop } from '@/features/catalogue/plants/utils/cropChoices';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';

type FormatFieldProps = {
  id: string;
  catalogue: PlantCatalogue;
  /** The crop planted, whose formats are offered; none without one. */
  crop: ChosenCrop | undefined;
  /** Takes the format chosen; nothing for an unspecified one. */
  onPick: (format: string | undefined) => void;
};

/** The format of the crop planted, which may stay unspecified. With none to offer it is disabled and says so. */
export function FormatField({ id, catalogue, crop, onPick }: FormatFieldProps) {
  const { t } = useI18n();
  const choices = formatChoices(crop, catalogue, t);
  return (
    <SelectField
      id={id}
      label={t('catalogue.formatOptional')}
      value={crop?.format ?? ''}
      disabled={!choices.length}
      onChange={(event) => onPick(event.target.value || undefined)}
    >
      <option value="">{t(crop && !choices.length ? 'planting.noFormats' : 'planting.unspecifiedFormat')}</option>
      {choices.map((format) => (
        <option key={format.value} value={format.value}>
          {format.name}
        </option>
      ))}
    </SelectField>
  );
}
