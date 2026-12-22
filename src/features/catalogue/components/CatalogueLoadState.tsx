/*
 * A catalogue screen while its first read runs or after it failed: Back where the screen has
 * one, the words of what it reads, why it failed and Try again. See docs/catalogues.md.
 */

import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';

import { CatalogueBack } from './CatalogueBack';

type Props = {
  /** What the screen reads, said while it reads. */
  readonly loading: TranslationKey;
  /** Why the read failed; empty while it runs. */
  readonly error: string;
  /** Reads again; left out when trying again cannot help, as for an entry that was removed. */
  readonly onRetry?: () => void;
  readonly onBack?: () => void;
};

/** The words of a first read and, once it failed, why and Try again. */
export function CatalogueLoadState({ loading, error, onRetry, onBack }: Props) {
  const { t } = useI18n();
  return (
    <div className="space-y-3">
      {onBack && <CatalogueBack onBack={onBack} />}
      <StatusText>{error ? '' : t(loading)}</StatusText>
      <StatusText alert>{error}</StatusText>
      {error && onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          {t('translation.retry')}
        </Button>
      )}
    </div>
  );
}
