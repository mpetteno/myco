import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { TranslationKey } from '../../shared/i18n/i18n';
import { Button } from '../../shared/ui/Button';
import { SelectField } from '../../shared/ui/SelectField';
import { TextAreaField } from '../../shared/ui/TextAreaField';
import { TextField } from '../../shared/ui/TextField';
import { dayKey, parseDay } from '../history/gardenHistory';
import { maxNoteLength, noteCategories } from './noteModel';
import type { Note, NoteCategory, NoteTarget } from './noteModel';
import { PhotoField } from '../../shared/photos/PhotoField';
import { usePhotoDraft } from '../../shared/photos/usePhotoDraft';
import { NoteLocationField } from './NoteLocationField';
import { downloadNoteImage, noteError, saveNote, stageNoteImage } from './noteRepository';

export function NoteForm({ gardenId, note, initialTarget, targets, pending, onPending, onDirty, onSaved, onCancel }: {
  gardenId: string; note?: Note; initialTarget: NoteTarget; targets: NoteTarget[]; pending: boolean;
  onPending: (pending: boolean) => void; onDirty: () => void; onSaved: () => void; onCancel: () => void;
}) {
  const { t } = useI18n();
  const today = dayKey();
  const [target, setTarget] = useState(initialTarget);
  const [date, setDate] = useState(note?.date ?? today);
  const [body, setBody] = useState(note?.body ?? '');
  const [category, setCategory] = useState<NoteCategory | ''>(note?.category ?? '');
  const photo = usePhotoDraft();
  const [error, setError] = useState<TranslationKey>();
  const [id] = useState(() => note?.id ?? crypto.randomUUID());
  const requestId = useRef<string>(undefined);
  function change() {
    onDirty();
    requestId.current = undefined;
    setError(undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || photo.blocked) return;
    const trimmed = body.trim();
    if (!trimmed) { setError('notes.bodyRequired'); return; }
    if (!parseDay(date) || date > today) { setError('notes.invalidDate'); return; }
    const token = requestId.current ??= crypto.randomUUID();
    onPending(true);
    setError(undefined);
    try {
      const photoPath = await photo.resolve((imageId, file) => stageNoteImage(gardenId, imageId, file));
      const path = photoPath === undefined ? note?.imagePath ?? null : photoPath;
      await saveNote(gardenId, { id, target, date, body: trimmed, category: category || null, imagePath: path }, note?.revision ?? null, token);
      onSaved();
    } catch (problem) {
      setError(noteError(problem, 'notes.saveFailed'));
    } finally {
      onPending(false);
    }
  }

  return <form onSubmit={submit} className="space-y-5">
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(16rem,1fr)_minmax(0,2fr)]">
      <div className="space-y-4 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-700 dark:bg-stone-900">
        <NoteLocationField id="note-target" targets={targets} value={target} disabled={pending}
          onChange={selected => { if (selected) { change(); setTarget(selected); } }} />
        <TextField id="note-date" label={t('notes.date')} type="date" required min="0001-01-01" max={today}
          value={date} disabled={pending} onChange={event => { change(); setDate(event.target.value); }} />
        <SelectField id="note-category" label={t('notes.category')} value={category} disabled={pending}
          onChange={event => { change(); setCategory(event.target.value as NoteCategory | ''); }}>
          <option value="">{t('notes.uncategorized')}</option>
          {noteCategories.map(value => <option key={value} value={value}>{t(`notes.${value}`)}</option>)}
        </SelectField>
      </div>
      <div className="space-y-5">
        <TextAreaField id="note-body" label={t('notes.body')} value={body} required maxLength={maxNoteLength}
          rows={7} disabled={pending} onChange={event => { change(); setBody(event.target.value); }} />
        <PhotoField path={note?.imagePath} value={photo.value} download={downloadNoteImage}
          onBlocked={photo.setBlocked} disabled={pending} onChange={value => { change(); photo.change(value); }} />
      </div>
    </div>
    {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{t(error)}</p>}
    <div className="grid grid-cols-2 gap-2 border-t border-stone-200 pt-4 sm:ms-auto sm:max-w-sm dark:border-stone-700">
      <Button type="button" variant="secondary" disabled={pending} onClick={onCancel}>{t('timeline.cancel')}</Button>
      <Button type="submit" disabled={pending || photo.blocked}>{t(pending ? 'notes.saving' : 'notes.save')}</Button>
    </div>
  </form>;
}
