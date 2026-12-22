import type { Bed } from '@/domain/layout/bed';
import type { BedClipboard } from '@/features/layout-editor/bed/hooks/useBedClipboard';
import type { GardenPanel } from '@/features/layout-editor/garden/types/gardenPanel';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Sheet } from '@/shared/ui/Sheet';

import { GardenActions } from './GardenActions';
import type { GardenPanelActions } from './GardenActions';

type GardenPanelsProps = {
  panel: GardenPanel | null;
  onClose: () => void;
  /** The selected bed, if a bed is selected. */
  selected: Bed | undefined;
  clipboard: BedClipboard;
  /** The bed a correction is limited to; locked, when the garden changed elsewhere, holds its changes until Reload. */
  garden: { bedScope?: string; locked?: boolean };
  actions: GardenPanelActions;
};

/** The More sheet of the garden editor. */
export function GardenPanels({ panel, onClose, selected, clipboard, garden, actions }: GardenPanelsProps) {
  const { bedScope, locked = false } = garden;
  const { t } = useI18n();
  if (panel !== 'actions') return null;
  const title = selected
    ? `${selected.name} · ${selected.widthCm} × ${selected.lengthCm} cm`
    : t('editor.moreGardenActions');
  return (
    <Sheet key={panel} title={title} onClose={onClose}>
      <GardenActions
        selected={selected}
        clipboard={clipboard}
        bedScope={bedScope}
        locked={locked}
        actions={actions}
        onClose={onClose}
      />
    </Sheet>
  );
}
