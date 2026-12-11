import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { TranslationKey } from '../../shared/i18n/i18n';
import { Button } from '../../shared/ui/Button';
import { SelectField } from '../../shared/ui/SelectField';
import { TextAreaField } from '../../shared/ui/TextAreaField';
import { TextField } from '../../shared/ui/TextField';
import { dayKey, parseDay } from '../history/gardenHistory';
import { imageTypes, maxImageBytes, maxNoteLength, noteCategories, targetKey } from './noteModel';
import type { Note, NoteCategory, NoteTarget } from './noteModel';
import { prepareNotePhoto } from './prepareNotePhoto';
import { NotePhoto } from './NotePhoto';
import { noteError, saveNote, stageNoteImage } from './noteRepository';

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
  const [image, setImage] = useState<{ file: File; id: string }>();
  const prepared = useRef<{ id: string; file: File }>(undefined);
  const [imagePath, setImagePath] = useState(note?.imagePath ?? null);
  const [error, setError] = useState<TranslationKey>();
  const [imageError, setImageError] = useState(false);
  const [id] = useState(() => note?.id ?? crypto.randomUUID());
  const requestId = useRef<string>(undefined);
  const removed = !targets.some(option => targetKey(option) === targetKey(target));
  const options = removed ? [...targets, target] : targets;

  function change() {
    onDirty();
    requestId.current = undefined;
    setError(undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || imageError) return;
    const trimmed = body.trim();
    if (!trimmed) { setError('notes.bodyRequired'); return; }
    if (!parseDay(date) || date > today) { setError('notes.invalidDate'); return; }
    const token = requestId.current ??= crypto.randomUUID();
    onPending(true);
    setError(undefined);
    try {
      let path = imagePath;
      if (image) {
        if (prepared.current?.id !== image.id) {
          try {
            prepared.current = { id: image.id, file: await prepareNotePhoto(image.file) };
          } catch {
            setError('notes.imagePreparationFailed');
            return;
          }
        }
        path = await stageNoteImage(gardenId, image.id, prepared.current.file);
      }
      await saveNote(gardenId, { id, target, date, body: trimmed, category: category || null, imagePath: path }, note?.revision ?? null, token);
      onSaved();
    } catch (problem) {
      setError(noteError(problem, 'notes.saveFailed'));
    } finally {
      onPending(false);
    }
  }

  return <form onSubmit={submit} className="space-y-4">
    <SelectField id="note-target" label={t('notes.target')} disabled={pending} value={targetKey(target)} onChange={event => {
      const selected = options.find(option => targetKey(option) === event.target.value);
      if (selected) { change(); setTarget(selected); }
    }}>
      {options.map(option => <option key={targetKey(option)} value={targetKey(option)}>
        {!('label' in option) ? t(`notes.${option.kind}`) : `${t(`notes.${option.kind}`)} · ${option.label}`}
        {removed && option === target ? ` (${t('notes.removed')})` : ''}
      </option>)}
    </SelectField>
    <TextField id="note-date" label={t('notes.date')} type="date" required min="0001-01-01" max={today}
      value={date} disabled={pending} onChange={event => { change(); setDate(event.target.value); }} />
    <SelectField id="note-category" label={t('notes.category')} value={category} disabled={pending}
      onChange={event => { change(); setCategory(event.target.value as NoteCategory | ''); }}>
      <option value="">{t('notes.uncategorized')}</option>
      {noteCategories.map(value => <option key={value} value={value}>{t(`notes.${value}`)}</option>)}
    </SelectField>
    <TextAreaField id="note-body" label={t('notes.body')} value={body} required maxLength={maxNoteLength}
      disabled={pending} onChange={event => { change(); setBody(event.target.value); }} />
    <div className="space-y-2">
      <TextField id="note-image" label={t('notes.image')} type="file" accept={imageTypes.join(',')}
        disabled={pending} aria-describedby="note-image-help" aria-invalid={imageError} onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          if (!imageTypes.includes(file.type) || !file.size || file.size > maxImageBytes) {
            setImageError(true);
            return;
          }
          change();
          setImageError(false);
          prepared.current = undefined;
          setImage({ file, id: crypto.randomUUID() });
        }} />
      <p id="note-image-help" role={imageError ? 'alert' : undefined} className={imageError ? 'text-sm text-red-700 dark:text-red-300' : 'text-sm'}>{t('notes.imageHelp')}</p>
      <NotePhoto path={imagePath} file={image?.file} />
      {(image || imagePath || imageError) && <Button type="button" variant="secondary" disabled={pending} onClick={() => {
        change();
        if (!imageError) {
          prepared.current = undefined;
          setImage(undefined);
          setImagePath(null);
        }
        setImageError(false);
      }}>{t(imageError ? 'notes.clearInvalidImage' : 'notes.removeImage')}</Button>}
    </div>
    {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{t(error)}</p>}
    <div className="grid grid-cols-2 gap-2">
      <Button type="submit" disabled={pending || imageError}>{t(pending ? 'notes.saving' : 'notes.save')}</Button>
      <Button type="button" variant="secondary" disabled={pending} onClick={onCancel}>{t('timeline.cancel')}</Button>
    </div>
  </form>;
}
