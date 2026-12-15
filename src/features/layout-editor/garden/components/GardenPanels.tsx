import type { BedClipboard } from '@/features/layout-editor/bed/hooks/useBedClipboard';
import type { GardenLayout } from '@/features/layout-editor/garden/hooks/useGardenLayout';
import type { GardenPanel } from '@/features/layout-editor/garden/types/gardenPanel';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Sheet } from '@/shared/ui/Sheet';

import { GardenActions } from './GardenActions';
import type { GardenPanelActions } from './GardenActions';

type GardenPanelsProps = {
  panel: GardenPanel | null;
  onPanelChange: (panel: GardenPanel | null) => void;
  layout: GardenLayout;
  selectedBedId: string | null;
  clipboard: BedClipboard;
  /** The bed a correction is limited to; locked, when the garden changed elsewhere, holds its changes until Reload. */
  garden: { bedScope?: string; locked?: boolean };
  actions: GardenPanelActions;
};

/** The More sheet of the garden editor. */
export function GardenPanels({
  panel,
  onPanelChange,
  layout,
  selectedBedId,
  clipboard,
  garden,
  actions,
}: GardenPanelsProps) {
  const { bedScope, locked = false } = garden;
  const { t } = useI18n();
  if (panel !== 'actions') return null;
  const selected = layout.beds.find((bed) => bed.id === selectedBedId);
  const title = selected
    ? `${selected.name} · ${selected.widthCm} × ${selected.lengthCm} cm`
    : t('editor.moreGardenActions');
  return (
    <Sheet key={panel} title={title} onClose={() => onPanelChange(null)}>
      <GardenActions
        selected={selected}
        clipboard={clipboard}
        bedScope={bedScope}
        locked={locked}
        actions={actions}
        onPanelChange={onPanelChange}
      />
    </Sheet>
  );
}
