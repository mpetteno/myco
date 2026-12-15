import { MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { CropDraftEdits, CropEditorView } from '@/features/catalogue/plants/types/cropEditorScope';
import { formText } from '@/features/catalogue/plants/utils/cropEditor';
import { referenceText } from '@/features/catalogue/reference/utils/referenceText';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { NumberField } from '@/shared/ui/NumberField';
import { TextField } from '@/shared/ui/TextField';

import { CropEditorSection } from './CropEditorSection';

type Props = {
  editor: CropEditorView;
  edits: CropDraftEdits;
};

export function CropDepthsSection({ editor, edits }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { draft, admin, locked } = editor;
  const text = (value: string) => referenceText(t, value);
  return (
    <CropEditorSection
      id="crop-depths-heading"
      title={t('catalogue.label.planting_depths')}
      description={t('catalogue.depthPageHint')}
    >
      <div className="space-y-3">
        {draft.rows
          .filter((row) => row.table === 'plant_depths')
          .map((row) => (
            <div
              key={row.key}
              className="grid items-start gap-3 rounded-lg bg-stone-50 p-3 sm:grid-cols-[8rem_1fr_2fr] dark:bg-stone-950"
            >
              <span className="pt-3 text-sm font-medium">{text(row.values.planting_method)}</span>
              <NumberField
                id={`${row.key}-depth_cm`}
                label={t('catalogue.label.depth_cm')}
                aria-label={`${text(row.values.planting_method)} ${t('catalogue.label.depth_cm')}`}
                unit=""
                min={0.01}
                step="any"
                value={row.values.depth_cm}
                placeholder={row.source ? `${t('catalogue.inherited')}: ${formText(row.source.depth_cm)}` : '—'}
                disabled={!admin || locked}
                required={!!row.values.notes && !row.source}
                onChange={(e) =>
                  edits.changeRow(row.key, {
                    values: {
                      ...row.values,
                      depth_cm: e.target.value,
                      ...(e.target.value === '' ? { notes: '' } : {}),
                    },
                  })
                }
              />
              <CatalogueLanguageField
                entity="plant_depths"
                current={row.original ?? row.source}
                field="notes"
                label={`${text(row.values.planting_method)} ${t('translation.notes')}`}
                sourceValue={row.original ? row.values.notes : formText(row.source?.notes ?? row.values.notes)}
                disabled={locked}
                readOnly={!admin || !row.original}
              >
                <TextField
                  id={`${row.key}-notes`}
                  label={t('translation.notes')}
                  aria-label={`${text(row.values.planting_method)} ${t('translation.notes')}`}
                  maxLength={MAX_NOTES_LENGTH}
                  value={
                    !admin && row.original
                      ? display.field('plant_depths', { id: row.original.id }, 'notes', row.values.notes)
                      : row.values.notes
                  }
                  placeholder={
                    row.source
                      ? display.field('plant_depths', { id: row.source.id }, 'notes', formText(row.source.notes))
                      : ''
                  }
                  disabled={!admin || locked}
                  onChange={(e) => edits.valueChanged(row, 'notes', e.target.value)}
                />
              </CatalogueLanguageField>
            </div>
          ))}
      </div>
    </CropEditorSection>
  );
}
