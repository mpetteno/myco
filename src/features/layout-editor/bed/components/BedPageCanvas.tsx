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
};

/** The bed's areas on the canvas, with the toolbar that moves the camera and adds or resizes areas. */
export function BedPageCanvas({ bed, plan, act, locked, leaving, tools }: Props) {
  const { t } = useI18n();
  const handle = useCameraHandle();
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
  const selection: AreaCanvasSelection = {
    selectedId: plan.selectedId,
    onSelect: tools.selectArea,
    keyboard: true,
    enterOpens: tools.choosingOpensFields,
  };
  const handlers: AreaCanvasHandlers = { onBounds: act.setAreaBounds, onOpenArea: (focus) => handle.focus(focus.id) };
  const mode: AreaCanvasMode = { resizing: plan.resizing && !locked, readOnly: locked };
  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <BedCanvasToolbar
        camera={camera}
        plan={plan}
        tools={tools}
        leaving={leaving}
        onAdd={() => {
          setPanning(false);
          tools.addArea();
        }}
        onResize={() => {
          tools.closeHistory?.();
          setPanning(false);
          act.setResizing(!plan.resizing);
        }}
      />
      <div className="relative min-w-0 flex-1">
        <AreaPlanCanvas
          bed={bed}
          plan={plan.areaPlan}
          preview={plan.preview}
          selection={selection}
          handlers={handlers}
          camera={camera}
          mode={mode}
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
