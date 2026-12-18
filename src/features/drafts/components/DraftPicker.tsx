import type { ReactNode } from 'react';

import { useDraftPickerView } from '@/features/drafts/hooks/useDraftPickerView';
import type { DraftList, DraftPickerActions, DraftPickerView } from '@/features/drafts/types/draftPicker';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';

import { DraftChooser } from './DraftChooser';

export type PickerProps = {
  userId: string;
  list: DraftList;
  busy: boolean;
  /** A form shown in place of the list, such as the one that names a new draft. */
  form?: ReactNode;
  selectionError?: string;
  actions: DraftPickerActions;
};

/** The garden's drafts to choose from, by status and author, and the buttons to start, close and reopen one. */
export function DraftPicker({ userId, list, busy, form, selectionError, actions }: PickerProps) {
  const { t } = useI18n();
  const view = useDraftPickerView(userId, list.drafts, list.closableIds);
  const { closed, hasClosedDrafts, chosen } = view;
  const choices = (
    <>
      {selectionError && <StatusText alert>{selectionError}</StatusText>}
      {hasClosedDrafts && <DraftStatusToggle view={view} busy={busy} />}
      {view.shown.length > 0 ? (
        <DraftChooser view={view} userId={userId} busy={busy} actions={actions} />
      ) : (
        <p className="text-sm">{t(hasClosedDrafts ? 'workspace.noActiveDrafts' : 'workspace.noDrafts')}</p>
      )}
      {!closed && (
        <Button variant={view.options.length ? 'secondary' : 'primary'} disabled={busy} onClick={actions.onNew}>
          {actions.newLabel ?? t('workspace.newDraft')}
        </Button>
      )}
      {view.canClose && chosen && (
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => {
            view.showActive();
            actions.onSetClosed(chosen, true);
          }}
        >
          {t('workspace.closeDraft')}
        </Button>
      )}
    </>
  );

  return (
    <section className="mx-auto max-w-xl space-y-4" aria-labelledby="garden-draft-heading">
      <h2 id="garden-draft-heading" tabIndex={-1} className="text-lg font-semibold focus:outline-none">
        {t('workspace.chooseDraft')}
      </h2>
      {!form && list.error && (
        <div className="space-y-2">
          <StatusText alert>{list.error}</StatusText>
          <Button width="auto" variant="secondary" disabled={busy} onClick={list.onRetry}>
            {t('translation.retry')}
          </Button>
        </div>
      )}
      {form ?? (list.loaded ? choices : !list.error && <StatusText>{t('workspace.loadingDrafts')}</StatusText>)}
    </section>
  );
}

// The two buttons that switch between the active and the closed drafts.
function DraftStatusToggle({ view, busy }: { view: DraftPickerView; busy: boolean }) {
  const { t } = useI18n();
  return (
    <div role="group" aria-label={t('workspace.draftStatus')} className="grid grid-cols-2 gap-2">
      <Button variant="secondary" aria-pressed={!view.closed} disabled={busy} onClick={() => view.viewDrafts(false)}>
        {t('workspace.activeDrafts')}
      </Button>
      <Button variant="secondary" aria-pressed={view.closed} disabled={busy} onClick={() => view.viewDrafts(true)}>
        {t('workspace.closedDrafts')}
      </Button>
    </div>
  );
}
