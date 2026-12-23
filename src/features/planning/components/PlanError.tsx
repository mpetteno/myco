import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';

type Props = {
  error: string;
  busy: boolean;
  /** Reads the plan again, when it is out of date. */
  reload: (() => void) | undefined;
};

/** Why the plan could not go on, with Reload plan when someone changed it. */
export function PlanError({ error, busy, reload }: Props) {
  const { t } = useI18n();
  return (
    <div className="space-y-2">
      <ErrorText role="alert">{error}</ErrorText>
      {reload && (
        <Button type="button" width="auto" variant="secondary" disabled={busy} onClick={reload}>
          {t('planning.reloadPlan')}
        </Button>
      )}
    </div>
  );
}
