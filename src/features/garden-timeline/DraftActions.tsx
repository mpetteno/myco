import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';

export type DraftActionsProps = {
  busy: boolean;
  onDuplicate: () => void;
  onRename: () => void;
  onRemove: () => void;
  onRecord: () => void;
  onCloseDraft?: () => void;
};

export function DraftActions({
  busy,
  onDuplicate,
  onRename,
  onRemove,
  onRecord,
  onCloseDraft,
  stacked = false,
}: DraftActionsProps & { stacked?: boolean }) {
  const { t } = useI18n();
  return (
    <section aria-label={t('workspace.draftActions')} className={stacked ? 'grid gap-2' : 'grid gap-2 sm:grid-cols-2'}>
      <Button variant="secondary" disabled={busy} onClick={onDuplicate}>
        {t('workspace.duplicate')}
      </Button>
      <Button variant="secondary" disabled={busy} onClick={onRename}>
        {t('workspace.rename')}
      </Button>
      <Button variant="secondary" disabled={busy} onClick={onRecord}>
        {t('workspace.recordUnplanned')}
      </Button>
      {onCloseDraft && (
        <Button variant="secondary" disabled={busy} onClick={onCloseDraft}>
          {t('workspace.closeDraft')}
        </Button>
      )}
      <Button variant="danger" disabled={busy} onClick={onRemove}>
        {t('timeline.remove')}
      </Button>
    </section>
  );
}
