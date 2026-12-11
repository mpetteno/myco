import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { TranslationKey } from '../../shared/i18n/i18n';
import { Button } from '../../shared/ui/Button';
import { SelectField } from '../../shared/ui/SelectField';
import { TextAreaField } from '../../shared/ui/TextAreaField';
import { TextField } from '../../shared/ui/TextField';
import { dayKey, parseDay } from '../history/gardenHistory';
import { imageTypes, maxImageBytes, maxNoteLength, noteCategories } from './noteModel';
import type { Note, NoteCategory, NoteTarget } from './noteModel';
import { prepareNotePhoto } from './prepareNotePhoto';
import { NoteLocationField } from './NoteLocationField';
import { NoteCamera } from './NoteCamera';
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
  const [cameraOpen, setCameraOpen] = useState(false);
  const libraryInput = useRef<HTMLInputElement>(null);
  const captureInput = useRef<HTMLInputElement>(null);
  const imageHelp = useId();
  const [id] = useState(() => note?.id ?? crypto.randomUUID());
  const requestId = useRef<string>(undefined);
  function change() {
    onDirty();
    requestId.current = undefined;
    setError(undefined);
  }

  function setPhoto(file: File) {
    setCameraOpen(false);
    if (!imageTypes.includes(file.type) || !file.size || file.size > maxImageBytes) {
      setImageError(true);
      return;
    }
    change();
    setImageError(false);
    prepared.current = undefined;
    setImage({ file, id: crypto.randomUUID() });
  }

  function pickPhoto(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (file) setPhoto(file);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || imageError || cameraOpen) return;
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
        <fieldset className="min-w-0 space-y-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-700 dark:bg-stone-900">
          <legend className="px-1 text-sm font-medium">{t('notes.image')}</legend>
          <input ref={libraryInput} hidden aria-label={t('notes.choosePhoto')} type="file" accept={imageTypes.join(',')}
            disabled={pending} onChange={event => pickPhoto(event.currentTarget)} />
          <input ref={captureInput} hidden aria-label={t('notes.takePhoto')} type="file" accept="image/*" capture="environment"
            disabled={pending} onChange={event => pickPhoto(event.currentTarget)} />
          {cameraOpen ? <NoteCamera onPhoto={setPhoto} onClose={() => setCameraOpen(false)} /> : <>
            <NotePhoto path={imagePath} file={image?.file} />
            <p id={imageHelp} role={imageError ? 'alert' : undefined}
              className={imageError ? 'text-sm text-red-700 dark:text-red-300' : 'text-sm text-stone-600 dark:text-stone-300'}>{t('notes.imageHelp')}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button type="button" variant="secondary" disabled={pending} aria-describedby={imageHelp} onClick={() => {
                if (typeof navigator.mediaDevices?.getUserMedia === 'function') setCameraOpen(true);
                else captureInput.current?.click();
              }}>{t('notes.takePhoto')}</Button>
              <Button type="button" variant="secondary" disabled={pending} aria-describedby={imageHelp}
                onClick={() => libraryInput.current?.click()}>{t('notes.choosePhoto')}</Button>
            </div>
            {(image || imagePath || imageError) && <div className="sm:w-fit">
              <Button type="button" variant="secondary" disabled={pending} onClick={() => {
                change();
                if (!imageError) {
                  prepared.current = undefined;
                  setImage(undefined);
                  setImagePath(null);
                }
                setImageError(false);
              }}>{t(imageError ? 'notes.clearInvalidImage' : 'notes.removeImage')}</Button>
            </div>}
          </>}
        </fieldset>
      </div>
    </div>
    {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{t(error)}</p>}
    <div className="grid grid-cols-2 gap-2 border-t border-stone-200 pt-4 sm:ms-auto sm:max-w-sm dark:border-stone-700">
      <Button type="button" variant="secondary" disabled={pending} onClick={onCancel}>{t('timeline.cancel')}</Button>
      <Button type="submit" disabled={pending || imageError || cameraOpen}>{t(pending ? 'notes.saving' : 'notes.save')}</Button>
    </div>
  </form>;
}
