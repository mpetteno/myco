import { useState } from 'react';

import { MAX_AREAS } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { useCameraHandle } from '@/features/canvas/hooks/useCanvasCamera';
import { AreaPlanCanvas } from '@/features/layout-editor/area/components/AreaPlanCanvas';
import type { AreaFocus } from '@/features/layout-editor/area/components/AreaPlanCanvas';
import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { BedCanvasToolbar } from './BedCanvasToolbar';

type Props = {
  bed: Bed;
  editor: BedEditor;
  /** Whether the garden changed elsewhere: the drawing is read-only until Reload, while the camera still moves. */
  locked: boolean;
  tools: {
    /** Stops every edit: while the editor leaves, a workflow runs, or the garden changed elsewhere. */
    disabled: boolean;
    settingsOpen: boolean;
    onSettings: () => void;
    onAddArea: () => void;
    onCloseHistory: (() => void) | undefined;
  };
  onSelectArea: (id: string | null, options?: { activate?: boolean }) => void;
};

/** The bed's areas on the canvas, with the toolbar that moves the camera and adds or resizes areas. */
export function BedPageCanvas({ bed, editor, locked, tools, onSelectArea }: Props) {
  const { t } = useI18n();
  const handle = useCameraHandle();
  const [panning, setPanning] = useState(false);
  const { draft } = editor;
  // Pan stops resizing, and Add area and Resize stop the pan.
  const camera = {
    handle,
    panning,
    togglePan: () => {
      setPanning(!panning);
      editor.setResizing(false);
    },
  };
  function focusArea(focus: AreaFocus) {
    handle.focus(focus.id);
  }
  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <BedCanvasToolbar
        camera={camera}
        focusId={draft.selected?.id}
        state={{ resizing: editor.resizing, settingsOpen: tools.settingsOpen }}
        access={{
          disabled: editor.leaving,
          editDisabled: tools.disabled,
          canAdd: draft.plan.areas.length < MAX_AREAS,
        }}
        actions={{
          onAdd: () => {
            setPanning(false);
            tools.onAddArea();
          },
          onSettings: tools.onSettings,
          onResize: () => {
            tools.onCloseHistory?.();
            setPanning(false);
            editor.setResizing(!editor.resizing);
          },
        }}
      />
      <div className="relative min-w-0 flex-1">
        <AreaPlanCanvas
          bed={bed}
          plan={draft.plan}
          selection={{ selectedId: draft.selectedId, onSelect: onSelectArea, keyboard: true }}
          handlers={{ onBounds: draft.bounds, onOpenArea: focusArea }}
          camera={camera}
          mode={{ resizing: editor.resizing && !locked, readOnly: locked }}
        />
        {!draft.plan.areas.length && (
          <p className="pointer-events-none absolute inset-x-4 top-16 rounded-lg bg-white/90 p-3 text-center text-sm dark:bg-stone-900/90">
            {t('editor.emptyAreas')}
          </p>
        )}
      </div>
    </div>
  );
}
