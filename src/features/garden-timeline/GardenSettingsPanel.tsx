import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { EditorSidebar } from '../../shared/ui/EditorSidebar';
import { Button } from '../../shared/ui/Button';
import { TextField } from '../../shared/ui/TextField';
import { GardenDimensionsForm } from '../garden/GardenDimensionsForm';
import { gardenSettingsButtonId, gardenSettingsPanelId } from '../garden/GardenSettingsAction';
import type { GardenDimensions } from '../garden/garden';
import { GardenLocationForm } from '../gardens/GardenLocationForm';
import { GardenSharingPanel } from '../sharing/GardenSharingPanel';
import { DeleteGardenDialog } from '../gardens/DeleteGardenDialog';
import type { SavedGarden } from '../gardens/gardenDocument';
import { saveGardenLocation, saveGardenName } from '../gardens/gardenRepository';
import { timelineError } from './timelineRepository';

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
};

export function GardenSettingsPanel({ settings, size, onClose, onPendingChange }: Props) {
  const { t } = useI18n();
  const [section, setSection] = useState<'menu' | 'size' | 'name' | 'location' | 'share' | 'delete'>('menu');
  const [name, setName] = useState(settings?.garden.name ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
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
      setError(failure.translationKey ? t(failure.translationKey) : failure.message);
    } finally { changePending(false); }
  }

  const garden = settings?.garden;
  const isOwner = !!garden && garden.ownerId === settings.userId;
  return <EditorSidebar open title={t('workspace.settings')} id={gardenSettingsPanelId}
    focusTarget={gardenSettingsButtonId} onClose={close} closeDisabled={pending}>
    {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
    {section === 'menu' ? <div className="space-y-3">
      {size && <Button variant="secondary" onClick={() => setSection('size')}>{t('editor.gardenSize')}</Button>}
      {garden && <>
        <Button variant="secondary" onClick={() => { setName(garden.name); setSection('name'); }}>{t('editor.renameGarden')}</Button>
        <Button variant="secondary" onClick={() => setSection('location')}>{t('location.title')}</Button>
        <Button variant="secondary" onClick={() => setSection('share')}>{t('editor.shareGarden')}</Button>
        {isOwner && settings.onDelete && <Button variant="danger" onClick={() => setSection('delete')}>{t('editor.deleteGarden')}</Button>}
      </>}
    </div> : <>
      <Button variant="secondary" disabled={pending} onClick={() => { setError(''); setSection('menu'); }}>{t('workspace.backGardenSettings')}</Button>
      {section === 'size' && size && <GardenDimensionsForm dimensions={size.dimensions} onApply={dimensions => {
        const problem = size.onApply(dimensions);
        if (!problem) onClose();
        return problem;
      }} />}
      {section === 'name' && garden && <form className="space-y-3" onSubmit={event => {
        event.preventDefault();
        void save(() => saveGardenName(garden, name));
      }}>
        <TextField id="garden-identity-name" label={t('workspace.identityName')} required maxLength={100}
          value={name} disabled={pending} onChange={event => setName(event.target.value)} />
        <Button disabled={pending}>{t('catalogue.save')}</Button>
      </form>}
      {section === 'location' && garden && <div inert={pending}>
        <GardenLocationForm initial={garden.location} onSave={location => void save(() => saveGardenLocation(garden, location))} />
      </div>}
      {section === 'share' && garden && <GardenSharingPanel gardenId={garden.id} isOwner={isOwner} />}
      {section === 'delete' && garden && settings.onDelete && <DeleteGardenDialog inline name={garden.name}
        onPending={changePending} onCancel={() => setSection('menu')} onReload={async () => {
          await settings.onReload();
          if (mounted.current) onClose();
        }}
        onDelete={async () => {
          await settings.onDelete?.(garden);
          if (mounted.current) onClose();
        }} />}
    </>}
  </EditorSidebar>;
}
