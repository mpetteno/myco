import type { Bed } from '@/domain/layout/bed';
import type { BedClipboard } from '@/features/layout-editor/garden/hooks/useBedClipboard';
import type { GardenPanel } from '@/features/layout-editor/garden/types/gardenPanel';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Sheet } from '@/shared/ui/Sheet';
import { formatSize } from '@/shared/units/length';

import { GardenActions } from './GardenActions';
import type { GardenPanelActions } from './GardenActions';

type GardenMoreSheetProps = {
  panel: GardenPanel | null;
  onClose: () => void;
  /** The selected bed, if a bed is selected. */
  selected: Bed | undefined;
  clipboard: BedClipboard;
  /** The bed a correction is limited to. */
  bedScope: string | undefined;
  /** Whether the garden changed elsewhere, which holds its changes until Reload. */
  locked: boolean;
  actions: GardenPanelActions;
};

/** The More sheet of the garden editor. */
export function GardenMoreSheet({
  panel,
  onClose,
  selected,
  clipboard,
  bedScope,
  locked,
  actions,
}: GardenMoreSheetProps) {
  const { t, locale } = useI18n();
  if (panel !== 'more') return null;
  const title = selected ? `${selected.name} · ${formatSize(selected, locale)}` : t('editor.moreGardenActions');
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
