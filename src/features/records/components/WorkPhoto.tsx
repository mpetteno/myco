import { useState } from 'react';

import type { PhotographedWork } from '@/domain/calendar/workPhotos';
import { useWorkPhoto } from '@/features/records/hooks/useWorkPhoto';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { LazyPhoto } from '@/shared/photos/LazyPhoto';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';

import { WorkPhotoSheet } from './WorkPhotoSheet';

type Props = {
  gardenId: string;
  work: PhotographedWork;
  /** The title of the work. */
  name: string;
  disabled: boolean;
};

/** The photo of work done, and the button that adds or changes it. */
export function WorkPhoto({ gardenId, work, name, disabled }: Props) {
  const { t } = useI18n();
  const { path, loaded, failed } = useWorkPhoto(gardenId, work);
  // The photo the work had when the form opened, which the save names.
  const [editing, setEditing] = useState<{ readonly seen: string | undefined }>();
  if (failed) return <StatusText alert>{t('photo.loadFailed')}</StatusText>;
  if (!loaded) return null;
  return (
    <div className="space-y-2">
      <LazyPhoto path={path} name={name} />
      <div className="w-fit">
        <Button
          variant="secondary"
          disabled={disabled}
          aria-label={t(path ? 'photo.changeOf' : 'photo.addTo', { name })}
          onClick={() => setEditing({ seen: path })}
        >
          {t(path ? 'photo.change' : 'photo.add')}
        </Button>
      </div>
      {editing && (
        <WorkPhotoSheet
          gardenId={gardenId}
          work={work}
          name={name}
          seen={editing.seen}
          onClose={() => setEditing(undefined)}
        />
      )}
    </div>
  );
}
