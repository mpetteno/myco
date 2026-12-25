import { CanvasControl } from '@/features/canvas/components/CanvasControl';
import { useI18n } from '@/shared/i18n/I18nProvider';

type Props = {
  /** The selected bed's name. */
  name: string;
  resizing: boolean;
  /** Whether the bed may be resized now; editing it only opens it. */
  editable: boolean;
  onEdit: () => void;
  onResize: () => void;
  onMore?: () => void;
};

/** The tools of the selected bed beside the garden drawing: open it, resize it, and More. */
export function SelectedBedTools({ name, resizing, editable, onEdit, onResize, onMore }: Props) {
  const { t } = useI18n();
  return (
    <>
      <CanvasControl icon="edit" label={t('editor.editBed')} title={t('editor.editNamed', { name })} onClick={onEdit} />
      <CanvasControl
        icon={resizing ? 'done' : 'resize'}
        label={t(resizing ? 'editor.doneResizing' : 'editor.resizeBed')}
        pressed={resizing}
        disabled={!editable}
        onClick={onResize}
      />
      {onMore && (
        <CanvasControl icon="more" label={t('editor.moreBedActions')} aria-haspopup="dialog" onClick={onMore} />
      )}
    </>
  );
}
