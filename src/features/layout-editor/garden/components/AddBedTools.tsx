import { CanvasControl } from '@/features/canvas/components/CanvasControl';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useScopedId } from '@/shared/ui/FieldScope';

type Props = {
  open: boolean;
  composterOpen: boolean;
  canAdd: boolean;
  canPaste: boolean;
  /** Whether beds may be added and pasted now. */
  editable: boolean;
  onAdd: () => void;
  onAddComposter?: () => void;
  onPaste: () => void;
};

/** The tools beside the garden drawing while no bed is selected: add a bed or a composter, or paste a bed. */
export function AddBedTools({
  open,
  composterOpen,
  canAdd,
  canPaste,
  editable,
  onAdd,
  onAddComposter,
  onPaste,
}: Props) {
  const { t } = useI18n();
  const addButtonId = useScopedId('garden-add-bed-button');
  const addPanelId = useScopedId('garden-add-bed');
  const composterButtonId = useScopedId('garden-add-composter-button');
  const composterPanelId = useScopedId('garden-add-composter');
  return (
    <>
      <CanvasControl
        id={addButtonId}
        icon="add"
        label={t('editor.addBed')}
        open={open}
        aria-controls={open ? addPanelId : undefined}
        disabled={!canAdd || !editable}
        onClick={onAdd}
      />
      {onAddComposter && (
        <CanvasControl
          id={composterButtonId}
          icon="add-composter"
          label={t('composter.add')}
          open={composterOpen}
          aria-controls={composterOpen ? composterPanelId : undefined}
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
