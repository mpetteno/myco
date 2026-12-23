import { useState } from 'react';

import type { CropEditorSave } from '@/features/catalogue/plants/hooks/useCropEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { subduedText } from '@/shared/ui/classNames';
import { ConfirmSheet } from '@/shared/ui/ConfirmSheet';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { StatusText } from '@/shared/ui/StatusText';

type Props = {
  /** The entry's name in the reader's language. */
  name: string;
  save: CropEditorSave;
  dirty: boolean;
  photoBlocked: boolean;
  onDiscard: () => void;
};

/** The state of the page, Save all, and Discard changes, which asks first. */
export function CropEditorFooter({ name, save, dirty, photoBlocked, onDiscard }: Props) {
  const { t } = useI18n();
  const [discarding, setDiscarding] = useState(false);
  const { pending, unread, error, message } = save;
  return (
    <div className="sticky bottom-0 z-10 -mx-1 space-y-2 rounded-xl border border-stone-200 bg-white p-3 shadow-lg dark:border-stone-700 dark:bg-stone-900">
      {unread && !pending && (
        <Button type="button" variant="secondary" onClick={save.reload}>
          {t('catalogue.refreshSaved')}
        </Button>
      )}
      {error && <ErrorText role="alert">{error}</ErrorText>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StatusText>
          {pending ? t('catalogue.savingAll') : message || (dirty ? t('catalogue.unsaved') : t('catalogue.noChanges'))}
        </StatusText>
        <div className="flex gap-2">
          {dirty && (
            <Button
              type="button"
              variant="link"
              disabled={pending || unread}
              className={subduedText}
              onClick={() => setDiscarding(true)}
            >
              {t('catalogue.discardChanges')}
            </Button>
          )}
          <div className="w-36">
            <Button
              type="submit"
              disabled={!dirty || unread || photoBlocked}
              busy={pending}
              busyLabel={t('common.saving')}
            >
              {t('catalogue.saveAll')}
            </Button>
          </div>
        </div>
      </div>
      {discarding && (
        <ConfirmSheet
          title={t('catalogue.discardTitle', { name })}
          actionLabel={t('catalogue.discardChanges')}
          cancelLabel={t('catalogue.keepEditing')}
          onConfirm={async () => {
            onDiscard();
            setDiscarding(false);
          }}
          onCancel={() => setDiscarding(false)}
        >
          <Hint size="sm">{t('catalogue.discardHelp')}</Hint>
        </ConfirmSheet>
      )}
    </div>
  );
}
