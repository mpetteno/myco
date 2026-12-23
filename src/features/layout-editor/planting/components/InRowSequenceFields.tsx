import { cropLetter } from '@/domain/layout/cropLetter';
import { IN_ROW_SEQUENCES, inRowComponentIndex, inRowGapCm } from '@/domain/layout/rowPattern';
import type { RowPattern } from '@/domain/layout/rowPattern';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';

type InRowPattern = Extract<RowPattern, { kind: 'in-row' }>;

type Props = {
  pattern: InRowPattern;
  colorFor: (id: string) => string | undefined;
  onChange: (pattern: RowPattern) => void;
};

/** How crops repeat along a row, with a lettered example of the first three rows. */
export function InRowSequenceFields({ pattern, colorFor, onChange }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const components = pattern.components;
  const gap = inRowGapCm(pattern);
  return (
    <>
      <SelectField
        id="in-row-sequence"
        label={t('editor.arrangement')}
        value={pattern.sequence}
        values={IN_ROW_SEQUENCES}
        onChoose={(sequence) => onChange({ ...pattern, sequence })}
      >
        <option value="repeat">{t('editor.repeat')}</option>
        <option value="shifted">{t('editor.shifted')}</option>
        <option value="mirrored">{t('editor.mirrored')}</option>
      </SelectField>
      <div
        role="group"
        aria-label={t('editor.sequenceExample')}
        className="rounded-lg bg-stone-100 p-3 text-sm dark:bg-stone-800"
      >
        <ul aria-label={t('editor.cropColors')} className="flex flex-wrap gap-x-3 gap-y-1">
          {components.map((component, index) => (
            <li key={component.id} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: colorFor(component.id) }}
              />
              {cropLetter(index)}: {component.crop.id ? display.crop(component.crop) : t('editor.chooseCrop')}
            </li>
          ))}
        </ul>
        <pre className="mt-2 font-mono font-semibold whitespace-pre-wrap">
          {Array.from({ length: 3 }, (_, row) => (
            <span key={row}>
              {Array.from({ length: Math.min(16, components.length * 2) }, (_, column) => {
                const index = inRowComponentIndex(pattern.sequence, row, column, components.length);
                return (
                  <span key={column} style={{ color: colorFor(components[index].id) }}>
                    {column ? ' ' : ''}
                    {cropLetter(index)}
                  </span>
                );
              })}
              {row < 2 ? '\n' : ''}
            </span>
          ))}
        </pre>
      </div>
      <Hint>{t('editor.inRowHelp', { gap: gap === null ? '' : t('editor.gridGap', { gap }) })}</Hint>
    </>
  );
}
