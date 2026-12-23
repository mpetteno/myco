import type { Bed } from '@/domain/layout/bed';
import type { BedClipboard } from '@/features/layout-editor/garden/hooks/useBedClipboard';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type BedTouchActionsProps = {
  bed?: Bed;
  hideEdit?: boolean;
  hidePaste?: boolean;
  clipboard: BedClipboard;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
};

export function BedTouchActions({
  bed,
  hideEdit = false,
  hidePaste = false,
  clipboard,
  onEdit,
  onDelete,
  onClose,
}: BedTouchActionsProps) {
  const { t } = useI18n();
  return (
    <div className="space-y-3">
      {!hideEdit && (
        <Button variant="secondary" disabled={!bed} onClick={onEdit}>
          {t('editor.editBed')}
        </Button>
      )}
      <Button
        variant="secondary"
        disabled={!clipboard.canCopy}
        onClick={() => {
          clipboard.copy();
          onClose();
        }}
      >
        {t('editor.copyBed')}
      </Button>
      {!hidePaste && (
        <Button
          variant="secondary"
          disabled={!clipboard.canPaste}
          onClick={() => {
            if (clipboard.paste()) onClose();
          }}
        >
          {t('editor.pasteBed')}
        </Button>
      )}
      <Button variant="danger" disabled={!bed} onClick={onDelete}>
        {t('editor.deleteBed')}
      </Button>
      <p
        role={clipboard.feedback.error ? 'alert' : 'status'}
        className="text-sm break-words text-stone-600 empty:sr-only dark:text-stone-400"
      >
        {clipboard.feedback.text}
      </p>
    </div>
  );
}
