import { useEffect, useRef, useState } from 'react';

import { CalendarSyncFilters } from '@/features/calendar/components/CalendarSyncFilters';
import { CalendarSyncLink } from '@/features/calendar/components/CalendarSyncLink';
import { useCalendarSubscription } from '@/features/calendar/hooks/useCalendarSubscription';
import type { AskedFeedChange, FeedChange } from '@/features/calendar/types/calendarFeed';
import { errorText } from '@/shared/errors/dataError';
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
  const { subscription, link, pending, failure } = sync;
  const [notice, setNotice] = useState<'calendarSync.saved' | 'calendarSync.copied'>();
  const [showLink, setShowLink] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<AskedFeedChange>();
  const linkField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (showLink) {
      linkField.current?.focus();
      linkField.current?.select();
    }
  }, [showLink]);

  // Rejects when the request failed: the dialog that asked shows why.
  async function change(action: FeedChange) {
    setNotice(undefined);
    setShowLink(false);
    await sync.request(action, () => {
      setConfirm(undefined);
      setNotice(action === 'save' ? 'calendarSync.saved' : undefined);
    });
  }

  async function saveFilters() {
    setSaving(true);
    // The sheet's own line says that a save failed.
    await change('save').catch(() => undefined);
    setSaving(false);
  }

  async function copyLink() {
    // Written again by a second copy, so it is announced again.
    setNotice(undefined);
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
        full
      >
        <div className="space-y-4 pb-4 text-sm">
          {failure && (
            <div className="space-y-2" role="alert">
              <p>{errorText(failure, t)}</p>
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
                onToggleStatus={sync.toggleStatus}
                onToggleType={sync.toggleType}
                onToggleAllTypes={sync.toggleAllTypes}
                locked={pending}
                saving={saving}
                subscribed={!!subscription}
                onSave={() => void saveFilters()}
              />
              <StatusText>{notice && t(notice)}</StatusText>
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
