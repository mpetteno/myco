import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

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
    <section aria-label={t('draft.actions')} className={stacked ? 'grid gap-2' : 'grid gap-2 sm:grid-cols-2'}>
      <Button variant="secondary" disabled={busy} onClick={onDuplicate}>
        {t('draft.duplicate')}
      </Button>
      <Button variant="secondary" disabled={busy} onClick={onRename}>
        {t('draft.rename')}
      </Button>
      <Button variant="secondary" disabled={busy} onClick={onRecord}>
        {t('draft.recordUnplanned')}
      </Button>
      {onCloseDraft && (
        <Button variant="secondary" disabled={busy} onClick={onCloseDraft}>
          {t('draft.close')}
        </Button>
      )}
      <Button variant="danger" disabled={busy} onClick={onRemove}>
        {t('draft.delete')}
      </Button>
    </section>
  );
}
