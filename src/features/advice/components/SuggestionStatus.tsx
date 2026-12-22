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
 * line while they run, what could not be read as an alert, and Retry, as wide as its words.
 */
export function SuggestionStatus({ loading, catalogueError, referenceError, historyError, onRetry }: Props) {
  const { t } = useI18n();
  const failures = [
    catalogueError ? errorText(catalogueError, t) : '',
    referenceError && !catalogueError ? t('suggestions.referencesFailed') : '',
    historyError ? t('suggestions.historyFailed') : '',
  ].filter(Boolean);
  return (
    <>
      <StatusText>{loading ? t('suggestions.loading') : ''}</StatusText>
      <StatusText alert>{failures.join(' ')}</StatusText>
      {failures.length > 0 && (
        <Button variant="secondary" width="auto" onClick={onRetry}>
          {t('suggestions.retry')}
        </Button>
      )}
    </>
  );
}
