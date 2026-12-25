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
  /** Absent where beds are not renamed, as in a correction. */
  onRename?: () => void;
  /** Whether the bed may be renamed now. */
  renamable: boolean;
  onMore?: () => void;
};

/** The tools of the selected bed beside the garden drawing: open it, resize it, rename it, and More. */
export function SelectedBedTools({ name, resizing, editable, onEdit, onResize, onRename, renamable, onMore }: Props) {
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
      {onRename && (
        <CanvasControl
          icon="name"
          label={t('editor.renameBed')}
          aria-haspopup="dialog"
          disabled={!renamable}
          onClick={onRename}
        />
      )}
      {onMore && (
        <CanvasControl icon="more" label={t('editor.moreBedActions')} aria-haspopup="dialog" onClick={onMore} />
      )}
    </>
  );
}
