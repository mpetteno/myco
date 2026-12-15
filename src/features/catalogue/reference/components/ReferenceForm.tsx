import { referenceSections } from '@/domain/catalogue/referenceModel';
import type { ReferenceData, ReferenceRow, ReferenceTable } from '@/domain/catalogue/referenceModel';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { useReferenceDraft } from '@/features/catalogue/reference/hooks/useReferenceDraft';
import { useReferenceSave } from '@/features/catalogue/reference/hooks/useReferenceSave';
import { showsInheritance } from '@/features/catalogue/reference/utils/referenceSections';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { PhotoField } from '@/shared/photos/PhotoField';
import { downloadPhoto } from '@/shared/photos/photoRepository';
import { usePhotoDraft } from '@/shared/photos/usePhotoDraft';
import { Button } from '@/shared/ui/Button';

import { CalendarWindowsField } from './CalendarWindowsField';
import { ReferenceFieldInput } from './ReferenceFieldInput';

type Props = {
  table: ReferenceTable;
  data: ReferenceData;
  /** The entry to edit; a new entry when absent. */
  current?: ReferenceRow;
  /** An entry whose values a new entry starts from. */
  initial?: ReferenceRow;
  /** Values the form saves without showing their fields. */
  fixedValues?: Record<string, string>;
  cancelLabel?: string;
  onCancel: () => void;
  onSaved: (row: ReferenceRow) => void;
};

export function ReferenceForm({
  table,
  data,
  current,
  initial,
  fixedValues = {},
  cancelLabel,
  onCancel,
  onSaved,
}: Props) {
  const { t } = useI18n();
  const { fields, label } = referenceSections[table];
  const draft = useReferenceDraft({ fields, data, source: current ?? initial, fixedValues });
  const photo = usePhotoDraft();
  const save = useReferenceSave({ table, fields, draft, photo, current, onSaved });
  const { pending } = save;
  const formRef = useFormLeave({
    dirty: draft.dirty || photo.dirty,
    pending,
    submit: save.submit,
    discard: onCancel,
  });
  return (
    <form ref={formRef} className="space-y-3" onSubmit={save.submit}>
      <CatalogueBack onBack={onCancel} disabled={pending} label={cancelLabel} />
      <h3 className="font-semibold">{t(label)}</h3>
      {showsInheritance(table) && <p className="text-sm">{t('catalogue.inheritance')}</p>}
      {fields
        .filter((field) => !(field.key in fixedValues))
        .map((field) => (
          <ReferenceFieldInput
            key={field.key}
            field={field}
            table={table}
            data={data}
            values={draft.values}
            savedEntry={save.savedEntry}
            disabled={pending}
            onChange={draft.change}
          />
        ))}
      {table === 'plant_cultivars' && (
        <PhotoField
          path={typeof save.savedEntry?.photo_path === 'string' ? save.savedEntry.photo_path : null}
          value={photo.value}
          download={downloadPhoto}
          onChange={(value) => {
            save.clearMessage();
            photo.change(value);
          }}
          onBlocked={photo.setBlocked}
          disabled={pending}
        />
      )}
      {table === 'plant_calendar_entries' && (
        <CalendarWindowsField windows={draft.windows} disabled={pending} onChange={draft.setWindows} />
      )}
      <p role="alert">{save.error}</p>
      <p role="status" className="text-sm empty:hidden">
        {save.message}
      </p>
      <div data-phone-form-actions>
        <Button type="submit" disabled={pending || photo.blocked}>
          {t('catalogue.save')}
        </Button>
      </div>
    </form>
  );
}
