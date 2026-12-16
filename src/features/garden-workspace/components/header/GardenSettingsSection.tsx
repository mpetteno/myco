import type { SettingsSave } from '@/features/garden-workspace/hooks/useSettingsSave';
import type {
  GardenSettingsOptions,
  SettingsSection,
  SettingsSize,
} from '@/features/garden-workspace/types/gardenSettings';
import { saveGardenLocation, saveGardenName } from '@/features/gardens/api/gardenRepository';
import { DeleteGardenDialog } from '@/features/gardens/components/DeleteGardenDialog';
import { GardenLocationForm } from '@/features/gardens/components/GardenLocationForm';
import { GardenSharingPanel } from '@/features/gardens/components/GardenSharingPanel';
import { LeaveGardenDialog } from '@/features/gardens/components/LeaveGardenDialog';
import { GardenDimensionsForm } from '@/features/layout-editor/garden/components/GardenDimensionsForm';

import { GardenNameForm } from './GardenNameForm';
import type { TypedGardenName } from './GardenNameForm';

type Props = {
  section: Exclude<SettingsSection, 'menu'>;
  settings: GardenSettingsOptions | undefined;
  size: SettingsSize | undefined;
  name: TypedGardenName;
  saving: SettingsSave;
  /** The panel is a sheet: leaving a changed form asks first. */
  sheet: boolean;
  onMenu: () => void;
  onClose: () => void;
};

export function GardenSettingsSection({ section, settings, size, name, saving, sheet, onMenu, onClose }: Props) {
  const { pending, save, changePending, closeIfOpen } = saving;
  const garden = settings?.garden;
  const isOwner = !!garden && garden.ownerId === settings.userId;
  return (
    <>
      {section === 'size' && size && (
        <GardenDimensionsForm dimensions={size.dimensions} onApply={size.onApply} onApplied={onClose} />
      )}
      {section === 'name' && garden && (
        <GardenNameForm
          name={name}
          saved={garden.name}
          pending={pending}
          guarded={sheet}
          onSave={() => save(() => saveGardenName(garden, name.value))}
        />
      )}
      {section === 'location' && garden && (
        <div inert={pending}>
          <GardenLocationForm
            initial={garden.location}
            pending={pending}
            guarded={sheet}
            onSave={(location) => save(() => saveGardenLocation(garden, location))}
          />
        </div>
      )}
      {section === 'share' && garden && <GardenSharingPanel gardenId={garden.id} isOwner={isOwner} />}
      {section === 'delete' && garden && settings && (
        <DeleteGardenDialog
          name={garden.name}
          onPending={changePending}
          onCancel={onMenu}
          onReload={async () => {
            await settings.onReload();
            closeIfOpen();
          }}
          onDelete={async () => {
            await settings.onDelete(garden);
            closeIfOpen();
          }}
        />
      )}
      {section === 'leave' && garden && settings && (
        <LeaveGardenDialog
          name={garden.name}
          onPending={changePending}
          onCancel={onMenu}
          onLeave={async () => {
            await settings.onLeave(garden);
            closeIfOpen();
          }}
        />
      )}
    </>
  );
}
