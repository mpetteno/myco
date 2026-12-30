import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { GardenImportAction } from '@/features/gardens/components/GardenImportAction';
import { useCoveredRegions } from '@/features/gardens/hooks/useCoveredRegions';
import type { MissingPlace } from '@/features/gardens/hooks/useGardens';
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
  missing: MissingPlace | undefined;
  onRetry: () => void;
  onChoose: () => void;
  onCreate: () => void;
  /** Opens the garden an import made. */
  onImported: (garden: SavedGarden) => void;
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
  onImported,
}: NoGardenStatusProps) {
  const { t } = useI18n();
  const noCalendar = useCoveredRegions().none;
  // A link that did not work says so, above the ways to a garden.
  const notFound = missing && (
    <StatusText alert>{t(missing === 'garden' ? 'editor.gardenGone' : 'gardens.pageMissing')}</StatusText>
  );
  if (loading) return <StatusText>{t('common.loading')}</StatusText>;
  if (error)
    return (
      <>
        <ErrorText role="alert">{error}</ErrorText>
        <Button onClick={onRetry}>{t('common.retry')}</Button>
      </>
    );
  if (hasGardens)
    return (
      <>
        {notFound}
        <Hint size="sm">{t('gardens.chooseHint')}</Hint>
        <Button onClick={onChoose}>{t('gardens.choose')}</Button>
        {noCalendar ? (
          <NoCalendarNotice />
        ) : (
          <Button variant="secondary" onClick={onCreate}>
            {t('gardens.createFirst')}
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
          <Hint size="sm">{t('gardens.first')}</Hint>
          <Button onClick={onCreate}>{t('gardens.createFirst')}</Button>
          <GardenImportAction onImported={onImported} />
        </>
      )}
      <Button variant="secondary" onClick={onRetry}>
        {t('gardens.refresh')}
      </Button>
    </>
  );
}
