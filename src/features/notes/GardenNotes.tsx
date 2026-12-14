import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import {
  noteCategories,
  noteTargetKinds,
  targetKey,
  wholeGarden,
  noteTargetKindLabels,
  noteCategoryLabels,
} from '@/domain/notes/noteModel';
import type { Note, NoteCategory, NoteTarget, NoteTargetKind } from '@/domain/notes/noteModel';
import { parseDay } from '@/domain/records/gardenHistory';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { WorkspaceNav, useWorkspaceBeforeSignOut } from '@/shared/navigation/WorkspaceNavigation';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { Button } from '@/shared/ui/Button';
import { subduedText, paleErrorText } from '@/shared/ui/classNames';
import { FilterSheet } from '@/shared/ui/FilterSheet';
import { PageHeader } from '@/shared/ui/PageHeader';
import { SelectField } from '@/shared/ui/SelectField';
import { Sheet } from '@/shared/ui/Sheet';

import { NoteForm } from './NoteForm';
import { NoteLocationField } from './NoteLocationField';
import { NotePhoto } from './NotePhoto';
import { deleteNote, listNotes, noteError } from './noteRepository';
import { useNoteBrowserBack } from './useNoteBrowserBack';

type CategoryFilter = NoteCategory | 'uncategorized' | '';
type NoteFilters = { location?: NoteTarget; kind: NoteTargetKind | ''; category: CategoryFilter };
const emptyFilters: NoteFilters = { kind: '', category: '' };
type Screen = { kind: 'new'; direct?: boolean } | { kind: 'edit' | 'delete'; note: Note };

function NotesFeed({
  gardenId,
  targets,
  target,
  kind,
  category,
  onAction,
  phone,
  revision,
  locationsUnavailable,
}: {
  gardenId: string;
  targets: readonly NoteTarget[];
  target?: NoteTarget;
  kind: NoteTargetKind | '';
  category: CategoryFilter;
  onAction: (screen: Screen) => void;
  phone?: boolean;
  revision: string;
  locationsUnavailable?: boolean;
}) {
  const { t, locale } = useI18n();
  const [items, setItems] = useState<readonly Note[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<TranslationKey>();
  const [request, setRequest] = useState<{ before?: Note } | null>({});
  const previousRevision = useRef(revision);
  const itemCount = useRef(0);
  const loading = request !== null;
  useEffect(() => {
    if (!request) return;
    let active = true;
    async function read() {
      const filters = { target, kind, category };
      const loaded = await listNotes(gardenId, filters, request?.before);
      if (request?.before) return loaded;
      const count = itemCount.current;
      while (active && loaded.hasMore && loaded.notes.length > 0 && loaded.notes.length < count) {
        const page = await listNotes(gardenId, filters, loaded.notes.at(-1));
        if (!page.notes.length) break;
        loaded.notes.push(...page.notes);
        loaded.hasMore = page.hasMore;
      }
      return loaded;
    }
    void read().then(
      (result) => {
        if (!active) return;
        setItems((previous) => (request.before ? [...previous, ...result.notes] : result.notes));
        itemCount.current = (request.before ? itemCount.current : 0) + result.notes.length;
        setHasMore(result.hasMore);
        setRequest(null);
      },
      (problem) => {
        if (!active) return;
        setError(noteError(problem, 'notes.loadFailed'));
        setRequest(null);
      },
    );
    return () => {
      active = false;
    };
  }, [gardenId, target, kind, category, request]);
  useEffect(() => {
    if (previousRevision.current === revision) return;
    previousRevision.current = revision;
    setError(undefined);
    setRequest({});
  }, [revision]);

  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
  const currentTargets = new Map(targets.map((item) => [targetKey(item), item]));
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {items.map((note) => {
        const current = currentTargets.get(targetKey(note.target));
        const location = current ?? note.target;
        const date = parseDay(note.date);
        return (
          <article
            key={note.id}
            className="space-y-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-700 dark:bg-stone-900"
          >
            <p className="text-sm font-semibold break-words">
              {!('label' in location)
                ? t(noteTargetKindLabels[location.kind])
                : `${t(noteTargetKindLabels[location.kind])} · ${location.label}`}
              {!locationsUnavailable && !current && 'label' in location && ` · ${t('notes.removed')}`}
            </p>
            <p className={`text-sm ${subduedText}`}>
              <time dateTime={note.date}>{date ? dateFormat.format(date) : note.date}</time>
              {note.category && ` · ${t(noteCategoryLabels[note.category])}`}
            </p>
            <p className="break-words whitespace-pre-wrap">{note.body}</p>
            <NotePhoto path={note.imagePath} lazy={phone} />
            <div className="grid grid-cols-2 gap-2 sm:max-w-xs">
              <Button type="button" variant="secondary" onClick={() => onAction({ kind: 'edit', note })}>
                {t('notes.edit')}
              </Button>
              <Button type="button" variant="secondary" onClick={() => onAction({ kind: 'delete', note })}>
                {t('notes.delete')}
              </Button>
            </div>
          </article>
        );
      })}
      {loading && (
        <p role="status" className="text-sm">
          {t('notes.loading')}
        </p>
      )}
      {!loading && !error && !items.length && <p className="text-sm">{t('notes.empty')}</p>}
      {error && (
        <p role="alert" className={paleErrorText}>
          {t(error)}
        </p>
      )}
      {!loading && (hasMore || error) && (
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setError(undefined);
            setRequest({ before: items.at(-1) });
          }}
        >
          {t(error ? 'notes.refresh' : 'notes.loadMore')}
        </Button>
      )}
    </div>
  );
}

