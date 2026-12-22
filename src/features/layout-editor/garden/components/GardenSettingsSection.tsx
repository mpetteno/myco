import { DeleteGardenDialog } from '@/features/gardens/components/DeleteGardenDialog';
import { GardenLocationForm } from '@/features/gardens/components/GardenLocationForm';
import { GardenSharingPanel } from '@/features/gardens/components/GardenSharingPanel';
import { LeaveGardenDialog } from '@/features/gardens/components/LeaveGardenDialog';
import type { SettingsSave } from '@/features/layout-editor/garden/hooks/useSettingsSave';
import type {
  GardenSettingsOptions,
  SettingsSection,
  SettingsSize,
} from '@/features/layout-editor/garden/types/gardenSettings';
import { useSignedInUser } from '@/shared/account/SessionProvider';

import { GardenDimensionsForm } from './GardenDimensionsForm';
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
  const user = useSignedInUser();
  const { pending, hold, closeIfOpen } = saving;
  const garden = settings?.garden;
  const isOwner = !!garden && garden.ownerId === user.id;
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
          onSave={() => saving.saveName(garden, name.value)}
        />
      )}
      {section === 'location' && garden && (
        <div inert={pending}>
          <GardenLocationForm
            initial={garden.location}
            pending={pending}
            guarded={sheet}
            onSave={(location) => saving.saveLocation(garden, location)}
          />
        </div>
      )}
      {section === 'share' && garden && <GardenSharingPanel gardenId={garden.id} isOwner={isOwner} />}
      {section === 'delete' && garden && settings && (
        <DeleteGardenDialog
          name={garden.name}
          onCancel={onMenu}
          onReload={() =>
            hold(async () => {
              await settings.onReload();
              closeIfOpen();
            })
          }
          onDelete={() =>
            hold(async () => {
              await settings.onDelete(garden);
              closeIfOpen();
            })
          }
        />
      )}
      {section === 'leave' && garden && settings && (
        <LeaveGardenDialog
          name={garden.name}
          onCancel={onMenu}
          onLeave={() =>
            hold(async () => {
              await settings.onLeave(garden);
              closeIfOpen();
            })
          }
        />
      )}
    </>
  );
}
