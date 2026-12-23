import { MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CatalogueLanguageTarget } from '@/features/catalogue/localization/types/catalogueLanguageTarget';
import type { CropEditorActions, CropEditorView } from '@/features/catalogue/plants/types/cropEditorView';
import type { EditorRow } from '@/features/catalogue/plants/utils/cropEditor';
import { formText } from '@/features/catalogue/plants/utils/cropEditor';
import { storedOptionText } from '@/features/catalogue/reference/utils/storedOptionText';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { NumberField } from '@/shared/ui/NumberField';
import { TextField } from '@/shared/ui/TextField';

type Props = {
  view: CropEditorView;
  /** One planting method's depth row of the draft. */
  row: EditorRow;
  actions: CropEditorActions;
};

/** The depth of one planting method and its notes; an inherited depth shows in the empty field. */
export function CropDepthRow({ view, row, actions }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { admin, locked } = view;
  const referenceLabel = (value: string) => storedOptionText(t, value);
  const notesTarget: CatalogueLanguageTarget = {
    entity: 'plant_depths',
    current: row.original ?? row.source,
    field: 'notes',
    label: `${referenceLabel(row.values.planting_method)} ${t('translation.notes')}`,
    sourceValue: row.original ? row.values.notes : formText(row.source?.notes ?? row.values.notes),
    disabled: locked,
    readOnly: !admin || !row.original,
  };
  return (
    <div className="grid items-start gap-3 rounded-lg bg-stone-50 p-3 sm:grid-cols-[8rem_1fr_2fr] dark:bg-stone-950">
      <span className="pt-3 text-sm font-medium">{referenceLabel(row.values.planting_method)}</span>
      <NumberField
        id={`${row.key}-depth_cm`}
        label={t('catalogue.label.depth_cm')}
        aria-label={`${referenceLabel(row.values.planting_method)} ${t('catalogue.label.depth_cm')}`}
        unit=""
        min={0.01}
        step="any"
        value={row.values.depth_cm}
        placeholder={row.source ? `${t('catalogue.inherited')}: ${formText(row.source.depth_cm)}` : '—'}
        disabled={!admin || locked}
        required={!!row.values.notes && !row.source}
        onChange={(e) => {
          actions.changeRowValue(row.key, 'depth_cm', e.target.value);
          // A depth emptied takes its notes with it.
          if (e.target.value === '') actions.changeRowValue(row.key, 'notes', '');
        }}
      />
      <CatalogueLanguageField target={notesTarget}>
        <TextField
          id={`${row.key}-notes`}
          label={t('translation.notes')}
          aria-label={`${referenceLabel(row.values.planting_method)} ${t('translation.notes')}`}
          maxLength={MAX_NOTES_LENGTH}
          value={
            !admin && row.original
              ? display.field('plant_depths', { id: row.original.id }, 'notes', row.values.notes)
              : row.values.notes
          }
          placeholder={
            row.source ? display.field('plant_depths', { id: row.source.id }, 'notes', formText(row.source.notes)) : ''
          }
          disabled={!admin || locked}
          onChange={(e) => actions.changeRowValue(row.key, 'notes', e.target.value)}
        />
      </CatalogueLanguageField>
    </div>
  );
}
