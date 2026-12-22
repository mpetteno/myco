/*
 * What the garden editor shows, worked out on each render from its view state and the saved
 * layout: the selected bed or composter, the bed being edited, the open panels and what may be
 * changed. A bed-scoped editor (correcting one recorded bed) shows only that bed's selection.
 * The selected bed is found here once, for every part.
 */

import type { Bed } from '@/domain/layout/bed';
import type { Composter } from '@/domain/layout/composter';
import type { GardenEditorFlags } from '@/features/layout-editor/garden/types/gardenEditor';
import type { DraftHistoryScope, GardenEditorHost } from '@/features/layout-editor/garden/types/gardenEditorHost';
import type { GardenLayout, GardenPersistence } from '@/features/layout-editor/garden/types/gardenLayout';
import type { GardenViewState } from '@/features/layout-editor/garden/utils/gardenView';

/** The beds and composter in play this render, and the flags that follow from them. */
export type EditorSelection = {
  readonly selectedBed: Bed | undefined;
  readonly shownSelection: Bed | undefined;
  readonly selectedComposter: Composter | undefined;
  readonly editingBed: Bed | undefined;
  readonly summaryBed: Bed | undefined;
  readonly historyScope: DraftHistoryScope;
  readonly flags: GardenEditorFlags;
};

/** Works out the editor's selection from its state. */
export function editorSelection(
  view: GardenViewState,
  layout: GardenLayout,
  host: GardenEditorHost,
  persistence: GardenPersistence,
): EditorSelection {
  const { selectedId, panel } = view;
  const correctionBedId = host.kind === 'correction' ? host.correctionBedId : undefined;
  const selectedBed = layout.beds.find((bed) => bed.id === selectedId);
  const shownSelection = !correctionBedId || correctionBedId === selectedId ? selectedBed : undefined;
  // Composters are placed while correcting the recorded garden as a whole.
  const canEditComposters = !correctionBedId && host.kind === 'correction' && !persistence.locked;
  const bedActionsInSidebar = !!shownSelection && !correctionBedId;
  const summaryBed = panel === 'bed-summary' ? selectedBed : undefined;
  return {
    selectedBed,
    shownSelection,
    selectedComposter: layout.composters?.find((composter) => composter.id === selectedId),
    editingBed: layout.beds.find((bed) => bed.id === view.editingBedId),
    summaryBed,
    historyScope: selectedBed ? { kind: 'bed', bed: selectedBed } : { kind: 'garden' },
    flags: {
      canEditComposters,
      addComposterOpen: panel === 'add-composter' && canEditComposters,
      bedActionsInSidebar,
      showMore: !bedActionsInSidebar && (!!shownSelection || host.kind === 'correction'),
      summaryOpen: panel === 'summary' || !!summaryBed,
      settingsOpen: panel === 'settings',
      adviceOpen: host.kind === 'draft' && !!host.advice && panel === 'advice',
      addBedOpen: panel === 'add-bed',
    },
  };
}
