import { CanvasControl } from '@/features/layout-editor/camera/components/CanvasControl';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useScopedId } from '@/shared/ui/FieldScope';

type Props = {
  selection: {
    name?: string;
    resizing: boolean;
    onEdit: () => void;
    onResize: () => void;
    onMore?: () => void;
  };
  add: {
    open: boolean;
    composterOpen: boolean;
    canAdd: boolean;
    canPaste: boolean;
    onAdd: () => void;
    onAddComposter?: () => void;
    onPaste: () => void;
  };
  /** Whether beds may be added, pasted and resized now; editing a bed only opens it. */
  editable: boolean;
};

export function GardenBedTools({ selection, add, editable }: Props) {
  const { name: selectedBedName, resizing, onEdit, onResize, onMore } = selection;
  const { open: addOpen, composterOpen: addComposterOpen, canAdd, canPaste, onAdd, onAddComposter, onPaste } = add;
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
          disabled={!editable}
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
        disabled={!canAdd || !editable}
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
          disabled={!canAdd || !editable}
          onClick={onAddComposter}
        />
      )}
      {canAdd && (
        <CanvasControl icon="paste" label={t('editor.pasteBed')} disabled={!canPaste || !editable} onClick={onPaste} />
      )}
    </>
  );
}
