import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { useScopedId } from '../../shared/ui/FieldScope';

export const draftHistoryButtonId = 'draft-history-button';
export const draftHistoryPanelId = 'draft-history';

export function DraftHistoryButton({
  open,
  onToggle,
  disabled,
}: {
  open: boolean;
  onToggle: () => void;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const id = useScopedId(draftHistoryButtonId);
  const panelId = useScopedId(draftHistoryPanelId);
  return (
    <Button
      id={id}
      variant="secondary"
      disabled={disabled}
      aria-pressed={open}
      aria-expanded={open}
      aria-controls={open ? panelId : undefined}
      onClick={onToggle}
    >
      {t('draftHistory.title')}
    </Button>
  );
}
