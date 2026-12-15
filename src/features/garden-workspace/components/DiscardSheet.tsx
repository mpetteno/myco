import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';

type Props = {
  /** Runs once the changes have been given up. */
  onDiscard: () => void;
  onStay: () => void;
};

/** Asks whether to give up the changes of a correction. */
export function DiscardSheet({ onDiscard, onStay }: Props) {
  const { t } = useI18n();
  return (
    <Sheet title={t('timeline.discardTitle')} onClose={onStay}>
      <div className="space-y-3">
        <p>{t('timeline.discardHelp')}</p>
        <Button variant="danger" onClick={onDiscard}>
          {t('timeline.discard')}
        </Button>
        <Button variant="secondary" onClick={onStay}>
          {t('timeline.stay')}
        </Button>
      </div>
    </Sheet>
  );
}
