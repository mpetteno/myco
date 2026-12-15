import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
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
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { TextField } from '@/shared/ui/TextField';

type Props = {
  section: Exclude<SettingsSection, 'menu'>;
  settings: GardenSettingsOptions | undefined;
  size: SettingsSize | undefined;
  /** The name typed in the rename form. */
  name: { readonly value: string; readonly onChange: (name: string) => void };
  saving: SettingsSave;
  onMenu: () => void;
  onClose: () => void;
};

export function GardenSettingsSection({ section, settings, size, name, saving, onMenu, onClose }: Props) {
  const { t } = useI18n();
  const { pending, save, changePending, closeIfOpen } = saving;
  const garden = settings?.garden;
  const isOwner = !!garden && garden.ownerId === settings.userId;
  return (
    <>
      {section === 'size' && size && (
        <GardenDimensionsForm dimensions={size.dimensions} onApply={size.onApply} onApplied={onClose} />
      )}
      {section === 'name' && garden && (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void save(() => saveGardenName(garden, name.value));
          }}
        >
          <TextField
            id="garden-identity-name"
            label={t('workspace.identityName')}
            required
            maxLength={MAX_NAME_LENGTH}
            value={name.value}
            disabled={pending}
            onChange={(event) => name.onChange(event.target.value)}
          />
          <div data-phone-form-actions>
            <Button disabled={pending}>{t('catalogue.save')}</Button>
          </div>
        </form>
      )}
      {section === 'location' && garden && (
        <div inert={pending}>
          <GardenLocationForm
            initial={garden.location}
            onSave={(location) => void save(() => saveGardenLocation(garden, location))}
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
