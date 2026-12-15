import type { DraftPickerActions, DraftPickerView } from '@/features/drafts/types/draftPicker';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { DraftChooser } from './DraftChooser';

type Props = {
  view: DraftPickerView;
  userId: string;
  busy: boolean;
  selectionError?: string;
  actions: DraftPickerActions;
};

export function DraftPickerChoices({ view, userId, busy, selectionError, actions }: Props) {
  const { t } = useI18n();
  const { closed, hasClosedDrafts, chosen } = view;
  const { onNew, newLabel, onSetClosed } = actions;
  return (
    <>
      {selectionError && (
        <p role="alert" className="text-sm break-words text-red-700 dark:text-red-300">
          {selectionError}
        </p>
      )}
      {hasClosedDrafts && <DraftStatusToggle view={view} busy={busy} />}
      {view.shown.length > 0 ? (
        <DraftChooser view={view} userId={userId} busy={busy} actions={actions} />
      ) : (
        <p className="text-sm">{t(hasClosedDrafts ? 'workspace.noActiveDrafts' : 'workspace.noDrafts')}</p>
      )}
      {!closed && (
        <Button variant={view.options.length ? 'secondary' : 'primary'} disabled={busy} onClick={onNew}>
          {newLabel ?? t('workspace.newDraft')}
        </Button>
      )}
      {view.canClose && chosen && (
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => {
            view.showActive();
            onSetClosed(chosen, true);
          }}
        >
          {t('workspace.closeDraft')}
        </Button>
      )}
    </>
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
