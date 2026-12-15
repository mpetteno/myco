import type { Bed } from '@/domain/layout/bed';
import { BedTouchActions } from '@/features/layout-editor/bed/components/BedTouchActions';
import type { BedClipboard } from '@/features/layout-editor/bed/hooks/useBedClipboard';
import type { GardenPanel } from '@/features/layout-editor/garden/types/gardenPanel';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

/** What the garden's sheets do to the editor and the garden. */
export type GardenPanelActions = {
  onDelete: () => void;
  onEditBed: (id: string) => void;
  onLocation?: () => void;
  onDeleteGarden?: () => Promise<void>;
  onReload?: () => Promise<void>;
  onReloadVersion?: () => void;
};

type GardenActionsProps = {
  selected: Bed | undefined;
  clipboard: BedClipboard;
  owner: boolean;
  isolated: boolean;
  bedScope: string | undefined;
  /** Whether the garden changed elsewhere: the bed's actions wait for Reload, which stays offered. */
  locked: boolean;
  actions: GardenPanelActions;
  onPanelChange: (panel: GardenPanel | null) => void;
};

/** The More sheet: reload the version, then the selected bed's actions or the garden's settings and deletion. */
export function GardenActions({
  selected,
  clipboard,
  owner,
  isolated,
  bedScope,
  locked,
  actions,
  onPanelChange,
}: GardenActionsProps) {
  const { t } = useI18n();
  const { onReloadVersion, onDeleteGarden } = actions;
  const close = () => onPanelChange(null);
  return (
    <div className="space-y-5">
      {onReloadVersion && (
        <Button
          variant="secondary"
          onClick={() => {
            close();
            onReloadVersion();
          }}
        >
          {t('timeline.reload')}
        </Button>
      )}
      {selected && !bedScope && (
        <section aria-label={t('editor.bedActions')} className="space-y-2">
          <fieldset disabled={locked} className="contents">
            <BedTouchActions
              hideEdit
              bed={selected}
              clipboard={clipboard}
              hidePaste
              onEdit={() => actions.onEditBed(selected.id)}
              onDelete={actions.onDelete}
              onClose={close}
            />
          </fieldset>
        </section>
      )}
      {selected && !!bedScope && <p className="text-sm">{t('editor.bedCopyHistory')}</p>}
      {!selected && (
        <section aria-label={t('editor.gardenActions')} className="space-y-2">
          {!bedScope && !isolated && (
            <Button variant="secondary" onClick={() => onPanelChange('edit-garden')}>
              {t('editor.gardenSettings')}
            </Button>
          )}
          {!bedScope && owner && onDeleteGarden && (
            <Button variant="danger" onClick={() => onPanelChange('delete')}>
              {t('editor.deleteGarden')}
            </Button>
          )}
        </section>
      )}
    </div>
  );
}
