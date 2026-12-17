import type { ReactNode } from 'react';

import { useDraftPickerView } from '@/features/drafts/hooks/useDraftPickerView';
import type { DraftList, DraftPickerActions } from '@/features/drafts/types/draftPicker';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';

import { DraftPickerChoices } from './DraftPickerChoices';

export type PickerProps = {
  userId: string;
  list: DraftList;
  busy: boolean;
  /** A form shown in place of the list, such as the one that names a new draft. */
  form?: ReactNode;
  selectionError?: string;
  actions: DraftPickerActions;
};

export function DraftPicker({ userId, list, busy, form, selectionError, actions }: PickerProps) {
  const { t } = useI18n();
  const view = useDraftPickerView(userId, list.drafts, list.closableIds);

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
      {form ??
        (list.loaded ? (
          <DraftPickerChoices
            view={view}
            userId={userId}
            busy={busy}
            selectionError={selectionError}
            actions={actions}
          />
        ) : (
          !list.error && <StatusText>{t('workspace.loadingDrafts')}</StatusText>
        ))}
    </section>
  );
}
