import { useEffect, useRef, useState } from 'react';

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenDimensions } from '@/domain/layout/garden';
import { timelineError } from '@/features/actual-state/api/timelineRepository';
import { saveGardenLocation, saveGardenName } from '@/features/gardens/api/gardenRepository';
import { DeleteGardenDialog } from '@/features/gardens/components/DeleteGardenDialog';
import { GardenLocationForm } from '@/features/gardens/components/GardenLocationForm';
import { GardenSharingPanel } from '@/features/gardens/components/GardenSharingPanel';
import { GardenDimensionsForm } from '@/features/layout-editor/garden/components/GardenDimensionsForm';
import {
  gardenSettingsButtonId,
  gardenSettingsPanelId,
} from '@/features/layout-editor/garden/components/GardenSettingsAction';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { usePageBackAction } from '@/shared/navigation/PageBackNavigation';
import { Button } from '@/shared/ui/Button';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Sheet } from '@/shared/ui/Sheet';
import { TextField } from '@/shared/ui/TextField';

export type GardenSettingsOptions = {
  garden: SavedGarden;
  userId: string;
  onSaved: (garden: SavedGarden) => void;
  onDelete?: (garden: SavedGarden) => Promise<void>;
  onReload: () => Promise<void>;
};

type Props = {
  settings?: GardenSettingsOptions;
  size?: { dimensions: GardenDimensions; onApply: (dimensions: GardenDimensions) => string | null };
  onClose: () => void;
  onPendingChange: (pending: boolean) => void;
  phone?: boolean;
};

export function GardenSettingsPanel({ settings, size, onClose, onPendingChange, phone }: Props) {
  const { t } = useI18n();
  const phoneLayout = usePhoneLayout();
  const [section, setSection] = useState<'menu' | 'size' | 'name' | 'location' | 'share' | 'delete'>('menu');
  const [name, setName] = useState(settings?.garden.name ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  function close() {
    if (!pending) onClose();
  }

  function changePending(value: boolean) {
    setPending(value);
    onPendingChange(value);
  }

  async function save(action: () => Promise<SavedGarden>) {
    if (pending) return;
    changePending(true);
    setError('');
    try {
      settings?.onSaved(await action());
      if (mounted.current) onClose();
    } catch (problem) {
      const failure = timelineError(problem);
      setError(storageErrorText(failure, t));
    } finally {
      changePending(false);
    }
  }

  const garden = settings?.garden;
  const isOwner = !!garden && garden.ownerId === settings.userId;
  const content = (
    <>
      {error && <ErrorText role="alert">{error}</ErrorText>}
      {section === 'menu' ? (
        <div className="space-y-3">
          {size && (
            <Button variant="secondary" onClick={() => setSection('size')}>
              {t('editor.gardenSize')}
            </Button>
          )}
          {garden && (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setName(garden.name);
                  setSection('name');
                }}
              >
                {t('editor.renameGarden')}
              </Button>
              <Button variant="secondary" onClick={() => setSection('location')}>
                {t('location.title')}
              </Button>
              <Button variant="secondary" onClick={() => setSection('share')}>
                {t('editor.shareGarden')}
              </Button>
              {isOwner && settings.onDelete && (
                <Button variant="danger" onClick={() => setSection('delete')}>
                  {t('editor.deleteGarden')}
                </Button>
              )}
            </>
          )}
        </div>
      ) : (
        <>
          <SettingsBack
            disabled={pending}
            onBack={() => {
              setError('');
              setSection('menu');
            }}
          />
          {section === 'size' && size && (
            <GardenDimensionsForm
              dimensions={size.dimensions}
              onApply={(dimensions) => {
                const problem = size.onApply(dimensions);
                if (!problem) onClose();
                return problem;
              }}
            />
          )}
          {section === 'name' && garden && (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                void save(() => saveGardenName(garden, name));
              }}
            >
              <TextField
                id="garden-identity-name"
                label={t('workspace.identityName')}
                required
                maxLength={MAX_NAME_LENGTH}
                value={name}
                disabled={pending}
                onChange={(event) => setName(event.target.value)}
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
          {section === 'delete' && garden && settings.onDelete && (
            <DeleteGardenDialog
              inline
              name={garden.name}
              onPending={changePending}
              onCancel={() => setSection('menu')}
              onReload={async () => {
                await settings.onReload();
                if (mounted.current) onClose();
              }}
              onDelete={async () => {
                await settings.onDelete?.(garden);
                if (mounted.current) onClose();
              }}
            />
          )}
        </>
      )}
    </>
  );
  if (phone || phoneLayout) {
    const titles = {
      menu: 'workspace.settings',
      size: 'editor.gardenSize',
      name: 'editor.renameGarden',
      location: 'location.title',
      share: 'editor.shareGarden',
      delete: 'editor.deleteGarden',
    } as const;
    return (
      <Sheet
        title={t(titles[section])}
        phoneFull={section !== 'name' && section !== 'delete'}
        phoneBackLabel={t(phone ? 'phone.backToRecap' : size ? 'workspace.backDraft' : 'editor.close')}
        onClose={close}
        dismissible={!pending}
        focusKey={section}
      >
        {content}
      </Sheet>
    );
  }
  return (
    <EditorSidebar
      open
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
