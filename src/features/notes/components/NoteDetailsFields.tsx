import { noteCategories, noteCategoryLabels } from '@/domain/notes/noteModel';
import type { NoteFormDraft } from '@/features/notes/hooks/useNoteForm';
import type { NotesGarden } from '@/features/notes/types/gardenNotes';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { SelectField } from '@/shared/ui/SelectField';
import { StatusText } from '@/shared/ui/StatusText';
import { TextField } from '@/shared/ui/TextField';
import { FIRST_DAY } from '@/shared/units/days';

import { NoteLocationField } from './NoteLocationField';

// What the category select offers: no category, then each one.
const categoryChoices = ['', ...noteCategories] as const;

type Props = {
  draft: NoteFormDraft;
  garden: NotesGarden;
  pending: boolean;
};

/** The place, day and category of a note, with a way to read the places again when they failed. */
export function NoteDetailsFields({ draft, garden, pending }: Props) {
  const { t } = useI18n();
  const { values, edit, today } = draft;

  return (
    <div className="space-y-4 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-700 dark:bg-stone-900">
      {garden.locationsUnavailable && (
        <div className="space-y-2 text-sm">
          <StatusText>{t('phone.locationsUnavailable')}</StatusText>
          <Button type="button" variant="secondary" disabled={pending} onClick={garden.onRetryLocations}>
            {t('phone.refreshLocations')}
          </Button>
        </div>
      )}
      <NoteLocationField
        id="note-target"
        targets={garden.targets}
        value={values.target}
        disabled={pending}
        onChange={(selected) => {
          if (selected) edit.target(selected);
        }}
      />
      <TextField
        id="note-date"
        label={t('notes.date')}
        type="date"
        required
        min={FIRST_DAY}
        max={today}
        value={values.date}
        disabled={pending}
        onChange={(event) => edit.date(event.target.value)}
      />
      <SelectField
        id="note-category"
        label={t('notes.category')}
        value={values.category}
        disabled={pending}
        values={categoryChoices}
        onChoose={edit.category}
      >
        <option value="">{t('notes.uncategorized')}</option>
        {noteCategories.map((value) => (
          <option key={value} value={value}>
            {t(noteCategoryLabels[value])}
          </option>
        ))}
      </SelectField>
    </div>
  );
}
