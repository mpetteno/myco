import { useState } from 'react';

import { useSettingsSave } from '@/features/garden-workspace/hooks/useSettingsSave';
import type {
  SettingsSection,
  SettingsSize,
  GardenSettingsOptions,
} from '@/features/garden-workspace/types/gardenSettings';
import {
  gardenSettingsButtonId,
  gardenSettingsPanelId,
} from '@/features/layout-editor/garden/components/GardenSettingsAction';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { usePageBackAction } from '@/shared/navigation/pageBackContext';
import { Button } from '@/shared/ui/Button';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Sheet } from '@/shared/ui/Sheet';

import { GardenSettingsMenu } from './GardenSettingsMenu';
import { GardenSettingsSection } from './GardenSettingsSection';

type Props = {
  settings?: GardenSettingsOptions;
  size?: SettingsSize;
  onClose: () => void;
  onPendingChange?: (pending: boolean) => void;
  phone?: boolean;
};

const sectionTitles = {
  menu: 'workspace.settings',
  size: 'editor.gardenSize',
  name: 'editor.renameGarden',
  location: 'location.title',
  share: 'editor.shareGarden',
  delete: 'editor.deleteGarden',
  leave: 'editor.leaveGarden',
} as const satisfies Record<SettingsSection, TranslationKey>;

export function GardenSettingsPanel({ settings, size, onClose, onPendingChange, phone }: Props) {
  const { t } = useI18n();
  const phoneLayout = usePhoneLayout();
  const [section, setSection] = useState<SettingsSection>('menu');
  const [name, setName] = useState(settings?.garden.name ?? '');
  const saving = useSettingsSave({ settings, onClose, onPendingChange });
  const { pending, error, setError } = saving;

  function close() {
    if (!pending) onClose();
  }

  const garden = settings?.garden;
  const isOwner = !!garden && garden.ownerId === settings.userId;
  const content = (
    <>
      {error && <ErrorText role="alert">{error}</ErrorText>}
      {section === 'menu' ? (
        <GardenSettingsMenu
          canResize={!!size}
          garden={garden}
          owner={isOwner}
          onSection={setSection}
          onRename={(current) => {
            setName(current.name);
            setSection('name');
          }}
        />
      ) : (
        <>
          <SettingsBack
            disabled={pending}
            onBack={() => {
              setError('');
              setSection('menu');
            }}
          />
          <GardenSettingsSection
            section={section}
            settings={settings}
            size={size}
            name={{ value: name, onChange: setName }}
            saving={saving}
            onMenu={() => setSection('menu')}
            onClose={onClose}
          />
        </>
      )}
    </>
  );
  if (phone || phoneLayout)
    return (
      <Sheet
        title={t(sectionTitles[section])}
        onClose={close}
        dismissible={!pending}
        phone={{
          full: section !== 'name' && section !== 'delete' && section !== 'leave',
          backLabel: t(settingsBackLabel({ phone: !!phone, resizable: !!size })),
        }}
        focus={{ key: section }}
      >
        {content}
      </Sheet>
    );
  return (
    <EditorSidebar
      open
      title={t('workspace.settings')}
      id={gardenSettingsPanelId}
      close={{ focusTarget: gardenSettingsButtonId, onClose: close, disabled: pending }}
    >
      {content}
    </EditorSidebar>
  );
}

// Where the phone sheet's back button returns: the recap, the draft being edited, or nowhere but closed.
function settingsBackLabel({ phone, resizable }: { phone: boolean; resizable: boolean }): TranslationKey {
  if (phone) return 'phone.backToRecap';
  return resizable ? 'workspace.backDraft' : 'editor.close';
}

function SettingsBack({ onBack, disabled }: { onBack: () => void; disabled: boolean }) {
  const { t } = useI18n();
  const label = t('workspace.backGardenSettings');
  const inHeader = usePageBackAction({ label, onClick: onBack, disabled });
  return inHeader ? null : (
    <Button variant="secondary" disabled={disabled} onClick={onBack}>
      {label}
    </Button>
  );
}
