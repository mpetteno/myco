import { useCoveredRegions } from '@/features/gardens/hooks/useCoveredRegions';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { StatusText } from '@/shared/ui/StatusText';

import { NoCalendarNotice } from './NoCalendarNotice';

type NoGardenStatusProps = {
  loading: boolean;
  error: string;
  /** Whether the person still has gardens, as after deleting the open one. */
  hasGardens: boolean;
  /** What the address names that cannot be shown: a garden gone or not shared, or a page the app does not have. */
  missing: 'garden' | 'page' | undefined;
  onRetry: () => void;
  onChoose: () => void;
  onCreate: () => void;
};

/**
 * What the gardens screen shows while no garden is open: the load, its failure, or the ways to a
 * garden. While no region has a planting calendar, no garden can be created, and the screen says so.
 */
export function NoGardenStatus({
  loading,
  error,
  hasGardens,
  missing,
  onRetry,
  onChoose,
  onCreate,
}: NoGardenStatusProps) {
  const { t } = useI18n();
  const noCalendar = useCoveredRegions().none;
  // A link that did not work says so, above the ways to a garden.
  const notFound = missing && (
    <StatusText alert>{t(missing === 'garden' ? 'editor.gardenGone' : 'workspace.pageMissing')}</StatusText>
  );
  if (loading) return <StatusText>{t('workspace.loading')}</StatusText>;
  if (error)
    return (
      <>
        <ErrorText role="alert">{error}</ErrorText>
        <Button onClick={onRetry}>{t('translation.retry')}</Button>
      </>
    );
  if (hasGardens)
    return (
      <>
        {notFound}
        <Hint size="sm">{t('workspace.chooseGardenHint')}</Hint>
        <Button onClick={onChoose}>{t('workspace.chooseAGarden')}</Button>
        {noCalendar ? (
          <NoCalendarNotice />
        ) : (
          <Button variant="secondary" onClick={onCreate}>
            {t('workspace.createFirstGarden')}
          </Button>
        )}
      </>
    );
  return (
    <>
      {notFound}
      {noCalendar ? (
        <NoCalendarNotice />
      ) : (
        <>
          <Hint size="sm">{t('workspace.firstGarden')}</Hint>
          <Button onClick={onCreate}>{t('workspace.createFirstGarden')}</Button>
        </>
      )}
      <Button variant="secondary" onClick={onRetry}>
        {t('workspace.refreshGardens')}
      </Button>
    </>
  );
}
