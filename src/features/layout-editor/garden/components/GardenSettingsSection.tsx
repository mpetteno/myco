import { DeleteGardenDialog } from '@/features/gardens/components/DeleteGardenDialog';
import { GardenLocationForm } from '@/features/gardens/components/GardenLocationForm';
import { LeaveGardenDialog } from '@/features/gardens/components/LeaveGardenDialog';
import type { SettingsSave } from '@/features/layout-editor/garden/hooks/useSettingsSave';
import type {
  GardenSettingsOptions,
  SettingsSection,
  SettingsSize,
} from '@/features/layout-editor/garden/types/gardenSettings';

import { GardenDimensionsForm } from './GardenDimensionsForm';
import { GardenNameForm } from './GardenNameForm';

type Props = {
  section: Exclude<SettingsSection, 'menu' | 'share'>;
  settings: GardenSettingsOptions | undefined;
  size: SettingsSize | undefined;
  /** The name typed in the rename form, and how it changes. */
  name: string;
  onName: (name: string) => void;
  saving: SettingsSave;
  onMenu: () => void;
  onClose: () => void;
};

export function GardenSettingsSection({ section, settings, size, name, onName, saving, onMenu, onClose }: Props) {
  const { pending, hold, closeIfOpen } = saving;
  const garden = settings?.garden;
  return (
    <>
      {section === 'size' && size && (
        <GardenDimensionsForm dimensions={size.dimensions} onApply={size.onApply} onApplied={onClose} />
      )}
      {section === 'name' && garden && (
        <GardenNameForm
          name={name}
          onName={onName}
          saved={garden.name}
          pending={pending}
          onSave={() => saving.saveName(garden, name)}
        />
      )}
      {section === 'location' && garden && (
        <div inert={pending}>
          <GardenLocationForm
            initial={garden.location}
            pending={pending}
            onSave={(location) => saving.saveLocation(garden, location)}
          />
        </div>
      )}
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
