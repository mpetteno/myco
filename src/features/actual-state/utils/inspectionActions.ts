/*
 * What the Actual state page does on a click: open and close its panels, select and inspect
 * garden objects, steer the camera, and add, move, edit or remove composters on today's record.
 */

import type { ComponentProps } from 'react';

import type { BedPosition } from '@/domain/layout/bedMovement';
import { composterBounds, getComposterMovePosition, saveComposterInLayout } from '@/domain/layout/composter';
import type { InspectionScene } from '@/features/actual-state/hooks/useInspectionScene';
import type { InspectionProps, InspectionScreen } from '@/features/actual-state/types/inspectionPage';
import type { ComposterForm } from '@/features/composters/components/ComposterForm';
import type { CameraCommand } from '@/features/layout-editor/camera/utils/planCamera';
import type { Translator } from '@/shared/i18n/i18n';

/** The page's handlers for its garden, bed and panels. */
export type GardenActions = {
  readonly closeCalendar: () => void;
  readonly showSummary: () => void;
  readonly selectGardenObject: (id: string | null, options: { activate: boolean }) => void;
  readonly inspectBed: (id: string) => void;
  readonly selectBedArea: (id: string | null) => void;
  readonly moveCamera: (action: CameraCommand['action']) => void;
};

/** The page's handlers for composters. */
export type ComposterActions = {
  readonly start: () => void;
  readonly save: ComponentProps<typeof ComposterForm>['onSave'];
  readonly move: (id: string, proposed: BedPosition) => void;
  /** Absent unless an existing composter is being edited and can be saved. */
  readonly remove?: () => void;
};

/** Builds the handlers for the garden, the bed in focus and the page's panels. */
export function gardenActions(scene: InspectionScene, { navigation, calendar }: InspectionProps): GardenActions {
  const { document, bed, panels, bedTools } = scene;
  const closeCalendar = () => {
    if (calendar.panel) calendar.onClose();
  };
  return {
    closeCalendar,
    showSummary: () => {
      closeCalendar();
      if (bed) bedTools.show({ tool: 'summary', open: !scene.summaryActive });
      else panels.setPanel((current) => (current === 'summary' ? undefined : 'summary'));
    },
    selectGardenObject: (id, { activate }) => {
      if (activate && id && document?.composters?.some((bin) => bin.id === id) && !calendar.reviewing) {
        closeCalendar();
        panels.setPanel('composter');
      } else if (panels.panel === 'composter' || panels.panel === 'edit-composter' || panels.panel === 'add-composter')
        panels.setPanel(undefined);
      if (Boolean(id) !== Boolean(panels.selected) && panels.panel === 'summary') panels.setPanel(undefined);
      panels.setSelected(id);
    },
    inspectBed: (id) => {
      panels.setPanel(undefined);
      navigation.onBedFocus(document?.beds.find((item) => item.id === id));
    },
    selectBedArea: (id) => {
      if (id !== null) {
        closeCalendar();
        bedTools.show({ tool: 'area', open: true });
      } else if (bedTools.tool === 'area') bedTools.clear();
    },
    moveCamera: (action) =>
      panels.setCommand((previous) => ({
        action,
        targetId: panels.selected ?? undefined,
        revision: (previous?.revision ?? 0) + 1,
      })),
  };
}

/** Builds the handlers that change today's composters. */
export function composterActions(
  scene: InspectionScene,
  garden: InspectionScreen['garden'],
  t: Translator,
): ComposterActions {
  const { document, editingComposter, saveComposters, panels } = scene;
  return {
    start: () => {
      panels.newComposterId.current = crypto.randomUUID();
      panels.setSelected(null);
      panels.setPanning(false);
      panels.setPanel('add-composter');
    },
    save: (details) => {
      const id = editingComposter?.id ?? panels.newComposterId.current;
      if (!saveComposters || !id) return t('composter.unavailable');
      const layout = document ?? { ...garden, beds: [] };
      const result = saveComposterInLayout(layout, details, { id, editing: !!editingComposter }, t);
      if (result.error !== undefined) return result.error;
      return saveComposters(
        result.composters,
        editingComposter
          ? { kind: 'edited', bin: details, previous: editingComposter }
          : { kind: 'added', bin: details },
      );
    },
    move: (id, proposed) => {
      if (!document?.composters || !saveComposters) return;
      const bin = document.composters.find((item) => item.id === id);
      if (!bin) return;
      const position = getComposterMovePosition(composterBounds(bin), proposed, [
        ...document.beds,
        ...document.composters.map(composterBounds),
      ]);
      if (!position || (position.xCm === bin.xCm && position.yCm === bin.yCm)) return;
      void saveComposters(
        document.composters.map((item) => (item.id === id ? { ...item, ...position } : item)),
        { kind: 'moved', bin },
        { inBanner: true },
      );
    },
    remove: removeAction(scene),
  };
}

// Removes the composter being edited; offered only for an existing composter that can be saved.
function removeAction({
  document,
  editingComposter,
  saveComposters,
  panels,
}: InspectionScene): (() => void) | undefined {
  if (!editingComposter || !saveComposters) return undefined;
  return () => {
    panels.setRemoveError(null);
    void saveComposters(
      (document?.composters ?? []).filter((bin) => bin.id !== editingComposter.id),
      { kind: 'removed', bin: editingComposter },
    ).then(panels.setRemoveError);
  };
}
