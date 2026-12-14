import { CanvasControl } from '@/features/layout-editor/camera/components/CanvasControl';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useScopedId } from '@/shared/ui/FieldScope';

type Props = {
  selectedBedName?: string;
  resizing: boolean;
  addOpen: boolean;
  canAdd: boolean;
  canPaste: boolean;
  addComposterOpen: boolean;
  onAddComposter?: () => void;
  onAdd: () => void;
  onPaste: () => void;
  onEdit: () => void;
  onResize: () => void;
  onMore?: () => void;
};

export function GardenBedTools({
  selectedBedName,
  resizing,
  addOpen,
  canAdd,
  canPaste,
  addComposterOpen,
  onAdd,
  onAddComposter,
  onPaste,
  onEdit,
  onResize,
  onMore,
}: Props) {
  const { t } = useI18n();
  const addButtonId = useScopedId('garden-add-bed-button');
  const addPanelId = useScopedId('garden-add-bed');
  const composterButtonId = useScopedId('garden-add-composter-button');
  const composterPanelId = useScopedId('garden-add-composter');

  if (selectedBedName !== undefined)
    return (
      <>
        <CanvasControl
          icon="edit"
          label={t('editor.editBed')}
          title={t('editor.editNamed', { name: selectedBedName })}
          onClick={onEdit}
        />
        <CanvasControl
          icon={resizing ? 'done' : 'resize'}
          label={t(resizing ? 'editor.doneResizing' : 'editor.resizeBed')}
          pressed={resizing}
          onClick={onResize}
        />
        {onMore && (
          <CanvasControl icon="more" label={t('editor.moreBedActions')} aria-haspopup="dialog" onClick={onMore} />
        )}
      </>
    );

  return (
    <>
      <CanvasControl
        id={addButtonId}
        icon="add"
        label={t('editor.addBed')}
        pressed={addOpen}
        aria-expanded={addOpen}
        aria-controls={addOpen ? addPanelId : undefined}
        disabled={!canAdd}
        onClick={onAdd}
      />
      {onAddComposter && (
        <CanvasControl
          id={composterButtonId}
          icon="add-composter"
          label={t('composter.add')}
          pressed={addComposterOpen}
          aria-expanded={addComposterOpen}
          aria-controls={addComposterOpen ? composterPanelId : undefined}
          disabled={!canAdd}
          onClick={onAddComposter}
        />
      )}
      {canAdd && <CanvasControl icon="paste" label={t('editor.pasteBed')} disabled={!canPaste} onClick={onPaste} />}
    </>
  );
}
