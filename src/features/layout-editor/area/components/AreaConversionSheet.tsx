import { cropLetter } from '@/domain/layout/cropLetter';
import type { RowComponent } from '@/domain/layout/rowPattern';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { SelectField } from '@/shared/ui/SelectField';
import { Sheet } from '@/shared/ui/Sheet';

const areaConversions = ['broadcast', 'green_manure'] as const;
export type AreaConversion = (typeof areaConversions)[number];

type Props = {
  conversion: AreaConversion;
  components: readonly RowComponent[];
  keptComponentId: string;
  onKeep: (id: string) => void;
  onConfirm: () => void;
  onClose: () => void;
};

/** Asks before a mixed row area becomes broadcast or green manure, and which crop a broadcast keeps. */
export function AreaConversionSheet({ conversion, components, keptComponentId, onKeep, onConfirm, onClose }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <Sheet title={conversion === 'broadcast' ? t('editor.useBroadcast') : t('editor.useGreenManure')} onClose={onClose}>
      <div className="space-y-4">
        <p>{t(conversion === 'broadcast' ? 'editor.broadcastConversionHelp' : 'editor.greenConversionHelp')}</p>
        {conversion === 'broadcast' && (
          <SelectField
            id="conversion-retained-crop"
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
        )}
        <Button onClick={onConfirm}>{t('editor.changeMethod')}</Button>
        <Button variant="secondary" onClick={onClose}>
          {t('editor.keepMixed')}
        </Button>
      </div>
    </Sheet>
  );
}
