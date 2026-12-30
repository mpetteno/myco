import type { ReactNode } from 'react';

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { SettingsSection } from '@/features/layout-editor/garden/types/gardenSettings';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = {
  /** The garden's size can be changed on this screen. */
  canResize: boolean;
  garden: SavedGarden | undefined;
  /** The signed-in user owns the garden: only the owner renames, relocates and deletes it, and only an editor leaves it. */
  owner: boolean;
  onSection: (section: SettingsSection) => void;
  onRename: (garden: SavedGarden) => void;
  /** The export of the garden, which its owner and its editors may make. */
  exportAction: ReactNode;
};

export function GardenSettingsMenu({ canResize, garden, owner, onSection, onRename, exportAction }: Props) {
  const { t } = useI18n();
  return (
    <div className="space-y-3">
      {canResize && (
        <Button variant="secondary" onClick={() => onSection('size')}>
          {t('editor.gardenSize')}
        </Button>
      )}
      {garden && (
        <>
          {owner && (
            <>
              <Button variant="secondary" onClick={() => onRename(garden)}>
                {t('editor.renameGarden')}
              </Button>
              <Button variant="secondary" onClick={() => onSection('location')}>
                {t('location.title')}
              </Button>
            </>
          )}
          <Button variant="secondary" onClick={() => onSection('share')}>
            {t('editor.shareGarden')}
          </Button>
          {exportAction}
          {owner ? (
            <Button variant="danger" onClick={() => onSection('delete')}>
              {t('editor.deleteGarden')}
            </Button>
          ) : (
            <Button variant="danger" onClick={() => onSection('leave')}>
              {t('editor.leaveGarden')}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
