import { referenceSections } from '@/domain/catalogue/referenceTables';
import type { ReferenceTablesWithCrops, ReferenceRow } from '@/domain/catalogue/referenceTables';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { useReferenceDraft } from '@/features/catalogue/reference/hooks/useReferenceDraft';
import { useReferenceSave } from '@/features/catalogue/reference/hooks/useReferenceSave';
import { showsInheritance } from '@/features/catalogue/reference/utils/referenceSections';
import type { SharedReferenceTable } from '@/features/catalogue/reference/utils/referenceSections';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { PhotoField } from '@/shared/photos/PhotoField';
import { usePhotoDraft } from '@/shared/photos/usePhotoDraft';
import { Button } from '@/shared/ui/Button';

import { ReferenceFieldInput } from './ReferenceFieldInput';

type Props = {
  table: SharedReferenceTable;
  references: ReferenceTablesWithCrops;
  /** The entry to edit; a new entry when absent. */
  current?: ReferenceRow;
  onCancel: () => void;
  onSaved: (row: ReferenceRow) => void;
};

export function ReferenceForm({ table, references, current, onCancel, onSaved }: Props) {
  const { t } = useI18n();
  const { fields, label } = referenceSections[table];
  const draft = useReferenceDraft({ fields, source: current });
  const photo = usePhotoDraft();
  const save = useReferenceSave({ table, fields, draft, photo, editedEntry: current, onSaved });
  const { pending } = save;
  const formRef = useFormLeave({
    dirty: draft.dirty || photo.dirty,
    pending,
    submit: save.submit,
    discard: onCancel,
  });
  return (
    <form ref={formRef} className="space-y-3" onSubmit={save.submit}>
      <CatalogueBack onBack={onCancel} disabled={pending} />
      <h3 className="font-semibold">{t(label)}</h3>
      {showsInheritance(table) && <p className="text-sm">{t('catalogue.inheritance')}</p>}
      {fields.map((field) => (
        <ReferenceFieldInput
          key={field.key}
          field={field}
          table={table}
          references={references}
          values={draft.values}
          editedEntry={save.editedEntry}
          disabled={pending}
          onChange={draft.change}
        />
      ))}
      {table === 'plant_cultivars' && (
        <PhotoField
          path={typeof save.editedEntry?.photo_path === 'string' ? save.editedEntry.photo_path : null}
          value={photo.value}
          onChange={(value) => {
            save.clearMessage();
            photo.change(value);
          }}
          onBlocked={photo.setBlocked}
          name={draft.values.name}
          disabled={pending}
        />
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
