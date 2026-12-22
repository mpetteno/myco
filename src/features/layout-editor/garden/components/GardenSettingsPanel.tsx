import { useRef, useState } from 'react';

import { GardenSharingPanel } from '@/features/gardens/components/GardenSharingPanel';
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
  // On a phone the panel is a sheet, which asks before a changed form is left.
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

  // Back to the menu leaves the form of a section, so in a sheet it asks as closing the sheet does.
  function back() {
    if (sheet) navigation.requestLeave(showMenu, forms.current);
    else showMenu();
  }

  const garden = settings?.garden;
  const isOwner = !!garden && garden.ownerId === user.id;
  const asking = section === 'delete' || section === 'leave';
  const page: SettingsPage = asking ? 'menu' : section;
  const content = (
    <>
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
              sheet={sheet}
              onMenu={() => setSection('menu')}
              onClose={onClose}
            />
          )}
        </>
      )}
    </>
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
        {/* The forms that Back to the menu asks about. */}
        <div ref={forms} className="contents">
          {content}
        </div>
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
