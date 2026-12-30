import { noteTargetKey, noteTargetKindLabels, noteCategoryLabels } from '@/domain/notes/notes';
import { useNotesList } from '@/features/notes/hooks/useNotesList';
import type { NoteListFilters, NotesGarden, NotesListRead, NoteScreen } from '@/features/notes/types/gardenNotes';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { LazyPhoto } from '@/shared/photos/LazyPhoto';
import { Button } from '@/shared/ui/Button';
import { subduedText } from '@/shared/ui/classNames';
import { StatusText } from '@/shared/ui/StatusText';
import { formatDay } from '@/shared/units/days';

type Props = {
  garden: NotesGarden;
  filters: NoteListFilters;
  onAction: (screen: NoteScreen) => void;
  /** The reads of the notes the screen asked for. */
  asked: NotesListRead;
};

/** One list of the notes: each note with its place, its day and what can be done with it. */
export function NotesFeed({ garden, filters, onAction, asked }: Props) {
  const { t, locale } = useI18n();
  const phoneLayout = usePhoneLayout();
  const { id: gardenId, targets, locationsUnavailable } = garden;
  const { notes: items, hasMore, loading, error, more } = useNotesList(gardenId, filters, asked);

  const currentTargets = new Map(targets.map((item) => [noteTargetKey(item), item]));
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {items.map((note) => {
        const current = currentTargets.get(noteTargetKey(note.target));
        const location = current ?? note.target;
        const kind = t(noteTargetKindLabels[location.kind]);
        const place = 'label' in location ? `${kind} · ${location.label}` : kind;
        const date = formatDay(note.observedOn, locale);
        return (
          <article
            key={note.id}
            className="space-y-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-700 dark:bg-stone-900"
          >
            <p className="text-sm font-semibold break-words">
              {place}
              {!locationsUnavailable && !current && 'label' in location && ` · ${t('notes.removed')}`}
            </p>
            <p className={`text-sm ${subduedText}`}>
              <time dateTime={note.observedOn}>{date}</time>
              {note.category && ` · ${t(noteCategoryLabels[note.category])}`}
            </p>
            <p className="break-words whitespace-pre-wrap">{note.body}</p>
            <LazyPhoto path={note.photoPath} lazy={phoneLayout} />
            <div className="grid grid-cols-2 gap-2 sm:max-w-xs">
              <Button
                type="button"
                variant="secondary"
                aria-label={t('notes.editNamed', { place, date })}
                onClick={() => onAction({ kind: 'edit', note })}
              >
                {t('notes.edit')}
              </Button>
              <Button
                type="button"
                variant="secondary"
                aria-label={t('notes.deleteNamed', { place, date })}
                onClick={() => onAction({ kind: 'delete', note })}
              >
                {t('notes.delete')}
              </Button>
            </div>
          </article>
        );
      })}
      {loading && <StatusText>{t('notes.loading')}</StatusText>}
      {!loading && !error && !items.length && <p className="text-sm">{t('notes.empty')}</p>}
      {error && <StatusText alert>{t(error)}</StatusText>}
      {!loading && (hasMore || error) && (
        <Button type="button" variant="secondary" onClick={more}>
          {t(error ? 'notes.refresh' : 'notes.loadMore')}
        </Button>
      )}
    </div>
  );
}
