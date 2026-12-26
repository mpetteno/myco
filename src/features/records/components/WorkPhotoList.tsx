import { useState } from 'react';

import type { PhotographedWork } from '@/domain/calendar/workPhotos';
import { useWorkPhotos } from '@/features/records/hooks/useWorkPhotos';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { LazyPhoto } from '@/shared/photos/LazyPhoto';
import { photoName } from '@/shared/photos/photoName';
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

/** The photos of work done, and the button that adds or changes them. */
export function WorkPhotoList({ gardenId, work, name, disabled }: Props) {
  const { t } = useI18n();
  const { paths, loaded, failed } = useWorkPhotos(gardenId, work);
  // The photos the work had when the form opened, which the save names.
  const [editing, setEditing] = useState<{ readonly seen: readonly string[] }>();
  if (failed) return <StatusText alert>{t('photo.loadFailed')}</StatusText>;
  if (!loaded) return null;
  const some = paths.length > 0;
  return (
    <div className="space-y-2">
      {some && (
        <ul className={paths.length > 1 ? 'grid grid-cols-2 items-center gap-2' : undefined}>
          {paths.map((path, index) => (
            <li key={path} className="min-w-0">
              <LazyPhoto path={path} name={photoName(name, index, paths.length)} />
            </li>
          ))}
        </ul>
      )}
      <div className="w-fit">
        <Button
          variant="secondary"
          disabled={disabled}
          aria-label={t(some ? 'photo.changeOf' : 'photo.addTo', { name })}
          onClick={() => setEditing({ seen: paths })}
        >
          {t(some ? 'photo.change' : 'photo.add')}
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
