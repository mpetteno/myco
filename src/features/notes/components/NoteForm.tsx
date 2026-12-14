import { useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { MAX_NOTE_LENGTH, noteCategories, noteTargetKindLabels, noteCategoryLabels } from '@/domain/notes/noteModel';
import type { Note, NoteCategory, NoteTarget } from '@/domain/notes/noteModel';
import { dayKey, parseDay } from '@/domain/records/gardenHistory';
import { downloadNoteImage, noteError, saveNote, stageNoteImage } from '@/features/notes/api/noteRepository';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { PhotoField } from '@/shared/photos/PhotoField';
import { usePhotoDraft } from '@/shared/photos/usePhotoDraft';
import { Button } from '@/shared/ui/Button';
import { paleErrorText } from '@/shared/ui/classNames';
import { SelectField } from '@/shared/ui/SelectField';
import { TextAreaField } from '@/shared/ui/TextAreaField';
import { TextField } from '@/shared/ui/TextField';

import { NoteLocationField } from './NoteLocationField';

export function NoteForm({
  gardenId,
  note,
  initialTarget,
  targets,
  pending,
  onPending,
  onDirty,
  onSaved,
  onCancel,
  phone,
  locationsUnavailable,
  onRetryLocations,
}: {
  gardenId: string;
  note?: Note;
  initialTarget: NoteTarget;
  targets: readonly NoteTarget[];
  pending: boolean;
  onPending: (pending: boolean) => void;
  onDirty: () => void;
  onSaved: () => void;
  onCancel: () => void;
  phone?: boolean;
  locationsUnavailable?: boolean;
  onRetryLocations?: () => void;
}) {
  const { t, locale } = useI18n();
  const today = dayKey();
  const [target, setTarget] = useState(initialTarget);
  const [date, setDate] = useState(note?.date ?? today);
  const [body, setBody] = useState(note?.body ?? '');
  const [category, setCategory] = useState<NoteCategory | ''>(note?.category ?? '');
  const photo = usePhotoDraft();
  const [error, setError] = useState<TranslationKey>();
  const [id] = useState(() => note?.id ?? crypto.randomUUID());
  const requestId = useRef<string>(undefined);
  const saving = useRef(false);
  function change() {
    onDirty();
    requestId.current = undefined;
    setError(undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current || pending || photo.blocked) return;
    const trimmed = body.trim();
    if (!trimmed) {
      setError('notes.bodyRequired');
      return;
    }
    if (!parseDay(date) || date > today) {
      setError('notes.invalidDate');
      return;
    }
    const token = (requestId.current ??= crypto.randomUUID());
    saving.current = true;
    onPending(true);
    setError(undefined);
    try {
      const photoPath = await photo.resolve((imageId, file) => stageNoteImage(gardenId, imageId, file));
      const path = photoPath === undefined ? (note?.imagePath ?? null) : photoPath;
      await saveNote(
        gardenId,
        { id, target, date, body: trimmed, category: category || null, imagePath: path },
        note?.revision ?? null,
        token,
      );
      onSaved();
    } catch (problem) {
      setError(noteError(problem, 'notes.saveFailed'));
    } finally {
      saving.current = false;
      onPending(false);
    }
  }

  const metadata = (
    <div className="space-y-4 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-700 dark:bg-stone-900">
      {locationsUnavailable && (
        <div className="space-y-2 text-sm">
          <p role="status">{t('phone.locationsUnavailable')}</p>
          <Button type="button" variant="secondary" disabled={pending} onClick={onRetryLocations}>
            {t('phone.refreshLocations')}
          </Button>
        </div>
      )}
      <NoteLocationField
        id="note-target"
        targets={targets}
        value={target}
        disabled={pending}
        onChange={(selected) => {
          if (selected) {
            change();
            setTarget(selected);
          }
        }}
      />
      <TextField
        id="note-date"
        label={t('notes.date')}
        type="date"
        required
        min="0001-01-01"
        max={today}
        value={date}
        disabled={pending}
        onChange={(event) => {
          change();
          setDate(event.target.value);
        }}
      />
      <SelectField
        id="note-category"
        label={t('notes.category')}
        value={category}
        disabled={pending}
        onChange={(event) => {
          change();
          setCategory(event.target.value as NoteCategory | '');
        }}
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
  const bodyField = (
    <TextAreaField
      id="note-body"
      label={t('notes.body')}
      value={body}
      required
      maxLength={MAX_NOTE_LENGTH}
      rows={phone ? 4 : 7}
      disabled={pending}
      onChange={(event) => {
        change();
        setBody(event.target.value);
      }}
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
      onChange={(value) => {
        change();
        photo.change(value);
      }}
    />
  );
  const message = error && (
    <p role="alert" className={paleErrorText}>
      {t(error)}
    </p>
  );
  const actions = (
    <div className="grid grid-cols-2 gap-2">
      <Button type="button" variant="secondary" disabled={pending} onClick={onCancel}>
        {t('timeline.cancel')}
      </Button>
      <Button type="submit" disabled={pending || photo.blocked}>
        {t(pending ? 'notes.saving' : 'notes.save')}
      </Button>
    </div>
  );
  const observed = phone ? parseDay(date) : null;
  if (phone)
    return (
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
          <div className="mx-auto max-w-xl space-y-4">
            {bodyField}
            <p className="text-sm break-words text-stone-700 dark:text-stone-300">
              {t('phone.observedOn', {
                location: 'label' in target ? target.label : t(noteTargetKindLabels[target.kind]),
                date: observed
                  ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(observed)
                  : date,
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
    <form onSubmit={submit} className="space-y-5">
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
