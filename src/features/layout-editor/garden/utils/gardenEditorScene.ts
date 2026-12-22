/*
 * What the garden editor shows, worked out on each render from its view state and the saved
 * layout: the selected bed or composter, the bed being edited, the open panels and what may be
 * changed. A bed-scoped editor (correcting one recorded bed) shows only that bed's selection.
 * The selected bed is found here once, for every part.
 */

import type { Bed } from '@/domain/layout/bed';
import type { Composter } from '@/domain/layout/composter';
import type { GardenEditorFlags } from '@/features/layout-editor/garden/types/gardenEditor';
import type { GardenLayout, GardenPersistence } from '@/features/layout-editor/garden/types/gardenLayout';
import type { DraftHistoryScope, GardenSession } from '@/features/layout-editor/garden/types/gardenSession';
import type { GardenViewState } from '@/features/layout-editor/garden/utils/gardenView';

/** The beds and composter in play this render, and the flags that follow from them. */
export type GardenEditorScene = {
  readonly selectedBed: Bed | undefined;
  readonly shownSelection: Bed | undefined;
  readonly selectedComposter: Composter | undefined;
  readonly editingBed: Bed | undefined;
  readonly bedRecap: Bed | undefined;
  readonly historyScope: DraftHistoryScope;
  readonly flags: GardenEditorFlags;
};

/** Works out the editor's scene from its state. */
export function gardenEditorScene(
  view: GardenViewState,
  layout: GardenLayout,
  session: GardenSession,
  persistence: GardenPersistence,
): GardenEditorScene {
  const { selectedId, panel } = view;
  const scopeBed = session.kind === 'correction' ? session.bedId : undefined;
  const selectedBed = layout.beds.find((bed) => bed.id === selectedId);
  const shownSelection = !scopeBed || scopeBed === selectedId ? selectedBed : undefined;
  // Composters are placed while correcting the recorded garden as a whole.
  const canEditComposters = !scopeBed && session.kind === 'correction' && !persistence.locked;
  const bedActionsInSidebar = !!shownSelection && !scopeBed;
  const bedRecap = panel === 'bed-recap' ? selectedBed : undefined;
  return {
    selectedBed,
    shownSelection,
    selectedComposter: layout.composters?.find((bin) => bin.id === selectedId),
    editingBed: layout.beds.find((bed) => bed.id === view.editingBedId),
    bedRecap,
    historyScope: selectedBed ? { kind: 'bed', bed: selectedBed } : { kind: 'garden' },
    flags: {
      canEditComposters,
      addComposterOpen: panel === 'add-composter' && canEditComposters,
      bedActionsInSidebar,
      showMore: !bedActionsInSidebar && (!!shownSelection || session.kind === 'correction'),
      summaryOpen: panel === 'recap' || !!bedRecap,
      settingsOpen: panel === 'settings',
      adviceOpen: session.kind === 'draft' && !!session.advice && panel === 'advice',
      addOpen: panel === 'add',
    },
  };
}
