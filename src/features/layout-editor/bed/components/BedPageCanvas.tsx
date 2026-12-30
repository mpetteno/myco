import { useState } from 'react';

import type { Bed } from '@/domain/layout/bed';
import { useCameraHandle } from '@/features/canvas/hooks/useCameraControls';
import { AreaPlanCanvas } from '@/features/layout-editor/area/components/AreaPlanCanvas';
import type {
  AreaCanvasHandlers,
  AreaCanvasMode,
  AreaCanvasSelection,
} from '@/features/layout-editor/area/components/AreaPlanCanvas';
import type { BedPlanActions, BedPlanView } from '@/features/layout-editor/bed/hooks/useBedEditor';
import type { BedCanvasTools } from '@/features/layout-editor/bed/hooks/useBedPage';
import type { ChosenTogether } from '@/features/layout-editor/bed/hooks/useChosenTogether';
import { useEnteredTurns } from '@/features/layout-editor/bed/hooks/useEnteredTurns';
import { chosenPlaces, pickedPlaces, toggledPlace } from '@/features/layout-editor/bed/utils/replanting';
import type { PlantCanvasSelection } from '@/features/layout-editor/planting/utils/plantSelection';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { BedCanvasToolbar } from './BedCanvasToolbar';

type Props = {
  bed: Bed;
  plan: BedPlanView;
  act: BedPlanActions;
  /** Whether the garden changed elsewhere: the drawing is read-only until Reload, while the camera still moves. */
  locked: boolean;
  /** Stops the camera and resizing while the editor leaves. */
  leaving: boolean;
  tools: BedCanvasTools;
  together: ChosenTogether;
};

// What the drawing says several areas are chosen for.
const chosenTitles = {
  mulch: 'editor.mulchAreas',
  turns: 'editor.turnsAreas',
  clearPlants: 'editor.clearPlantsAreas',
  clearMulch: 'editor.clearMulchAreas',
  replant: 'editor.replantPlaces',
} as const;

/** The bed's areas on the canvas, with the toolbar that moves the camera and adds or resizes areas. */
export function BedPageCanvas({ bed, plan, act, locked, leaving, tools, together }: Props) {
  const { t } = useI18n();
  const handle = useCameraHandle();
  const { turnsOf } = useEnteredTurns(together);
  const [panning, setPanning] = useState(false);
  // Pan stops resizing, and Add area and Resize stop the pan.
  const camera = {
    handle,
    panning,
    togglePan: () => {
      setPanning(!panning);
      act.setResizing(false);
    },
  };
  // Planting again chooses empty places: a tap on one takes it, and another leaves it out.
  const places = chosenPlaces(together.entered.places, plan.emptyPlaces);
  const selection: AreaCanvasSelection = {
    selectedId: plan.selectedId,
    onSelect: tools.chooseArea,
    onSelectAlso: locked ? undefined : together.chooseAlso,
    chosenIds: together.tool ? together.ids : undefined,
    showTurns: together.tool === 'turns',
    chosenTitle: together.tool ? t(chosenTitles[together.tool]) : undefined,
    chosenText: together.tool === 'replant' ? t('editor.choosePlaces', { count: places.length }) : undefined,
    keyboard: true,
    enterOpens: tools.choosingOpensFields,
  };
  const replanting: PlantCanvasSelection | undefined =
    together.tool === 'replant' && !locked
      ? {
          picked: pickedPlaces(places),
          empty: plan.emptyPlaces,
          onToggle: (place) => together.enter({ places: toggledPlace(places, place) }),
        }
      : undefined;
  const handlers: AreaCanvasHandlers = { onBounds: act.setAreaBounds, onOpenArea: (focus) => handle.focus(focus.id) };
  const mode: AreaCanvasMode = {
    resizing: plan.resizing && !locked,
    readOnly: locked,
    lockedPlants: plan.lockedPlants,
  };
  // The turns entered show before they are applied; the drawing changes nothing meanwhile.
  const drawnPlan = !selection.showTurns
    ? plan.shownPlan
    : {
        ...plan.shownPlan,
        areas: plan.shownPlan.areas.map((area) =>
          area.kind === 'rows' && together.ids.includes(area.id) ? { ...area, succession: turnsOf(area) } : area,
        ),
      };
  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <BedCanvasToolbar
        camera={camera}
        plan={plan}
        tools={tools}
        together={together}
        leaving={leaving}
        onAdd={() => {
          setPanning(false);
          tools.addArea();
        }}
        onResize={() => {
          setPanning(false);
          act.setResizing(!plan.resizing);
        }}
      />
      <div className="relative min-w-0 flex-1">
        <AreaPlanCanvas
          bed={bed}
          plan={drawnPlan}
          preview={plan.preview}
          selection={selection}
          handlers={handlers}
          camera={camera}
          mode={mode}
          plantSelection={replanting}
        />
        {!plan.areaPlan.areas.length && (
          <p className="pointer-events-none absolute inset-x-4 top-16 rounded-lg bg-white/90 p-3 text-center text-sm dark:bg-stone-900/90">
            {t('editor.emptyAreas')}
          </p>
        )}
      </div>
    </div>
  );
}
