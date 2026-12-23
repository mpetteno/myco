import { cropLetter } from '@/domain/layout/cropLetter';
import type { RowComponent } from '@/domain/layout/rowPattern';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { SelectField } from '@/shared/ui/SelectField';
import { Sheet } from '@/shared/ui/Sheet';

type Props = {
  components: readonly RowComponent[];
  keptComponentId: string;
  onKeep: (id: string) => void;
  onConfirm: () => void;
  onClose: () => void;
};

/** Asks which crop a mixed pattern keeps before it becomes a single crop. */
export function SinglePatternSheet({ components, keptComponentId, onKeep, onConfirm, onClose }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <Sheet title={t('editor.useSingle')} onClose={onClose}>
      <div className="space-y-4">
        <p>{t('editor.singleConversionHelp')}</p>
        <SelectField
          id="pattern-retained-crop"
          label={t('editor.retainCrop')}
          value={keptComponentId}
          onChange={(event) => onKeep(event.target.value)}
        >
          {components.map((component, index) => (
            <option key={component.id} value={component.id}>
              {cropLetter(index)}: {component.crop.id ? display.crop(component.crop) : t('editor.chooseCrop')}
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