export function GardenNotes({
  gardenId,
  gardenName,
  targets,
  target,
  defaultTarget,
  startInForm,
  onClose,
  phone,
  embedded,
  active = true,
  onScreenChange,
  onSaved,
  onChange,
  revision = 0,
  locationsUnavailable,
  onRetryLocations,
  onChooseGardens,
  backLabel,
}: {
  gardenId: string;
  gardenName: string;
  targets: readonly NoteTarget[];
  target?: NoteTarget;
  defaultTarget?: NoteTarget;
  startInForm?: boolean;
  onClose: () => void;
  phone?: boolean;
  embedded?: boolean;
  active?: boolean;
  onScreenChange?: (open: boolean) => void;
  onSaved?: () => void;
  onChange?: () => void;
  revision?: number;
  locationsUnavailable?: boolean;
  onRetryLocations?: () => void;
  onChooseGardens?: () => void;
  backLabel?: string;
}) {
  const { t } = useI18n();
  const heading = useRef<HTMLHeadingElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement>(null);
  const [applied, setApplied] = useState(emptyFilters);
  const [staged, setStaged] = useState<NoteFilters>();
  const { location, kind, category } = applied;
  const fields = staged ?? applied;
  const updateFilters = (change: Partial<NoteFilters>) => {
    if (staged) setStaged({ ...staged, ...change });
    else setApplied((current) => ({ ...current, ...change }));
  };
  const filterCount = Number(!!location || !!kind) + Number(!!category);
  const [screen, setScreen] = useState<Screen | undefined>(() =>
    startInForm ? { kind: 'new', direct: true } : undefined,
  );
  const [pending, setPending] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<TranslationKey>();
  const [refresh, setRefresh] = useState(0);
  const [saved, setSaved] = useState(false);
  const note = screen && 'note' in screen ? screen.note : undefined;
  const original = note?.target ?? location ?? defaultTarget ?? target ?? wholeGarden;
  const initialTarget = targets.find((option) => targetKey(option) === targetKey(original)) ?? original;

  useLayoutEffect(() => {
    if (!phone && scroll.current) scroll.current.scrollTop = 0;
    if (!active) return;
    const origin = !screen && returnFocus.current;
    if (origin && origin.isConnected) origin.focus({ preventScroll: true });
    else heading.current?.focus({ preventScroll: true });
    if (!screen) returnFocus.current = null;
  }, [active, phone, screen]);

  const screenOpen = !!screen && (!phone || screen.kind !== 'delete');
  useLayoutEffect(() => onScreenChange?.(screenOpen), [onScreenChange, screenOpen]);

  function openScreen(next: Screen) {
    if (phone && document.activeElement instanceof HTMLElement) returnFocus.current = document.activeElement;
    setSaved(false);
    setScreen(next);
  }

  function showFeed() {
    setScreen(undefined);
    setDirty(false);
    setError(undefined);
  }

  const direct = screen?.kind === 'new' && screen.direct;

  function goBack() {
    if (pending || (dirty && !window.confirm(t('notes.discard')))) return false;
    if (direct) onClose();
    else showFeed();
    return true;
  }

  useNoteBrowserBack(!!phone && active && screenOpen, dirty, goBack);

  function noteSaved() {
    onChange?.();
    if (phone && direct && onSaved) {
      onSaved();
      return;
    }
    setSaved(!!phone);
    setRefresh((value) => value + 1);
    showFeed();
  }

  async function remove() {
    if (!note || pending) return;
    setPending(true);
    setError(undefined);
    try {
      await deleteNote(gardenId, note);
      onChange?.();
      setRefresh((value) => value + 1);
      showFeed();
    } catch (problem) {
      setError(noteError(problem, 'notes.deleteFailed'));
    } finally {
      setPending(false);
    }
  }

  useWorkspaceBeforeSignOut(async () =>
    active && screenOpen && (dirty || pending) ? t('translation.signoutDraft') : null,
  );

  const title =
    screen?.kind === 'new'
      ? 'notes.add'
      : screen?.kind === 'edit'
        ? 'notes.edit'
        : screen?.kind === 'delete'
          ? 'notes.delete'
          : 'notes.title';
  const subtitle = target
    ? `${gardenName} · ${'label' in target ? target.label : t(noteTargetKindLabels[target.kind])}`
    : gardenName;

  const header = (
    <PageHeader
      title={t(title)}
      headingRef={heading}
      subtitle={subtitle}
      back={{
        label: screen && !direct ? t('notes.backToNotes') : (backLabel ?? t('editor.backGarden')),
        onClick: screen ? goBack : onClose,
        disabled: pending,
      }}
      actions={
        phone ? (
          <>
            <ThemeToggle />
            <WorkspaceNav
              phoneMenu
              onChooseGardens={onChooseGardens}
              disabled={pending}
              beforeNavigate={screenOpen ? goBack : undefined}
            />
          </>
        ) : (
          !screen && (
            <Button type="button" onClick={() => openScreen({ kind: 'new' })}>
              {t('notes.add')}
            </Button>
          )
        )
      }
    />
  );
  const composer = screen && screen.kind !== 'delete' && (
    <NoteForm
      gardenId={gardenId}
      note={note}
      targets={targets}
      initialTarget={initialTarget}
      pending={pending}
      onPending={setPending}
      onDirty={() => setDirty(true)}
      onSaved={noteSaved}
      onCancel={goBack}
      phone={phone}
      locationsUnavailable={locationsUnavailable}
      onRetryLocations={onRetryLocations}
    />
  );
  const deletion = screen?.kind === 'delete' && (
    <div className="max-w-md space-y-4">
      <p>{t('notes.confirmDelete')}</p>
      {error && (
        <p role="alert" className={paleErrorText}>
          {t(error)}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" disabled={pending} onClick={goBack}>
          {t('timeline.cancel')}
        </Button>
        <Button type="button" variant="danger" disabled={pending} onClick={() => void remove()}>
          {t('notes.delete')}
        </Button>
      </div>
    </div>
  );
  const filters = (
    <div
      className={
        phone
          ? 'grid gap-4'
          : 'grid items-start gap-3 rounded-xl border border-stone-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-stone-700 dark:bg-stone-900'
      }
    >
      {!target && (
        <>
          <NoteLocationField
            id="notes-location-filter"
            targets={targets}
            value={fields.location}
            allowAll
            onChange={(value) => updateFilters({ location: value, kind: '' })}
          />
          <SelectField
            id="notes-target-filter"
            label={t('notes.targetType')}
            value={fields.kind}
            onChange={(event) =>
              updateFilters({ location: undefined, kind: event.target.value as NoteTargetKind | '' })
            }
          >
            <option value="">{t('notes.allTargetTypes')}</option>
            {noteTargetKinds.map((value) => (
              <option key={value} value={value}>
                {t(noteTargetKindLabels[value])}
              </option>
            ))}
          </SelectField>
        </>
      )}
      <SelectField
        id="notes-category-filter"
        label={t('notes.category')}
        value={fields.category}
        onChange={(event) => updateFilters({ category: event.target.value as CategoryFilter })}
      >
        <option value="">{t('notes.allCategories')}</option>
        <option value="uncategorized">{t('notes.uncategorized')}</option>
        {noteCategories.map((value) => (
          <option key={value} value={value}>
            {t(noteCategoryLabels[value])}
          </option>
        ))}
      </SelectField>
      {!phone && (
        <div className="sm:self-end">
          <Button type="button" variant="secondary" onClick={() => setRefresh((value) => value + 1)}>
            {t('notes.refresh')}
          </Button>
        </div>
      )}
    </div>
  );
  const feed = (
    <NotesFeed
      key={`${location ? targetKey(location) : ''}:${kind}:${category}`}
      gardenId={gardenId}
      target={target ?? location}
      targets={targets}
      kind={kind}
      category={category}
      onAction={openScreen}
      revision={`${revision}:${refresh}`}
      phone={phone}
      locationsUnavailable={locationsUnavailable}
    />
  );

  if (phone)
    return (
      <section
        data-notes-page
        className={`flex min-h-0 flex-1 flex-col ${!embedded || screen ? 'pt-[env(safe-area-inset-top)]' : ''} pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]`}
      >
        {(!embedded || screenOpen) && header}
        {composer}
        {deletion && (
          <Sheet title={t('notes.delete')} dismissible={!pending} onClose={goBack}>
            {deletion}
          </Sheet>
        )}
        {(!startInForm || !screen) && (
          <div
            ref={scroll}
            hidden={screenOpen}
            inert={screenOpen}
            className="phone-page-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain"
          >
            <div className="phone-content space-y-4">
              {!embedded && <p className={`text-sm break-words ${subduedText}`}>{subtitle}</p>}
              <Button type="button" onClick={() => openScreen({ kind: 'new' })}>
                {t('notes.add')}
              </Button>
              {saved && (
                <p role="status" className="text-sm">
                  {t('phone.noteSaved')}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  width="auto"
                  aria-haspopup="dialog"
                  onClick={() => setStaged(applied)}
                >
                  {filterCount ? t('phone.activeFilters', { count: filterCount }) : t('workspace.filters')}
                </Button>
                <Button type="button" variant="secondary" width="auto" onClick={() => setRefresh((value) => value + 1)}>
                  {t('notes.refresh')}
                </Button>
              </div>
              {feed}
            </div>
          </div>
        )}
        {staged && (
          <FilterSheet
            onClear={() => setStaged(emptyFilters)}
            onClose={() => setStaged(undefined)}
            onApply={() => {
              setApplied(staged);
              setStaged(undefined);
              if (scroll.current) scroll.current.scrollTop = 0;
            }}
          >
            {filters}
          </FilterSheet>
        )}
      </section>
    );

  return (
    <section data-notes-page className="flex min-h-0 flex-1 flex-col pt-[env(safe-area-inset-top)]">
      {header}
      <div
        ref={scroll}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-8"
      >
        <div className="mx-auto w-full max-w-5xl">
          {deletion || composer || (
            <div className="space-y-5">
              {filters}
              {feed}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
