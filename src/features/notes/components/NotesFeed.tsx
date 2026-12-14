import { useState, useRef, useEffect } from 'react';

import type { NoteCategory, Note, NoteTarget, NoteTargetKind } from '@/domain/notes/noteModel';
import { targetKey, noteTargetKindLabels, noteCategoryLabels } from '@/domain/notes/noteModel';
import { parseDay } from '@/domain/records/gardenHistory';
import { listNotes, noteError } from '@/features/notes/api/noteRepository';
import { useChanged } from '@/shared/hooks/useChanged';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { subduedText, paleErrorText } from '@/shared/ui/classNames';

import { NotePhoto } from './NotePhoto';

export type CategoryFilter = NoteCategory | 'uncategorized' | '';

export type Screen = { kind: 'new'; direct?: boolean } | { kind: 'edit' | 'delete'; note: Note };

export function NotesFeed({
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
  if (useChanged([revision])) {
    setError(undefined);
    setRequest({});
  }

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
