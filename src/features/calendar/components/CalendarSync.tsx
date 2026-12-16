import { useEffect, useRef, useState } from 'react';

import type { Action } from '@/features/calendar/api/calendarSyncRepository';
import { calendarFeedUrl } from '@/features/calendar/api/calendarSyncRepository';
import { CalendarSyncFilters } from '@/features/calendar/components/CalendarSyncFilters';
import { CalendarSyncLink } from '@/features/calendar/components/CalendarSyncLink';
import { useCalendarSubscription } from '@/features/calendar/hooks/useCalendarSubscription';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ConfirmSheet } from '@/shared/ui/ConfirmSheet';
import { Sheet } from '@/shared/ui/Sheet';
import { StatusText } from '@/shared/ui/StatusText';

export function CalendarSync({
  gardenId,
  gardenName,
  onClose,
}: {
  gardenId: string;
  gardenName: string;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const sync = useCalendarSubscription(gardenId);
  const { subscription, pending } = sync;
  const [notice, setNotice] = useState<'calendarSync.saved' | 'calendarSync.copied'>();
  const [showLink, setShowLink] = useState(false);
  const [confirm, setConfirm] = useState<'reset' | 'disable'>();
  const linkField = useRef<HTMLInputElement>(null);

  const link = subscription ? calendarFeedUrl(subscription.token) : '';

  useEffect(() => {
    if (showLink) {
      linkField.current?.focus();
      linkField.current?.select();
    }
  }, [showLink]);

  // Rejects when the request failed: the dialog that asked shows why.
  async function change(action: Exclude<Action, 'load'>) {
    setNotice(undefined);
    setShowLink(false);
    await sync.request(action, () => {
      setConfirm(undefined);
      setNotice(action === 'save' ? 'calendarSync.saved' : undefined);
    });
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setNotice('calendarSync.copied');
    } catch {
      setShowLink(true);
    }
  }

  return (
    <>
      <Sheet
        title={t('calendarSync.title')}
        onClose={onClose}
        dismissible={!pending || subscription === undefined}
        phone={{ full: true }}
      >
        <div className="space-y-4 pb-4 text-sm">
          {sync.error && (
            <div className="space-y-2" role="alert">
              <p>{t('calendarSync.error')}</p>
              <Button
                type="button"
                variant="secondary"
                disabled={pending}
                onClick={() => {
                  setConfirm(undefined);
                  setNotice(undefined);
                  setShowLink(false);
                  sync.reload();
                }}
              >
                {t('calendarSync.reload')}
              </Button>
            </div>
          )}
          {subscription === undefined && pending && <StatusText>{t('calendar.loading')}</StatusText>}
          {subscription !== undefined && (
            <>
              <p>{t('calendarSync.summary', { garden: gardenName })}</p>
              <p>{t('calendarSync.privacy')}</p>
              <CalendarSyncFilters
                filters={sync.filters}
                onFiltersChange={sync.setFilters}
                locked={pending}
                subscribed={!!subscription}
                // The sheet's own line says that a save failed.
                onSave={() => void change('save').catch(() => undefined)}
              />
              {notice && <StatusText>{t(notice)}</StatusText>}
              {subscription && (
                <CalendarSyncLink
                  link={link}
                  showLink={showLink}
                  linkField={linkField}
                  pending={pending}
                  onAsk={setConfirm}
                  onCopy={() => void copyLink()}
                />
              )}
            </>
          )}
        </div>
      </Sheet>
      {confirm && (
        <ConfirmSheet
          title={t(confirm === 'reset' ? 'calendarSync.reset' : 'calendarSync.disable')}
          actionLabel={t(confirm === 'reset' ? 'calendarSync.reset' : 'calendarSync.disable')}
          busyLabel={t(confirm === 'reset' ? 'calendarSync.resetting' : 'calendarSync.disabling')}
          onConfirm={() => change(confirm)}
          onCancel={() => setConfirm(undefined)}
        >
          <p>{t(confirm === 'reset' ? 'calendarSync.confirmReset' : 'calendarSync.confirmDisable')}</p>
        </ConfirmSheet>
      )}
    </>
  );
}
