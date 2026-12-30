import type { RefObject } from 'react';

import type { AskedFeedChange } from '@/features/calendar/types/calendarFeed';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = {
  link: string;
  /** Shows the link in a field when copying it failed. */
  showLink: boolean;
  linkField: RefObject<HTMLInputElement | null>;
  pending: boolean;
  /** Asks before the link is reset or the feed is turned off. */
  onAsk: (action: AskedFeedChange) => void;
  onCopy: () => void;
};

export function CalendarSyncLink({ link, showLink, linkField, pending, onAsk, onCopy }: Props) {
  const { t } = useI18n();
  return (
    <>
      <Button type="button" variant="secondary" disabled={pending} onClick={onCopy}>
        {t('calendarSync.copy')}
      </Button>
      {showLink && (
        <input
          ref={linkField}
          aria-label={t('calendarSync.link')}
          value={link}
          readOnly
          className="w-full rounded-lg border border-stone-400 bg-transparent p-2"
        />
      )}
      <div className="space-y-2">
        <p>{t('calendarSync.google')}</p>
        <p>{t('calendarSync.apple')}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" disabled={pending} onClick={() => onAsk('reset')}>
          {t('calendarSync.reset')}
        </Button>
        <Button type="button" variant="secondary" disabled={pending} onClick={() => onAsk('disable')}>
          {t('calendarSync.disable')}
        </Button>
      </div>
    </>
  );
}
