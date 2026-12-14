import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';

type Props = {
  onClose: () => void;
  onDrafts: () => void;
  onSettings: () => void;
};

export function PhoneGardenActionsSheet({ onClose, onDrafts, onSettings }: Props) {
  const { t } = useI18n();
  return (
    <Sheet title={t('phone.gardenActions')} onClose={onClose}>
      <div className="grid gap-2">
        <Button variant="secondary" onClick={onDrafts}>
          {t('workspace.drafts')}
        </Button>
        <Button variant="secondary" onClick={onSettings}>
          {t('workspace.settings')}
        </Button>
      </div>
    </Sheet>
  );
}
