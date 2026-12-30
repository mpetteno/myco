import type { CareWorkForm } from '@/features/calendar/hooks/useCareWorkForm';
import { materialName } from '@/features/calendar/utils/amendmentText';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';

/** The material a top dressing spreads: a category of the catalogue or one of its products, or none. */
export function CareMaterialField({ form }: { form: CareWorkForm }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <SelectField
      id="care-work-material"
      label={t('amendment.material')}
      hint={t('care.amountHelp')}
      value={form.materialKey}
      onChange={(event) => form.change({ materialKey: event.target.value })}
    >
      <option value="">{t('product.none')}</option>
      {form.materials.map((material) => (
        <option key={material.key} value={material.key}>
          {materialName(material, display)}
        </option>
      ))}
    </SelectField>
  );
}
