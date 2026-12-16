import { MAX_NOTE_LENGTH, noteTargetKindLabels } from '@/domain/notes/noteModel';
import type { Note, NoteTarget } from '@/domain/notes/noteModel';
import { parseDay } from '@/domain/records/gardenHistory';
import { downloadNoteImage } from '@/features/notes/api/noteRepository';
import { useNoteForm } from '@/features/notes/hooks/useNoteForm';
import type { NoteFormEvents } from '@/features/notes/hooks/useNoteForm';
import type { NotesGarden } from '@/features/notes/types/gardenNotes';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { PhotoField } from '@/shared/photos/PhotoField';
import { Button } from '@/shared/ui/Button';
import { paleErrorText } from '@/shared/ui/classNames';
import { TextAreaField } from '@/shared/ui/TextAreaField';

import { NoteDetailsFields } from './NoteDetailsFields';

type Props = {
  garden: NotesGarden;
  /** The note to edit; a new note when absent. */
  note?: Note;
  initialTarget: NoteTarget;
  pending: boolean;
  /** A field was changed since the form opened. */
  dirty: boolean;
  events: NoteFormEvents;
  phone?: boolean;
};

export function NoteForm({ garden, note, initialTarget, pending, dirty, events, phone }: Props) {
  // The React Compiler cannot compile this: it reads, while rendering, an object that holds a ref.
  'use no memo';
  const { t, locale } = useI18n();
  const draft = useNoteForm({ gardenId: garden.id, note, initialTarget, pending, dirty, events });
  const { values, edit, photo, error, submit } = draft;

  const metadata = <NoteDetailsFields draft={draft} garden={garden} pending={pending} />;
  const bodyField = (
    <TextAreaField
      id="note-body"
      label={t('notes.body')}
      value={values.body}
      required
      maxLength={MAX_NOTE_LENGTH}
      rows={phone ? 4 : 7}
      disabled={pending}
      onChange={(event) => edit.body(event.target.value)}
    />
  );
  const photoField = (
    <PhotoField
      path={note?.imagePath}
      value={photo.value}
      download={downloadNoteImage}
      onBlocked={photo.setBlocked}
      disabled={pending}
      cameraFallback={phone}
      onChange={edit.photo}
    />
  );
  const message = error && (
    <p role="alert" className={paleErrorText}>
      {t(error)}
    </p>
  );
  const actions = (
    <div className="grid grid-cols-2 gap-2">
      <Button type="button" variant="secondary" disabled={pending} onClick={events.onCancel}>
        {t('timeline.cancel')}
      </Button>
      <Button type="submit" disabled={pending || photo.blocked}>
        {t(pending ? 'notes.saving' : 'notes.save')}
      </Button>
    </div>
  );
  const observed = phone ? parseDay(values.date) : null;
  if (phone)
    return (
      <form ref={draft.form} onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
          <div className="mx-auto max-w-xl space-y-4">
            {bodyField}
            <p className="text-sm break-words text-stone-700 dark:text-stone-300">
              {t('phone.observedOn', {
                location: 'label' in values.target ? values.target.label : t(noteTargetKindLabels[values.target.kind]),
                date: observed
                  ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(observed)
                  : values.date,
              })}
            </p>
            {photoField}
            {metadata}
          </div>
        </div>
        <div className="shrink-0 border-t border-stone-200 bg-white px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] dark:border-stone-700 dark:bg-stone-900">
          <div className="mx-auto max-w-xl space-y-2">
            {message}
            {actions}
          </div>
        </div>
      </form>
    );

  return (
    <form ref={draft.form} onSubmit={submit} className="space-y-5">
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(16rem,1fr)_minmax(0,2fr)]">
        {metadata}
        <div className="space-y-5">
          {bodyField}
          {photoField}
        </div>
      </div>
      {message}
      <div className="border-t border-stone-200 pt-4 sm:ms-auto sm:max-w-sm dark:border-stone-700">{actions}</div>
    </form>
  );
}
