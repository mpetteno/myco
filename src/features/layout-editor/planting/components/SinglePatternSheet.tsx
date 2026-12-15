import type { RowComponent } from '@/domain/layout/rowPattern';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { SelectField } from '@/shared/ui/SelectField';
import { Sheet } from '@/shared/ui/Sheet';

type Props = {
  components: readonly RowComponent[];
  retained: string;
  onRetain: (id: string) => void;
  onConfirm: () => void;
  onClose: () => void;
};

/** Asks which crop a mixed pattern keeps before it becomes a single crop. */
export function SinglePatternSheet({ components, retained, onRetain, onConfirm, onClose }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <Sheet title={t('editor.useSingle')} onClose={onClose}>
      <div className="space-y-4">
        <p>{t('editor.singleConversionHelp')}</p>
        <SelectField
          id="pattern-retained-crop"
          label={t('editor.retainCrop')}
          value={retained}
          onChange={(event) => onRetain(event.target.value)}
        >
          {components.map((entry, index) => (
            <option key={entry.id} value={entry.id}>
              {index + 1}. {entry.plant.id ? display.plant(entry.plant) : t('editor.chooseCrop')}
            </option>
          ))}
        </SelectField>
        <Button onClick={onConfirm}>{t('editor.useSelectedCrop')}</Button>
        <Button variant="secondary" onClick={onClose}>
          {t('editor.keepMixed')}
        </Button>
      </div>
    </Sheet>
  );
}
