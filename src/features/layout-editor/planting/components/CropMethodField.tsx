import type { PatternRowArea } from '@/domain/layout/areaPlan';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { cropMethods } from '@/domain/seedbed/cropMethods';
import type { CropMethod } from '@/domain/seedbed/cropMethods';
import { useCropMethods } from '@/features/layout-editor/planting/hooks/CropMethodsContext';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';

type Props = { id: string; area: PatternRowArea; crop: CropSnapshot };

/**
 * How one crop of a row area goes in: as a transplant, or sown in place along its rows. Shown in
 * a draft, for a crop the draft plants.
 */
export function CropMethodField({ id, area, crop }: Props) {
  const { t } = useI18n();
  const methods = useCropMethods();
  const cropKey = crop.id ? cropSelectionKey(crop) : '';
  const method = cropKey ? methods?.of(area, cropKey) : undefined;
  if (!methods || !method) return null;
  const note = methodNote(method, !!area.succession);
  return (
    <SelectField
      id={id}
      label={t('editor.cropMethod')}
      value={method}
      values={cropMethods}
      disabled={methods.disabled}
      hint={note && t(note)}
      onChoose={(next) => methods.choose(area, cropKey, next)}
    >
      <option value="transplant">{t('editor.cropMethodTransplant')}</option>
      <option value="direct">{t('editor.cropMethodDirect')}</option>
    </SelectField>
  );
}

// What the method chosen means for the area: where a sowing goes, and what it does to the turns.
function methodNote(method: CropMethod, inTurns: boolean): TranslationKey | undefined {
  if (method === 'direct') return 'editor.cropMethodRows';
  return inTurns ? 'editor.cropMethodTurns' : undefined;
}
