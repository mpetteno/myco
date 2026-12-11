import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { TranslationKey } from '../../shared/i18n/i18n';
import { Button } from '../../shared/ui/Button';
import { SelectField } from '../../shared/ui/SelectField';
import { PageHeader } from '../../shared/ui/PageHeader';
import { NoteLocationField } from './NoteLocationField';
import { parseDay } from '../history/gardenHistory';
import { noteCategories, noteTargetKinds, targetKey, wholeGarden } from './noteModel';
import type { Note, NoteCategory, NoteTarget, NoteTargetKind } from './noteModel';
import { NoteForm } from './NoteForm';
import { NotePhoto } from './NotePhoto';
import { deleteNote, listNotes, noteError } from './noteRepository';

type CategoryFilter = NoteCategory | 'uncategorized' | '';
type Screen = { kind: 'new'; direct?: boolean } | { kind: 'edit' | 'delete'; note: Note };

function NotesFeed({ gardenId, targets, target, kind, category, onAction }: {
  gardenId: string; targets: NoteTarget[]; target?: NoteTarget; kind: NoteTargetKind | '';
  category: CategoryFilter; onAction: (screen: Screen) => void;
}) {
  const { t, locale } = useI18n();
  const [items, setItems] = useState<Note[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<TranslationKey>();
  const [request, setRequest] = useState<{ before?: Note } | null>({});
  const loading = request !== null;
  useEffect(() => {
    if (!request) return;
    let active = true;
    void listNotes(gardenId, { target, kind, category }, request.before).then(result => {
      if (!active) return;
      setItems(previous => request.before ? [...previous, ...result.notes] : result.notes);
      setHasMore(result.hasMore);
      setRequest(null);
    }, problem => {
      if (!active) return;
      setError(noteError(problem, 'notes.loadFailed'));
      setRequest(null);
    });
    return () => { active = false; };
  }, [gardenId, target, kind, category, request]);

  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
  const currentTargets = new Map(targets.map(item => [targetKey(item), item]));
  return <div className="grid items-start gap-4 lg:grid-cols-2">
    {items.map(note => {
      const current = currentTargets.get(targetKey(note.target));
      const location = current ?? note.target;
      const date = parseDay(note.date);
      return <article key={note.id} className="space-y-3 rounded-xl border border-stone-200 bg-white p-4 dark:bg-stone-900 dark:border-stone-700">
        <p className="text-sm font-semibold break-words">
          {!('label' in location) ? t(`notes.${location.kind}`) : `${t(`notes.${location.kind}`)} · ${location.label}`}
          {!current && 'label' in location && ` · ${t('notes.removed')}`}
        </p>
        <p className="text-sm text-stone-600 dark:text-stone-300"><time dateTime={note.date}>{date ? dateFormat.format(date) : note.date}</time>
          {note.category && ` · ${t(`notes.${note.category}`)}`}
        </p>
        <p className="whitespace-pre-wrap break-words">{note.body}</p>
        <NotePhoto path={note.imagePath} />
        <div className="grid grid-cols-2 gap-2 sm:max-w-xs">
          <Button type="button" variant="secondary" onClick={() => onAction({ kind: 'edit', note })}>{t('notes.edit')}</Button>
          <Button type="button" variant="secondary" onClick={() => onAction({ kind: 'delete', note })}>{t('notes.delete')}</Button>
        </div>
      </article>;
    })}
    {loading && <p role="status" className="text-sm">{t('notes.loading')}</p>}
    {!loading && !error && !items.length && <p className="text-sm">{t('notes.empty')}</p>}
    {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{t(error)}</p>}
    {!loading && (hasMore || error) && <Button type="button" variant="secondary" onClick={() => {
      setError(undefined);
      setRequest({ before: items.at(-1) });
    }}>{t(error ? 'notes.refresh' : 'notes.loadMore')}</Button>}
  </div>;
}

export function GardenNotes({ gardenId, gardenName, targets, target, defaultTarget, startInForm, onClose }: {
  gardenId: string; gardenName: string; targets: NoteTarget[]; target?: NoteTarget; defaultTarget?: NoteTarget; startInForm?: boolean; onClose: () => void;
}) {
  const { t } = useI18n();
  const heading = useRef<HTMLHeadingElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const [location, setLocation] = useState<NoteTarget>();
  const [kind, setKind] = useState<NoteTargetKind | ''>('');
  const [category, setCategory] = useState<CategoryFilter>('');
  const [screen, setScreen] = useState<Screen | undefined>(() => startInForm ? { kind: 'new', direct: true } : undefined);
  const [pending, setPending] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<TranslationKey>();
  const [refresh, setRefresh] = useState(0);
  const note = screen && 'note' in screen ? screen.note : undefined;
  const original = note?.target ?? location ?? defaultTarget ?? target ?? wholeGarden;
  const initialTarget = targets.find(option => targetKey(option) === targetKey(original)) ?? original;

  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [screen]);

  function showFeed() {
    setScreen(undefined);
    setDirty(false);
    setError(undefined);
  }

  const direct = screen?.kind === 'new' && screen.direct;

  function goBack() {
    if (pending || (dirty && !window.confirm(t('notes.discard')))) return;
    if (direct) onClose();
    else showFeed();
  }

  async function remove() {
    if (!note || pending) return;
    setPending(true);
    setError(undefined);
    try {
      await deleteNote(gardenId, note);
      showFeed();
    } catch (problem) {
      setError(noteError(problem, 'notes.deleteFailed'));
    } finally {
      setPending(false);
    }
  }

  const title = screen?.kind === 'new' ? 'notes.add' : screen?.kind === 'edit' ? 'notes.edit'
    : screen?.kind === 'delete' ? 'notes.delete' : 'notes.title';
  const subtitle = target ? `${gardenName} · ${'label' in target ? target.label : t(`notes.${target.kind}`)}` : gardenName;

  return <section data-notes-page className="flex min-h-0 flex-1 flex-col pt-[env(safe-area-inset-top)]">
    <PageHeader title={t(title)} headingRef={heading} subtitle={subtitle}
      back={{ label: t(screen && !direct ? 'notes.backToNotes' : 'editor.backGarden'), onClick: screen ? goBack : onClose, disabled: pending }}
      actions={!screen && <Button type="button" onClick={() => setScreen({ kind: 'new' })}>{t('notes.add')}</Button>} />
    <div ref={scroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-8">
      <div className="mx-auto w-full max-w-5xl">
        {screen?.kind === 'delete' ? <div className="max-w-md space-y-4">
          <p>{t('notes.confirmDelete')}</p>
          {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{t(error)}</p>}
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="secondary" disabled={pending} onClick={goBack}>{t('timeline.cancel')}</Button>
            <Button type="button" variant="danger" disabled={pending} onClick={() => void remove()}>{t('notes.delete')}</Button>
          </div>
        </div> : screen ? <NoteForm gardenId={gardenId} note={note} targets={targets} initialTarget={initialTarget}
          pending={pending} onPending={setPending} onDirty={() => setDirty(true)} onSaved={showFeed} onCancel={goBack} />
        : <div className="space-y-5">
          <div className="grid items-start gap-3 rounded-xl border border-stone-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-stone-700 dark:bg-stone-900">
            {!target && <>
              <NoteLocationField id="notes-location-filter" targets={targets} value={location} allowAll onChange={value => {
                setKind(''); setLocation(value);
              }} />
              <SelectField id="notes-target-filter" label={t('notes.targetType')} value={kind}
                onChange={event => { setLocation(undefined); setKind(event.target.value as NoteTargetKind | ''); }}>
                <option value="">{t('notes.allTargetTypes')}</option>
                {noteTargetKinds.map(value => <option key={value} value={value}>{t(`notes.${value}`)}</option>)}
              </SelectField>
            </>}
            <SelectField id="notes-category-filter" label={t('notes.category')} value={category}
              onChange={event => setCategory(event.target.value as CategoryFilter)}>
              <option value="">{t('notes.allCategories')}</option>
              <option value="uncategorized">{t('notes.uncategorized')}</option>
              {noteCategories.map(value => <option key={value} value={value}>{t(`notes.${value}`)}</option>)}
            </SelectField>
            <div className="sm:self-end">
              <Button type="button" variant="secondary" onClick={() => setRefresh(value => value + 1)}>{t('notes.refresh')}</Button>
            </div>
          </div>
          <NotesFeed key={`${location ? targetKey(location) : ''}:${kind}:${category}:${refresh}`}
            gardenId={gardenId} target={target ?? location} targets={targets} kind={kind} category={category} onAction={setScreen} />
        </div>}
      </div>
    </div>
  </section>;
}
