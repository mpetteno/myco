/*
 * Removing an area, a mulch layer or a crop of a mixture from the bed editor: nothing is asked
 * first, and the Undo message says what went. Undo selects the area again and gives the focus to
 * what came back. A removed area leaves the focus on the drawing; a removed layer or crop leaves it
 * in its list (`area/utils/listItemFocus.ts`). Deleting every area asks first, and says nothing after. See docs/areas.md, "Editor".
 */

import { flushSync } from 'react-dom';

import type { PlanArea } from '@/domain/layout/areaPlan';
import { shownItemButton } from '@/features/layout-editor/area/utils/listItemFocus';
import type { BedPlanActions, BedPlanEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { useLatest } from '@/shared/hooks/useLatest';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useScopedId } from '@/shared/ui/FieldScope';
import { focusIfShown } from '@/shared/ui/focusIfShown';
import type { UndoMessage } from '@/shared/ui/undoMessages';

/** The editing core, how the page selects an area, and the page's Undo message. */
export type BedRemovalOptions = {
  readonly core: BedPlanEditor;
  readonly selectArea: (id: string) => void;
  readonly showUndo: (message: UndoMessage) => void;
};

/** The plan's changes, with each removal saying what it removed. */
export function useBedRemovals({ core, selectArea, showUndo }: BedRemovalOptions): BedPlanActions {
  const { act, history, plan } = core;
  const canvasId = useScopedId('bed-area-canvas');
  // Pressed in a later render than the one that showed the message.
  const latest = useLatest({ undo: history.undo, selectArea });
  const drawing = () => document.getElementById(canvasId);

  // Says what was removed from `area`; `item` is the layer or the crop, when it was not the area itself.
  function said(key: TranslationKey, area: PlanArea, item?: string) {
    showUndo({
      message: { key },
      onUndo: () => {
        latest.current.undo();
        latest.current.selectArea(area.id);
      },
      focus: () => (item === undefined ? null : shownItemButton(item, 'remove')) ?? drawing(),
    });
  }
  // The control pressed goes with what it removed, so the drawing takes the focus.
  function removeThenDrawing(remove: () => void) {
    flushSync(remove);
    focusIfShown(drawing());
  }
  return {
    ...act,
    removeAllAreas: () => removeThenDrawing(act.removeAllAreas),
    removeSelected: () => {
      if (!plan.selected) return;
      removeThenDrawing(act.removeSelected);
      said('editor.areaRemoved', plan.selected);
    },
    removeCrop: (id) => {
      act.removeCrop(id);
      if (plan.selected) said('editor.cropRemoved', plan.selected, id);
    },
    mulch: {
      ...act.mulch,
      removeLayer: (id) => {
        act.mulch.removeLayer(id);
        if (plan.selected) said('editor.layerRemoved', plan.selected, id);
      },
    },
  };
}
