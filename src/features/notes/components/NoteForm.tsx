import { MAX_NOTE_BODY_LENGTH, noteTargetKindLabels } from '@/domain/notes/notes';
import type { Note, NoteTarget } from '@/domain/notes/notes';
import { useNoteForm } from '@/features/notes/hooks/useNoteForm';
import type { NoteFormEvents } from '@/features/notes/hooks/useNoteForm';
import type { NotesGarden } from '@/features/notes/types/gardenNotes';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { PhotoField } from '@/shared/photos/PhotoField';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';
import { TextAreaField } from '@/shared/ui/TextAreaField';
import { formatDay } from '@/shared/units/days';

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
};

export function NoteForm({ garden, note, initialTarget, pending, dirty, events }: Props) {
  // The React Compiler cannot compile this: it reads, while rendering, an object that holds a ref.
  'use no memo';
  const { t, locale } = useI18n();
  const phoneLayout = usePhoneLayout();
  const draft = useNoteForm({ gardenId: garden.id, note, initialTarget, pending, dirty, events });
  const { values, edit, photo, error, submit } = draft;

  const details = <NoteDetailsFields draft={draft} garden={garden} pending={pending} />;
  const bodyField = (
    <TextAreaField
      id="note-body"
      label={t('notes.body')}
      value={values.body}
      required
      maxLength={MAX_NOTE_BODY_LENGTH}
      rows={phoneLayout ? 4 : 7}
      disabled={pending}
      onChange={(event) => edit.body(event.target.value)}
    />
  );
  const photoField = (
    <PhotoField
      path={note?.photoPath}
      value={photo.value}
      onBlocked={photo.reportBlocked}
      disabled={pending}
      cameraFallback={phoneLayout}
      onChange={edit.photo}
    />
  );
  const message = error && <StatusText alert>{t(error)}</StatusText>;
  const actions = (
    <div className="grid grid-cols-2 gap-2">
      <Button type="button" variant="secondary" disabled={pending} onClick={events.onCancel}>
        {t('common.cancel')}
      </Button>
      <Button type="submit" disabled={photo.blocked} busy={pending} busyLabel={t('notes.saving')}>
        {t('notes.save')}
      </Button>
    </div>
  );
  if (phoneLayout)
    return (
      <form ref={draft.form} onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
          <div className="mx-auto max-w-xl space-y-4">
            {bodyField}
            <p className="text-sm break-words text-stone-700 dark:text-stone-300">
              {t('phone.observedOn', {
                location: 'label' in values.target ? values.target.label : t(noteTargetKindLabels[values.target.kind]),
                date: formatDay(values.date, locale),
              })}
            </p>
            {photoField}
            {details}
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
        {details}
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
