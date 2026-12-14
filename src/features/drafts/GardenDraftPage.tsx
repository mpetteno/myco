import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { formatDraftDate } from '@/domain/activities/gardenTimeline';
import type { GardenDraftSummary } from '@/domain/activities/gardenTimeline';
import type { GardenCorrection } from '@/features/actual-state/gardenInspection';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { subduedText } from '@/shared/ui/classNames';
import { FieldScope } from '@/shared/ui/FieldScope';
import { SelectField } from '@/shared/ui/SelectField';

type PickerProps = {
  userId: string;
  drafts: readonly GardenDraftSummary[];
  selectedId?: string;
  busy: boolean;
  loaded: boolean;
  listError: string;
  onRetryList: () => void;
  closableDraftIds: ReadonlySet<string>;
  form?: ReactNode;
  onChoose: (id: string) => void;
  onNew: () => void;
  newLabel?: string;
  selectionError?: string;
  onSetClosed: (draft: GardenDraftSummary, closed: boolean) => void;
};

type Props = PickerProps & {
  active: boolean;
  chooserOpen: boolean;
  header: ReactNode;
  correction?: GardenCorrection;
  editor: ReactNode;
  correctionEditor?: ReactNode;
};

function DraftPicker({
  userId,
  drafts,
  busy,
  loaded,
  listError,
  onRetryList,
  closableDraftIds,
  form,
  newLabel,
  selectionError,
  onChoose,
  onNew,
  onSetClosed,
}: PickerProps) {
  const { t, locale } = useI18n();
  const [activeAuthor, setActiveAuthor] = useState(userId);
  const [closedAuthor, setClosedAuthor] = useState('all');
  const [choice, setChoice] = useState<string>();
  const [showClosed, setShowClosed] = useState(false);
  function authorLabel(draft: GardenDraftSummary) {
    if (draft.createdBy === userId) return t('workspace.you');
    if (!draft.createdBy) return t('workspace.unknownCreator');
    return draft.creatorLabel || t('workspace.collaborator', { id: draft.createdBy.slice(-6) });
  }
  const hasClosedDrafts = drafts.some((draft) => draft.closedAt);
  const closed = hasClosedDrafts && showClosed;
  const author = closed ? closedAuthor : activeAuthor;
  const setAuthor = closed ? setClosedAuthor : setActiveAuthor;
  const shown = drafts.filter((draft) => Boolean(draft.closedAt) === closed);
  const creators = new Map(shown.map((draft) => [draft.createdBy ?? '', authorLabel(draft)]));
  const options = shown
    .filter((draft) => author === 'all' || (draft.createdBy ?? '') === author)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id));
  const defaultDraft = author === userId || closed ? options[0] : undefined;
  const chosen = options.find((draft) => draft.id === choice) ?? defaultDraft;
  const canClose = !closed && !!chosen && closableDraftIds.has(chosen.id);

  return (
    <section className="mx-auto max-w-xl space-y-4" aria-labelledby="garden-draft-heading">
      <h2 id="garden-draft-heading" tabIndex={-1} className="text-lg font-semibold focus:outline-none">
        {t('workspace.chooseDraft')}
      </h2>
      {!form && listError && (
        <div className="space-y-2">
          <p role="alert" className="text-sm break-words text-red-700 dark:text-red-300">
            {listError}
          </p>
          <Button width="auto" variant="secondary" disabled={busy} onClick={onRetryList}>
            {t('translation.retry')}
          </Button>
        </div>
      )}
      {form ??
        (loaded ? (
          <>
            {selectionError && (
              <p role="alert" className="text-sm break-words text-red-700 dark:text-red-300">
                {selectionError}
              </p>
            )}
            {hasClosedDrafts && (
              <div role="group" aria-label={t('workspace.draftStatus')} className="grid grid-cols-2 gap-2">
                <Button
                  variant="secondary"
                  aria-pressed={!closed}
                  disabled={busy}
                  onClick={() => {
                    setShowClosed(false);
                    setChoice(undefined);
                  }}
                >
                  {t('workspace.activeDrafts')}
                </Button>
                <Button
                  variant="secondary"
                  aria-pressed={closed}
                  disabled={busy}
                  onClick={() => {
                    setShowClosed(true);
                    setChoice(undefined);
                  }}
                >
                  {t('workspace.closedDrafts')}
                </Button>
              </div>
            )}
            {shown.length > 0 ? (
              <div className="space-y-4 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
                <SelectField
                  id="garden-draft-author"
                  label={t('workspace.createdBy')}
                  disabled={busy}
                  value={author}
                  onChange={(event) => {
                    setAuthor(event.target.value);
                    setChoice(undefined);
                  }}
                >
                  <option value={userId}>{t('workspace.you')}</option>
                  <option value="all">{t('workspace.allCreators')}</option>
                  {[...creators.entries()]
                    .filter(([id]) => id !== userId)
                    .sort(([, first], [, second]) => first.localeCompare(second, locale))
                    .map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                </SelectField>
                {options.length ? (
                  <SelectField
                    id="garden-draft-choice"
                    label={t('workspace.draft')}
                    disabled={busy}
                    value={chosen?.id ?? ''}
                    onChange={(event) => setChoice(event.target.value)}
                  >
                    <option value="" disabled>
                      {t('workspace.chooseDraft')}
                    </option>
                    {options.map((draft) => (
                      <option key={draft.id} value={draft.id}>
                        {draft.title} · {authorLabel(draft)} · {formatDraftDate(draft.createdAt, locale)}
                      </option>
                    ))}
                  </SelectField>
                ) : (
                  <p className="text-sm">{t('workspace.noMatchingDrafts')}</p>
                )}
                {chosen && (
                  <p className={`text-sm break-words ${subduedText}`}>
                    {t('workspace.createdByName', {
                      name: authorLabel(chosen),
                      date: formatDraftDate(chosen.createdAt, locale),
                    })}
                  </p>
                )}
                {closed ? (
                  <Button
                    type="button"
                    disabled={busy || !chosen}
                    onClick={() => {
                      if (chosen) onSetClosed(chosen, false);
                    }}
                  >
                    {t('workspace.reopenDraft')}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    disabled={busy || !chosen}
                    onClick={() => {
                      if (chosen) onChoose(chosen.id);
                    }}
                  >
                    {t('workspace.returnDraft')}
                  </Button>
                )}
              </div>
            ) : (
              <p className="text-sm">{t(hasClosedDrafts ? 'workspace.noActiveDrafts' : 'workspace.noDrafts')}</p>
            )}
            {!closed && (
              <Button variant={options.length ? 'secondary' : 'primary'} disabled={busy} onClick={onNew}>
                {newLabel ?? t('workspace.newDraft')}
              </Button>
            )}
            {canClose && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setShowClosed(false);
                  onSetClosed(chosen, true);
                }}
              >
                {t('workspace.closeDraft')}
              </Button>
            )}
          </>
        ) : (
          !listError && <p role="status">{t('workspace.loadingDrafts')}</p>
        ))}
    </section>
  );
}

export function GardenDraftPage({
  active,
  chooserOpen,
  header,
  correction,
  editor,
  correctionEditor,
  selectedId,
  ...picker
}: Props) {
  const choosing = !correction && (chooserOpen || !selectedId);
  const hidden = choosing || !!correction;
  const screen = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!active) return;
    const target = choosing
      ? screen.current?.querySelector<HTMLElement>('#garden-draft-heading')
      : [...(screen.current?.querySelectorAll<HTMLElement>('[data-page-header] h1') ?? [])].find(
          (heading) => !heading.closest('[hidden], [inert]'),
        );
    target?.focus({ preventScroll: true });
  }, [active, choosing]);

  return (
    <section ref={screen} data-garden-page="drafts" className="flex h-full min-h-0 flex-col [--editor-height:100%]">
      {choosing && (
        <>
          {header}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <DraftPicker {...picker} />
          </div>
        </>
      )}
      <FieldScope prefix={hidden ? 'hidden-named-draft-' : ''}>
        <div hidden={hidden} inert={hidden} className="min-h-0 flex-1">
          {editor}
        </div>
      </FieldScope>
      {correction && <div className="min-h-0 flex-1">{correctionEditor}</div>}
    </section>
  );
}
