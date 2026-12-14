import { DeleteGardenDialog } from '@/features/gardens/components/DeleteGardenDialog';
import { GardenNameForm } from '@/features/gardens/components/GardenNameForm';
import { GardenSharingPanel } from '@/features/gardens/components/GardenSharingPanel';
import { BedTouchActions } from '@/features/layout-editor/bed/components/BedTouchActions';
import type { BedClipboard } from '@/features/layout-editor/bed/hooks/useBedClipboard';
import type { GardenLayout } from '@/features/layout-editor/garden/hooks/useGardenLayout';
import type { AppUser } from '@/shared/account/appUser';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';

import { GardenDimensionsForm } from './GardenDimensionsForm';

export type GardenPanel =
  | 'garden'
  | 'edit-garden'
  | 'settings'
  | 'recap'
  | 'bed-recap'
  | 'advice'
  | 'add'
  | 'add-composter'
  | 'composter'
  | 'actions'
  | 'rename'
  | 'sharing'
  | 'delete';

type GardenPanelsProps = {
  onReloadVersion?: () => void;
  panel: GardenPanel | null;
  onPanelChange: (panel: GardenPanel | null) => void;
  layout: GardenLayout;
  selectedBedId: string | null;
  clipboard: BedClipboard;
  onDelete: () => void;
  user: AppUser;
  gardenId: string;
  ownerId: string;
  onEditBed: (id: string) => void;
  onLocation?: () => void;
  onDeleteGarden?: () => Promise<void>;
  onReload?: () => Promise<void>;
  isolated?: boolean;
  bedScope?: string;
};

export function GardenPanels({
  onReloadVersion,
  panel,
  onPanelChange,
  layout,
  selectedBedId,
  clipboard,
  onDelete,
  user,
  gardenId,
  ownerId,
  onEditBed,
  onLocation,
  onDeleteGarden,
  onReload,
  isolated = false,
  bedScope,
}: GardenPanelsProps) {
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
          {selected ? (
            !bedScope ? (
              <section aria-label={t('editor.bedActions')} className="space-y-2">
                <BedTouchActions
                  hideEdit
                  bed={selected}
                  clipboard={clipboard}
                  hidePaste
                  onEdit={() => onEditBed(selected.id)}
                  onDelete={onDelete}
                  onClose={close}
                />
              </section>
            ) : (
              <p className="text-sm">{t('editor.bedCopyHistory')}</p>
            )
          ) : (
            <section aria-label={t('editor.gardenActions')} className="space-y-2">
              {!bedScope && !isolated && (
                <Button variant="secondary" onClick={() => onPanelChange('edit-garden')}>
                  {t('editor.gardenSettings')}
                </Button>
              )}
              {!bedScope && ownerId === user.id && onDeleteGarden && (
                <Button variant="danger" onClick={() => onPanelChange('delete')}>
                  {t('editor.deleteGarden')}
                </Button>
              )}
            </section>
          )}
        </div>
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
