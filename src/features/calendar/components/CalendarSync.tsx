import { useEffect, useRef, useState } from 'react';

import { activityTypes, activityTypeLabels, workStatusLabels, calendarStatuses } from '@/domain/activities/workModel';
import { calendarFeedUrl, subscriptionRequest } from '@/features/calendar/api/calendarSyncRepository';
import type { Action, Filters, Subscription } from '@/features/calendar/api/calendarSyncRepository';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';

const defaults: Filters = { statuses: ['planned'], activityTypes: [...activityTypes] };

function toggle<T>(values: readonly T[], item: T) {
  return values.includes(item) ? values.filter((value) => value !== item) : [...values, item];
}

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
  const [subscription, setSubscription] = useState<Subscription | null>();
  const [filters, setFilters] = useState(defaults);
  const [pending, setPending] = useState(true);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState<'calendarSync.saved' | 'calendarSync.copied'>();
  const [showLink, setShowLink] = useState(false);
  const [confirm, setConfirm] = useState<'reset' | 'disable'>();
  const linkField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    setPending(true);
    setError(false);
    void subscriptionRequest(gardenId, 'load')
      .then((result) => {
        if (!active) return;
        setSubscription(result);
        setFilters(result ?? defaults);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setPending(false);
      });
    return () => {
      active = false;
    };
  }, [gardenId, retry]);

  const link = subscription ? calendarFeedUrl(subscription.token) : '';

  async function change(action: Exclude<Action, 'load'>) {
    setPending(true);
    setError(false);
    setNotice(undefined);
    setShowLink(false);
    try {
      const result = await subscriptionRequest(
        gardenId,
        action,
        subscription?.id,
        action === 'save'
          ? {
              statuses: filters.statuses,
              activityTypes: filters.activityTypes,
            }
          : undefined,
      );
      setSubscription(result);
      setFilters(result ?? defaults);
      setConfirm(undefined);
      setNotice(action === 'save' ? 'calendarSync.saved' : undefined);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  useEffect(() => {
    if (showLink) {
      linkField.current?.focus();
      linkField.current?.select();
    }
  }, [showLink]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setNotice('calendarSync.copied');
    } catch {
      setShowLink(true);
    }
  }

  return (
    <Sheet
      phoneFull
      title={t('calendarSync.title')}
      onClose={onClose}
      dismissible={!pending || subscription === undefined}
    >
      <div className="space-y-4 pb-4 text-sm">
        {error && (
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
                setRetry((value) => value + 1);
              }}
            >
              {t('calendarSync.reload')}
            </Button>
          </div>
        )}
        {subscription === undefined && pending && <p role="status">{t('calendar.loading')}</p>}
        {subscription !== undefined && (
          <>
            <p>{t('calendarSync.summary', { garden: gardenName })}</p>
            <p>{t('calendarSync.privacy')}</p>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void change('save');
              }}
            >
              <fieldset disabled={pending || !!confirm} className="space-y-1">
                <legend className="font-semibold">{t('calendar.status')}</legend>
                {calendarStatuses.map((status) => (
                  <label key={status} className="flex min-h-9 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={filters.statuses.includes(status)}
                      onChange={() =>
                        setFilters((current) => ({ ...current, statuses: toggle(current.statuses, status) }))
                      }
                    />
                    {t(workStatusLabels[status])}
                  </label>
                ))}
              </fieldset>
              <fieldset disabled={pending || !!confirm} className="grid grid-cols-2 gap-x-3">
                <legend className="font-semibold">{t('timeline.type')}</legend>
                <button
                  type="button"
                  className="col-span-2 min-h-9 w-fit cursor-pointer underline"
                  onClick={() =>
                    setFilters((current) => ({
                      ...current,
                      activityTypes: current.activityTypes.length === activityTypes.length ? [] : [...activityTypes],
                    }))
                  }
                >
                  {t(
                    filters.activityTypes.length === activityTypes.length
                      ? 'calendarSync.clearTypes'
                      : 'calendarSync.selectTypes',
                  )}
                </button>
                {activityTypes.map((type) => (
                  <label key={type} className="flex min-h-9 items-center gap-2 break-words">
                    <input
                      type="checkbox"
                      checked={filters.activityTypes.includes(type)}
                      onChange={() =>
                        setFilters((current) => ({ ...current, activityTypes: toggle(current.activityTypes, type) }))
                      }
                    />
                    {t(activityTypeLabels[type])}
                  </label>
                ))}
              </fieldset>
              <div data-phone-form-actions>
                <Button
                  type="submit"
                  disabled={pending || !!confirm || !filters.statuses.length || !filters.activityTypes.length}
                >
                  {t(subscription ? 'calendarSync.save' : 'calendarSync.enable')}
                </Button>
              </div>
            </form>
            {notice && <p role="status">{t(notice)}</p>}
            {subscription && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={pending || !!confirm}
                  onClick={() => void copyLink()}
                >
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
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={pending}
                        onClick={() => setConfirm(undefined)}
                      >
                        {t('editor.cancel')}
                      </Button>
                      <Button type="button" variant="danger" disabled={pending} onClick={() => void change(confirm)}>
                        {t(confirm === 'reset' ? 'calendarSync.reset' : 'calendarSync.disable')}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <Button type="button" variant="secondary" disabled={pending} onClick={() => setConfirm('reset')}>
                      {t('calendarSync.reset')}
                    </Button>
                    <Button type="button" variant="secondary" disabled={pending} onClick={() => setConfirm('disable')}>
                      {t('calendarSync.disable')}
                    </Button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
