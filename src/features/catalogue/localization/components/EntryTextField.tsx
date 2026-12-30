import type { CatalogueEntity, EntryRevision, EntryTextName } from '@/domain/catalogue/catalogueTranslation';
import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import type { CatalogueLanguageTarget } from '@/features/catalogue/localization/types/catalogueLanguageTarget';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { TranslatedTextField } from './TranslatedTextField';

type Props = {
  id: string;
  /** The text of the entry the field edits: its name, which a form asks for, or its notes. */
  name: EntryTextName;
  /** The table of the entry. */
  entity: CatalogueEntity;
  /** The entry as saved last; none for a new one. */
  entry: EntryRevision | undefined;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
};

/** The name or the notes of a catalogue entry in its form, in the reader's language. */
export function EntryTextField({ id, name, entity, entry, value, disabled, onChange }: Props) {
  const { t } = useI18n();
  const label = t(name === 'name' ? 'catalogue.label.name' : 'catalogue.notesOptional');
  const field = { id, label, value, required: name === 'name', disabled };
  const language: CatalogueLanguageTarget = {
    entity,
    current: entry,
    field: name,
    label,
    sourceValue: value,
    disabled,
  };
  return (
    <TranslatedTextField
      field={field}
      language={language}
      slot=""
      entry={entry}
      shape={name === 'notes' ? 'notes' : 'line'}
      maxLength={MAX_NAME_LENGTH}
      onChange={onChange}
    />
  );
}
