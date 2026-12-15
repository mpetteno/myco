import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = {
  /** The submit label, the name of the action. */
  label: string;
  /** Whether the action takes something away, shown as a danger. */
  danger: boolean;
  pending: boolean;
  onClose: () => void;
};

/** The submit and cancel buttons of the timeline dialog. */
export function DialogButtons({ label, danger, pending, onClose }: Props) {
  const { t } = useI18n();
  return (
    <div data-phone-form-actions className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
      <Button type="submit" variant={danger ? 'danger' : 'primary'} disabled={pending}>
        {label}
      </Button>
      <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
        {t('timeline.cancel')}
      </Button>
    </div>
  );
}
