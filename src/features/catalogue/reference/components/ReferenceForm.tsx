import { useState } from 'react';
import type { FormEvent } from 'react';

import { isCalendarCode, referenceSections } from '@/domain/catalogue/referenceTables';
import type { ReferenceTablesWithCrops, ReferenceRow } from '@/domain/catalogue/referenceTables';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { TextEditsContext } from '@/features/catalogue/localization/hooks/textEditsContext';
import { useReferenceDraft } from '@/features/catalogue/reference/hooks/useReferenceDraft';
import { useReferenceSave } from '@/features/catalogue/reference/hooks/useReferenceSave';
import { showsInheritance } from '@/features/catalogue/reference/utils/referenceSections';
import type { SharedReferenceTable } from '@/features/catalogue/reference/utils/referenceSections';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { PhotoField } from '@/shared/photos/PhotoField';
import { usePhotoDraft } from '@/shared/photos/usePhotoDraft';
import { Button } from '@/shared/ui/Button';
import { CheckedForm } from '@/shared/ui/CheckedForm';
import { useInvalidFocus } from '@/shared/ui/focusFirstInvalid';
import { StatusText } from '@/shared/ui/StatusText';
import { useFieldCheck } from '@/shared/ui/useFieldCheck';

import { ReferenceFieldInput } from './ReferenceFieldInput';

type Props = {
  table: SharedReferenceTable;
  references: ReferenceTablesWithCrops;
  /** The form's heading: what it adds, or the name of the entry it edits. */
  title: string;
  /** The entry to edit; a new entry when absent. */
  current?: ReferenceRow;
  onCancel: () => void;
  onSaved: (row: ReferenceRow) => void;
};

export function ReferenceForm({ table, references, title, current, onCancel, onSaved }: Props) {
  const { t } = useI18n();
  const { fields } = referenceSections[table];
  const draft = useReferenceDraft({ fields, source: current });
  const photo = usePhotoDraft();
  const save = useReferenceSave({ table, fields, draft, photo, editedEntry: current, onSaved });
  const { pending } = save;
  const [refused, setRefused] = useState(false);
  const codeWrong = table === 'calendar_profiles' && !isCalendarCode(draft.values.code.trim());
  // A code the database would refuse is not sent: the field says what it takes.
  async function submit(event?: FormEvent<HTMLFormElement>): Promise<boolean> {
    const filled = check.passes();
    if (filled && !codeWrong) return save.submit(event);
    event?.preventDefault();
    save.clear();
    setRefused(true);
    if (filled) refuse();
    return false;
  }
  const leave = useFormLeave({
    dirty: draft.dirty || photo.dirty,
    pending,
    submit,
    discard: onCancel,
  });
  const { form, refuse } = useInvalidFocus(leave);
  const check = useFieldCheck(leave);
  return (
    <TextEditsContext value={draft.textEdits}>
      <CheckedForm ref={form} check={check} className="space-y-3" onSubmit={submit}>
        <CatalogueBack onBack={onCancel} disabled={pending} />
        <h3 className="font-semibold">{title}</h3>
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
            error={field.key === 'code' && refused && codeWrong ? t('catalogue.codeInvalid') : undefined}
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
            onBlocked={photo.reportBlocked}
            name={draft.values.name}
            disabled={pending}
          />
        )}
        <StatusText alert>{save.error}</StatusText>
        <StatusText>{save.message}</StatusText>
        <div data-phone-form-actions>
          <Button type="submit" disabled={photo.blocked} busy={pending} busyLabel={t('common.saving')}>
            {t('catalogue.save')}
          </Button>
        </div>
      </CheckedForm>
    </TextEditsContext>
  );
}
