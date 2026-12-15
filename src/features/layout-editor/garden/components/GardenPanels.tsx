import { DeleteGardenDialog } from '@/features/gardens/components/DeleteGardenDialog';
import { GardenNameForm } from '@/features/gardens/components/GardenNameForm';
import { GardenSharingPanel } from '@/features/gardens/components/GardenSharingPanel';
import type { BedClipboard } from '@/features/layout-editor/bed/hooks/useBedClipboard';
import type { GardenLayout } from '@/features/layout-editor/garden/hooks/useGardenLayout';
import type { GardenPanel } from '@/features/layout-editor/garden/types/gardenPanel';
import type { AppUser } from '@/shared/account/appUser';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';

import { GardenActions } from './GardenActions';
import type { GardenPanelActions } from './GardenActions';
import { GardenDimensionsForm } from './GardenDimensionsForm';

type GardenPanelsProps = {
  panel: GardenPanel | null;
  onPanelChange: (panel: GardenPanel | null) => void;
  layout: GardenLayout;
  selectedBedId: string | null;
  clipboard: BedClipboard;
  garden: { user: AppUser; gardenId: string; ownerId: string; isolated?: boolean; bedScope?: string };
  actions: GardenPanelActions;
};

export function GardenPanels({
  panel,
  onPanelChange,
  layout,
  selectedBedId,
  clipboard,
  garden,
  actions,
}: GardenPanelsProps) {
  const { user, gardenId, ownerId, isolated = false, bedScope } = garden;
  const { onLocation, onDeleteGarden, onReload } = actions;
  const { t } = useI18n();
  if (
    !panel ||
    panel === 'recap' ||
    panel === 'bed-recap' ||
    panel === 'advice' ||
    panel === 'settings' ||
    panel === 'add' ||
    panel === 'add-composter' ||
    panel === 'composter'
  )
    return null;
  const selected = layout.beds.find((bed) => bed.id === selectedBedId);
  const close = () => onPanelChange(null);
  if (panel === 'delete')
    return ownerId === user.id && onDeleteGarden ? (
      <DeleteGardenDialog name={layout.name} onDelete={onDeleteGarden} onReload={onReload} onCancel={close} />
    ) : null;
  const titles = {
    garden: t('editor.gardenSize'),
    'edit-garden': t('editor.gardenSettings'),
    actions: selected
      ? `${selected.name} · ${selected.widthCm} × ${selected.lengthCm} cm`
      : t('editor.moreGardenActions'),
    rename: t('editor.gardenName'),
    sharing: t('editor.shareGarden'),
  };

  return (
    <Sheet key={panel} title={titles[panel]} onClose={close}>
      {panel === 'garden' && (
        <GardenDimensionsForm
          dimensions={layout.dimensions}
          onApply={(dimensions) => {
            const error = layout.applyDimensions(dimensions);
            if (!error) close();
            return error;
          }}
        />
      )}
      {panel === 'actions' && (
        <GardenActions
          selected={selected}
          clipboard={clipboard}
          owner={ownerId === user.id}
          isolated={isolated}
          bedScope={bedScope}
          actions={actions}
          onPanelChange={onPanelChange}
        />
      )}
      {panel === 'edit-garden' && (
        <div className="space-y-3">
          {!isolated && (
            <Button variant="secondary" onClick={() => onPanelChange('sharing')}>
              {t('editor.shareGarden')}
            </Button>
          )}
          {!isolated && (
            <Button variant="secondary" onClick={() => onPanelChange('rename')}>
              {t('editor.renameGarden')}
            </Button>
          )}
          <Button variant="secondary" onClick={() => onPanelChange('garden')}>
            {t('editor.gardenSize')}
          </Button>
          {onLocation && (
            <Button variant="secondary" onClick={onLocation}>
              {t('location.title')}
            </Button>
          )}
        </div>
      )}
      {panel === 'sharing' && <GardenSharingPanel gardenId={gardenId} isOwner={ownerId === user.id} />}
      {panel === 'rename' && (
        <GardenNameForm
          name={layout.name}
          onSave={(name) => {
            const error = layout.renameGarden(name);
            if (!error) close();
            return error;
          }}
        />
      )}
    </Sheet>
  );
}
