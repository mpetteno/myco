import type { DataError } from '@/shared/errors/dataError';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';

type Props = {
  loading: boolean;
  /** The plant catalogue or the mixtures could not be read: the references' failure is then not said. */
  catalogueError?: DataError | null;
  referenceError: boolean;
  historyError: boolean;
  onRetry: () => void;
};

/**
 * The state of the reads crop ideas come from, in the bed editor and in the garden's advice: a
 * line while they run, each read that failed as an alert of its own, so a failure that arrives
 * later is said alone, and Retry, as wide as its words.
 */
export function SuggestionStatus({ loading, catalogueError, referenceError, historyError, onRetry }: Props) {
  const { t } = useI18n();
  return (
    <>
      <StatusText>{loading ? t('suggestions.loading') : ''}</StatusText>
      <StatusText alert>{catalogueError ? errorText(catalogueError, t) : ''}</StatusText>
      <StatusText alert>{referenceError && !catalogueError ? t('suggestions.referencesFailed') : ''}</StatusText>
      <StatusText alert>{historyError ? t('suggestions.historyFailed') : ''}</StatusText>
      {(catalogueError || referenceError || historyError) && (
        <Button variant="secondary" width="auto" onClick={onRetry}>
          {t('suggestions.retry')}
        </Button>
      )}
    </>
  );
}
