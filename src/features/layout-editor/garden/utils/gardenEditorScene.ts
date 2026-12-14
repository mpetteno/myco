/*
 * What the garden editor shows, worked out on each render from its view state and the saved
 * layout: the selected bed or composter, the bed being edited, the open panels and what may be
 * changed. A bed-scoped editor (correcting one recorded bed) shows only that bed's selection.
 */

import type { Bed } from '@/domain/layout/bed';
import type { Composter } from '@/domain/layout/composter';
import type { DraftHistoryScope } from '@/features/drafts/hooks/draftHistory';
import type { GardenLayout } from '@/features/layout-editor/garden/hooks/useGardenLayout';
import type { GardenView } from '@/features/layout-editor/garden/hooks/useGardenView';
import type { GardenEditorFlags } from '@/features/layout-editor/garden/types/gardenEditor';
import type { GardenPersistence } from '@/features/layout-editor/garden/types/gardenEditorActions';
import type { GardenSession } from '@/features/layout-editor/garden/types/gardenSession';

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
  view: GardenView,
  layout: GardenLayout,
  session: GardenSession,
  persistence: GardenPersistence,
): GardenEditorScene {
  const { selectedBedId, panel } = view;
  const scopeBed = session.bedId;
  const selectedBed = layout.beds.find((bed) => bed.id === selectedBedId);
  const shownSelection =
    !scopeBed || scopeBed === selectedBedId ? layout.beds.find((bed) => bed.id === selectedBedId) : undefined;
  const canEditComposters = !scopeBed && !!session.correctingRecordedLayout && !persistence.status.conflict;
  const bedActionsInSidebar = !!shownSelection && !scopeBed;
  const bedRecap = panel === 'bed-recap' ? layout.beds.find((bed) => bed.id === selectedBedId) : undefined;
  return {
    selectedBed,
    shownSelection,
    selectedComposter: layout.composters?.find((bin) => bin.id === selectedBedId),
    editingBed: layout.beds.find((bed) => bed.id === view.editingBedId),
    bedRecap,
    historyScope: selectedBed ? { kind: 'bed', bed: selectedBed } : { kind: 'garden' },
    flags: {
      canEditComposters,
      addComposterOpen: panel === 'add-composter' && canEditComposters,
      bedActionsInSidebar,
      showMore: !bedActionsInSidebar && (!!shownSelection || !session.isolated || !!session.onReloadVersion),
      summaryOpen: panel === 'recap' || !!bedRecap,
      settingsOpen: panel === 'settings',
      adviceOpen: !!session.advice && panel === 'advice',
      addOpen: panel === 'add',
    },
  };
}
