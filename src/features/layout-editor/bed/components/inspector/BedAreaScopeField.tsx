import type { PlanArea } from '@/domain/layout/areaPlan';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';

export function BedAreaScopeField({
  id,
  areas,
  selectedId,
  onSelect,
}: {
  id: string;
  areas: readonly PlanArea[];
  selectedId?: string;
  onSelect: (id: string | null) => void;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  if (!areas.length) return null;
  return (
    <SelectField
      id={id}
      label={t('editor.showFor')}
      value={selectedId ?? ''}
      onChange={(event) => onSelect(event.target.value || null)}
    >
      <option value="">{t('editor.wholeBed')}</option>
      {areas.map((area, index) => (
        <option key={area.id} value={area.id}>
          {t('editor.areaNumber', { number: index + 1 })} · {display.area(area, t)}
        </option>
      ))}
    </SelectField>
  );
}
