import type { RefObject } from 'react';

import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Confirmation = 'reset' | 'disable';

type Props = {
  link: string;
  /** Shows the link in a field when copying it failed. */
  showLink: boolean;
  linkField: RefObject<HTMLInputElement | null>;
  pending: boolean;
  confirm: Confirmation | undefined;
  onConfirm: (confirm: Confirmation | undefined) => void;
  onCopy: () => void;
  onChange: (action: Confirmation) => void;
};

export function CalendarSyncLink({ link, showLink, linkField, pending, confirm, onConfirm, onCopy, onChange }: Props) {
  const { t } = useI18n();
  return (
    <>
      <Button type="button" variant="secondary" disabled={pending || !!confirm} onClick={onCopy}>
        {t('calendarSync.copy')}
      </Button>
      {showLink && (
        <input
          ref={linkField}
          aria-label={t('calendarSync.copy')}
          value={link}
          readOnly
          className="w-full rounded-lg border border-stone-400 bg-transparent p-2"
        />
      )}
      <div className="space-y-2">
        <p>{t('calendarSync.google')}</p>
        <p>{t('calendarSync.apple')}</p>
      </div>
      {confirm ? (
        <div className="space-y-2">
          <p>{t(confirm === 'reset' ? 'calendarSync.confirmReset' : 'calendarSync.confirmDisable')}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="secondary" disabled={pending} onClick={() => onConfirm(undefined)}>
              {t('editor.cancel')}
            </Button>
            <Button type="button" variant="danger" disabled={pending} onClick={() => onChange(confirm)}>
              {t(confirm === 'reset' ? 'calendarSync.reset' : 'calendarSync.disable')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="secondary" disabled={pending} onClick={() => onConfirm('reset')}>
            {t('calendarSync.reset')}
          </Button>
          <Button type="button" variant="secondary" disabled={pending} onClick={() => onConfirm('disable')}>
            {t('calendarSync.disable')}
          </Button>
        </div>
      )}
    </>
  );
}
