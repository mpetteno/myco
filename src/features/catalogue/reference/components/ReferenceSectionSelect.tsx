import { referenceSections, referenceTables } from '@/domain/catalogue/referenceModel';
import type { ReferenceTable } from '@/domain/catalogue/referenceModel';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';

type Props = {
  section: ReferenceTable;
  onChange: (section: ReferenceTable) => void;
};

export function ReferenceSectionSelect({ section, onChange }: Props) {
  const { t } = useI18n();
  return (
    <SelectField
      id="reference-section"
      label={t('catalogue.section')}
      value={section}
      // The options are the reference tables.
      onChange={(e) => onChange(e.target.value as ReferenceTable)}
    >
      {referenceTables.map((table) => (
        <option key={table} value={table}>
          {t(referenceSections[table].label)}
        </option>
      ))}
    </SelectField>
  );
}
