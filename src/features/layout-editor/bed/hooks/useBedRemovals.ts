/*
 * Removing or replanting an area, removing a mulch layer or a crop of a mixture from the bed editor: nothing is asked
 * first, and the Undo message says what went. Undo selects the area again and gives the focus to
 * what came back. A removed area leaves the focus on the drawing; a removed layer or crop leaves it
 * in its list (`area/utils/listItemFocus.ts`). A change of several
 * areas at once says so the same way. Deleting every area asks first, and says nothing after. See
 * docs/areas.md, "Editor".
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

/** The editing core, how the page brings something of an area back, and the page's Undo message. */
export type BedRemovalOptions = {
  readonly core: BedPlanEditor;
  readonly restoreArea: (id: string, restore: () => void) => void;
  readonly showUndo: (message: UndoMessage) => void;
};

/** The plan's changes, with each removal saying what it removed. */
export function useBedRemovals({ core, restoreArea, showUndo }: BedRemovalOptions): BedPlanActions {
  const { act, history, plan } = core;
  const canvasId = useScopedId('bed-area-canvas');
  // Pressed in a later render than the one that showed the message.
  const latest = useLatest({ undo: history.undo, restoreArea });
  const drawing = () => document.getElementById(canvasId);

  // Says what was removed from `area`; `item` is the layer or the crop, when it was not the area itself.
  function said(key: TranslationKey, area: PlanArea, item?: string) {
    showUndo({
      message: { key },
      onUndo: () => latest.current.restoreArea(area.id, () => latest.current.undo()),
      focus: () => (item === undefined ? null : shownItemButton(item, 'remove')) ?? drawing(),
    });
  }
  // The control pressed goes with what it removed, so the drawing takes the focus; or, on a phone, the
  // title of the page that is still open over it, as the summary after every area went.
  function removeThenDrawing(change: () => void) {
    flushSync(change);
    focusIfShown(document.querySelector<HTMLElement>('dialog[open] :is(h1, h2)') ?? drawing());
  }
  // The form goes with the change of the areas chosen in it.
  function changeTogether(key: TranslationKey, ids: readonly string[], change: () => void) {
    removeThenDrawing(change);
    showUndo({
      message: { key, values: { count: ids.length } },
      onUndo: () => latest.current.undo(),
      focus: drawing,
    });
  }
  return {
    ...act,
    removeAllAreas: () => removeThenDrawing(act.removeAllAreas),
    removeSelected: () => {
      if (!plan.selected) return;
      removeThenDrawing(act.removeSelected);
      said('editor.areaRemoved', plan.selected);
    },
    replantSelected: () => {
      if (!plan.selected) return;
      removeThenDrawing(act.replantSelected);
      said('editor.areaReplanted', plan.selected);
    },
    removeCrop: (id) => {
      act.removeCrop(id);
      if (plan.selected) said('editor.cropRemoved', plan.selected, id);
    },
    staggerAreas: (turns) => {
      const key = [...turns.values()].some(Boolean) ? 'editor.turnsSet' : 'editor.turnsRemoved';
      changeTogether(key, [...turns.keys()], () => act.staggerAreas(turns));
    },
    clearAreas: (ids, tool, spent) => {
      const key = tool === 'clearPlants' ? 'editor.plantsCleared' : 'editor.mulchCleared';
      changeTogether(key, ids, () => act.clearAreas(ids, tool, spent));
    },
    replantPlaces: (places) =>
      changeTogether('editor.placesReplanted', [...places.values()].flat(), () => act.replantPlaces(places)),
    mulch: {
      ...act.mulch,
      removeLayer: (id) => {
        act.mulch.removeLayer(id);
        if (plan.selected) said('editor.layerRemoved', plan.selected, id);
      },
      layOnAreas: (ids, laid) => changeTogether('editor.mulchLaid', ids, () => act.mulch.layOnAreas(ids, laid)),
    },
  };
}
