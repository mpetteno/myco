import { useRef, useState } from 'react';

import { GardenSharingPanel } from '@/features/gardens/components/GardenSharingPanel';
import { GardenExportAction } from '@/features/gardens/transfer/components/GardenExportAction';
import type { SettingsSave } from '@/features/layout-editor/garden/hooks/useSettingsSave';
import type {
  SettingsSection,
  SettingsSize,
  GardenSettingsOptions,
} from '@/features/layout-editor/garden/types/gardenSettings';
import { useSignedInUser } from '@/shared/account/SessionProvider';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { usePageBackAction } from '@/shared/navigation/pageBackContext';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Sheet } from '@/shared/ui/Sheet';

import { gardenSettingsButtonId, gardenSettingsPanelId } from './GardenSettingsAction';
import { GardenSettingsMenu } from './GardenSettingsMenu';
import { GardenSettingsSection } from './GardenSettingsSection';

type Props = {
  settings?: GardenSettingsOptions;
  size?: SettingsSize;
  /** The save of the screen that draws the panel, which waits while it runs. */
  saving: SettingsSave;
  onClose: () => void;
  /** Opened from the recap of a phone: Back returns there. */
  openedFromRecap?: boolean;
};

// What the panel shows. Delete garden and Leave garden are asked in a dialog over the menu.
type SettingsPage = Exclude<SettingsSection, 'delete' | 'leave'>;

const sectionTitles = {
  menu: 'workspace.settings',
  size: 'editor.gardenSize',
  name: 'editor.renameGarden',
  location: 'location.title',
  share: 'editor.shareGarden',
} as const satisfies Record<SettingsPage, TranslationKey>;

export function GardenSettingsPanel({ settings, size, saving, onClose, openedFromRecap }: Props) {
  const { t } = useI18n();
  const phoneLayout = usePhoneLayout();
  const user = useSignedInUser();
  const [section, setSection] = useState<SettingsSection>('menu');
  const [name, setName] = useState(settings?.garden.name ?? '');
  const { pending, error, clearError } = saving;
  const sheet = !!openedFromRecap || phoneLayout;
  const navigation = useWorkspaceNavigation();
  const forms = useRef<HTMLDivElement>(null);

  function close() {
    if (!pending) onClose();
  }

  function showMenu() {
    clearError();
    setSection('menu');
  }

  // Back to the menu leaves the form of a section, so it asks as closing the panel does.
  function back() {
    navigation.requestLeave(showMenu, forms.current);
  }

  const garden = settings?.garden;
  const isOwner = !!garden && garden.ownerId === user.id;
  const asking = section === 'delete' || section === 'leave';
  const page: SettingsPage = asking ? 'menu' : section;
  // The forms that Back to the menu asks about.
  const content = (
    <div ref={forms} className={sheet ? 'contents' : 'space-y-4'}>
      {error && <ErrorText role="alert">{error}</ErrorText>}
      {page === 'menu' && (
        <GardenSettingsMenu
          canResize={!!size}
          garden={garden}
          owner={isOwner}
          onSection={setSection}
          onRename={(current) => {
            setName(current.name);
            setSection('name');
          }}
          exportAction={
            settings && (
              <GardenExportAction
                garden={settings.garden}
                onExport={(action) =>
                  saving.hold(async () => {
                    await settings.onSaveOpenDraft();
                    await action();
                  })
                }
              />
            )
          }
        />
      )}
      {section !== 'menu' && (
        <>
          {!asking && <SettingsBack disabled={pending} onBack={back} />}
          {section === 'share' ? (
            garden && <GardenSharingPanel gardenId={garden.id} isOwner={isOwner} />
          ) : (
            <GardenSettingsSection
              section={section}
              settings={settings}
              size={size}
              name={{ value: name, onChange: setName }}
              saving={saving}
              onMenu={() => setSection('menu')}
              onClose={onClose}
            />
          )}
        </>
      )}
    </div>
  );
  if (sheet)
    return (
      <Sheet
        title={t(sectionTitles[page])}
        onClose={close}
        dismissible={!pending}
        full={page !== 'name'}
        backLabel={t(settingsBackLabel({ openedFromRecap: !!openedFromRecap, resizable: !!size }))}
        page={page}
      >
        {content}
      </Sheet>
    );
  return (
    <EditorSidebar
      title={t('workspace.settings')}
      id={gardenSettingsPanelId}
      focusTarget={gardenSettingsButtonId}
      onClose={close}
      closeDisabled={pending}
    >
      {content}
    </EditorSidebar>
  );
}

// Where the phone sheet's back button returns: the recap, the draft being edited, or nowhere but closed.
function settingsBackLabel({
  openedFromRecap,
  resizable,
}: {
  openedFromRecap: boolean;
  resizable: boolean;
}): TranslationKey {
  if (openedFromRecap) return 'phone.backToRecap';
  return resizable ? 'draft.back' : 'common.close';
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
