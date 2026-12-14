import { GardenLocationForm } from '@/features/gardens/components/GardenLocationForm';
import type { GardenEditorModel } from '@/features/layout-editor/garden/types/gardenEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Sheet } from '@/shared/ui/Sheet';

type Props = { editor: GardenEditorModel };

/** The sheet that sets the garden's location; it cannot be closed while the location saves. */
export function GardenLocationSheet({ editor }: Props) {
  const { t } = useI18n();
  const { location, persistence } = editor;
  return (
    <Sheet
      title={t('location.title')}
      dismissible={!location.saving}
      onClose={() => location.setOpen(false)}
      phone={{ full: true }}
    >
      <p role="alert">{location.error}</p>
      <div inert={location.saving}>
        <GardenLocationForm initial={persistence.getCurrent().location} onSave={location.save} />
      </div>
    </Sheet>
  );
}
