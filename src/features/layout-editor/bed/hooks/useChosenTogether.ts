/*
 * The areas chosen together on the drawing or in a list, to mulch them, to plant them in turns or to
 * take their plants or their mulch away, and what was entered for them, which a phone keeps while it
 * shows the drawing. Going from one tool to another keeps the areas the other can change. The tool
 * that plants empty places again chooses places, not areas: they are entered here too.
 * See docs/areas.md, "Several areas at once".
 */

import { useState } from 'react';

import type { AreaPlan } from '@/domain/layout/areaPlan';
import type { EmptyPlace } from '@/domain/layout/emptyPlaces';
import type { MulchLayer, PresentMulch } from '@/domain/layout/mulchPlan';
import type { Succession } from '@/domain/layout/succession';
import type { ChoosingTool } from '@/features/layout-editor/bed/utils/bedPanel';
import { changedBy } from '@/features/layout-editor/bed/utils/chosenAreas';

/** The layers entered for the areas chosen, undefined until one is changed, and what becomes of the mulch there. */
export type EnteredMulch = { readonly layers?: readonly MulchLayer[]; readonly present: PresentMulch };

/**
 * What was entered for the areas chosen, by tool; a number of the turns left empty is the catalogue's.
 * `spentOnly` takes out the plants that stand dead or at the end of their cycle, and leaves the others.
 * `places` are the empty places chosen to plant again.
 */
export type EnteredTogether = {
  readonly mulch: EnteredMulch;
  readonly turns?: Partial<Succession>;
  readonly spentOnly?: boolean;
  readonly places?: readonly EmptyPlace[];
};

/** The areas chosen together, and what was entered for them. */
export type ChosenTogether = {
  /** What they are chosen for, or null while one area is selected at a time. */
  readonly tool: ChoosingTool | null;
  /** Those chosen that the tool can change. */
  readonly ids: readonly string[];
  readonly entered: EnteredTogether;
  readonly enter: (values: Partial<EnteredTogether>) => void;
  readonly choose: (ids: readonly string[]) => void;
  /** Chooses one more area, or leaves it out. */
  readonly toggleArea: (id: string) => void;
  /** One more area, chosen on the drawing: starts choosing, with the selected area too, for the tool used last. */
  readonly chooseAlso: (id: string) => void;
  /** Starts choosing for a tool, from the areas chosen or the selected one, or stops. */
  readonly toggle: (tool: ChoosingTool) => void;
};

/** The plan as it is shown, the tool the panel shows, and how the panel starts and stops choosing. */
export type ChosenTogetherOptions = {
  readonly plan: AreaPlan;
  readonly selectedId: string | undefined;
  readonly tool: ChoosingTool | null;
  /** Opens a tool, and runs `choose` once a changed form was dealt with. */
  readonly start: (tool: ChoosingTool, choose: () => void) => void;
  readonly stop: () => void;
};

const nothingEntered: EnteredTogether = { mulch: { present: 'keep' } };

/** Chooses several areas for one tool of the panel. */
export function useChosenTogether({ plan, selectedId, tool, start, stop }: ChosenTogetherOptions): ChosenTogether {
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const [entered, setEntered] = useState(nothingEntered);
  const [lastTool, setLastTool] = useState<ChoosingTool>('mulch');
  const selectedIds = selectedId === undefined ? [] : [selectedId];
  // Undo can take away an area chosen here.
  const ids = chosen.filter((id) => plan.areas.some((area) => area.id === id && changedBy(tool, area, entered)));
  function toggleArea(id: string) {
    if (ids.includes(id)) setChosen(ids.filter((item) => item !== id));
    else setChosen([...ids, id]);
  }
  function open(next: ChoosingTool, first: readonly string[]) {
    start(next, () => {
      setLastTool(next);
      if (tool) return;
      setChosen(first);
      setEntered(nothingEntered);
    });
  }
  return {
    tool,
    ids,
    entered,
    enter: (values) => setEntered((now) => ({ ...now, ...values })),
    choose: (next) => setChosen(next),
    toggleArea,
    chooseAlso: (id) => (tool ? toggleArea(id) : open(lastTool, [...new Set([...selectedIds, id])])),
    toggle: (next) => (tool === next ? stop() : open(next, selectedIds)),
  };
}
