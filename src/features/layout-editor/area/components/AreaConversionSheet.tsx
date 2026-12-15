import type { RowComponent } from '@/domain/layout/rowPattern';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { SelectField } from '@/shared/ui/SelectField';
import { Sheet } from '@/shared/ui/Sheet';

export type AreaConversion = 'broadcast' | 'green_manure';

type Props = {
  conversion: AreaConversion;
  entries: readonly RowComponent[];
  retained: string;
  onRetain: (id: string) => void;
  onConfirm: () => void;
  onClose: () => void;
};

/** Asks before a mixed row area becomes broadcast or green manure, and which crop a broadcast keeps. */
export function AreaConversionSheet({ conversion, entries, retained, onRetain, onConfirm, onClose }: Props) {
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
            value={retained}
            onChange={(event) => onRetain(event.target.value)}
          >
            {entries.map((entry, index) => (
              <option key={entry.id} value={entry.id}>
                {index + 1}. {entry.plant.id ? display.plant(entry.plant) : t('editor.chooseCrop')}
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
