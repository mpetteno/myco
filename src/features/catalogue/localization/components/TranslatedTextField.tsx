import { MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { useShownText } from '@/features/catalogue/localization/hooks/useShownText';
import type { CatalogueLanguageTarget } from '@/features/catalogue/localization/types/catalogueLanguageTarget';
import { TextAreaField } from '@/shared/ui/TextAreaField';
import { TextField } from '@/shared/ui/TextField';

import { CatalogueLanguageField } from './CatalogueLanguageField';

// What either kind of text field takes: its id, label and value, whether it is required or off, the
// name read out where the label alone does not say which row it is, and what stands under it.
type FieldValues = {
  id: string;
  label: string;
  'aria-label'?: string;
  value: string;
  required?: boolean;
  disabled: boolean;
  hint?: string;
  error?: string;
};

const textShapes = ['line', 'notes', 'rowNotes'] as const;

// One line; notes of several lines across the columns of a form; or notes that keep the column of
// the row they stand in.
type TextShape = (typeof textShapes)[number];

type Props = {
  field: FieldValues;
  /** The saved text the field translates, for the language panel beside it. */
  language: CatalogueLanguageTarget;
  /** The row of the form the field belongs to; empty for a field of the entry itself. */
  slot: string;
  /** The saved entry whose text the field holds. */
  entry: object | undefined;
  shape: TextShape;
  placeholder?: string;
  /** The length limit of a one-line field. */
  maxLength: number;
  onChange: (value: string) => void;
};

/**
 * A text of a catalogue form in the reader's language, with the button that edits its languages:
 * what is typed over a translation is kept by the form around it (TextEditsContext).
 */
export function TranslatedTextField(props: Props) {
  const { field, language, slot, entry, shape, placeholder, maxLength, onChange } = props;
  const shown = useShownText(
    { entity: language.entity, entry, name: language.field, slot },
    { value: field.value, onChange },
  );
  const target = { ...language, unsaved: shown.unsaved };
  if (shape !== 'line')
    return (
      <CatalogueLanguageField target={target} className={shape === 'notes' ? 'sm:col-span-2' : ''}>
        <TextAreaField
          {...field}
          value={shown.value}
          maxLength={MAX_NOTES_LENGTH}
          placeholder={placeholder}
          onChange={(e) => shown.onChange(e.target.value)}
        />
      </CatalogueLanguageField>
    );
  return (
    <CatalogueLanguageField target={target}>
      <TextField
        {...field}
        value={shown.value}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(e) => shown.onChange(e.target.value)}
      />
    </CatalogueLanguageField>
  );
}
