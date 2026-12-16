import { useI18n } from '@/shared/i18n/I18nProvider';
import { ConfirmSheet } from '@/shared/ui/ConfirmSheet';

/** Asks an editor to confirm leaving a garden shared with them. A failed leave says so and can be tried again. */
export function LeaveGardenDialog({
  name,
  onLeave,
  onCancel,
  onPending,
}: {
  name: string;
  onLeave: () => Promise<void>;
  onCancel: () => void;
  onPending?: (pending: boolean) => void;
}) {
  const { t } = useI18n();
  async function leave() {
    onPending?.(true);
    await onLeave().finally(() => onPending?.(false));
  }
  return (
    <ConfirmSheet
      title={t('editor.leaveNamed', { name })}
      actionLabel={t('editor.leaveGarden')}
      busyLabel={t('editor.leaving')}
      cancelLabel={t('editor.keepGarden')}
      onConfirm={leave}
      onCancel={onCancel}
    >
      <p>{t('editor.leaveGardenHelp')}</p>
    </ConfirmSheet>
  );
}
