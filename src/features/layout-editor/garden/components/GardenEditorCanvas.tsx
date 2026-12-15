import type { ReactNode } from 'react';

import { CanvasNavigation } from '@/features/layout-editor/camera/components/CanvasNavigation';
import type { GardenEditorModel } from '@/features/layout-editor/garden/types/gardenEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { GardenBedTools } from './GardenBedTools';
import { GardenCanvas } from './GardenCanvas';

type Props = { editor: GardenEditorModel; feedback: ReactNode };

/** The garden editor's canvas with its camera and bed tools, and the save, clipboard and resize messages over it. */
export function GardenEditorCanvas({ editor, feedback }: Props) {
  const { t } = useI18n();
  const { layout, view, canvas, handlers, flags, shownSelection, scopeBed, clipboard, session } = editor;
  return (
    <div inert={session.busy || editor.settingsPending} className="flex min-h-0 min-w-0 flex-1">
      <CanvasNavigation
        scope="Garden"
        selected={!!shownSelection || !!editor.selectedComposter}
        composterSelected={!!editor.selectedComposter}
        panning={canvas.panning}
        disabled={false}
        onCamera={canvas.moveCamera}
        onPan={() => {
          canvas.setPanning(!canvas.panning);
          view.setResizingBedId(null);
        }}
        actions={
          <GardenBedTools
            selection={{
              name: shownSelection?.name,
              resizing: !!view.resizingBedId && view.resizingBedId === view.selectedBedId,
              onEdit: () => {
                if (shownSelection) handlers.editBed(shownSelection.id);
              },
              onResize: handlers.toggleBedResize,
              onMore: flags.bedActionsInSidebar ? () => handlers.openPanel('actions') : undefined,
            }}
            add={{
              open: flags.addOpen,
              composterOpen: flags.addComposterOpen,
              canAdd: !!layout.dimensions && !scopeBed,
              canPaste: clipboard.canPaste,
              onAdd: () => handlers.openPanel('add'),
              onAddComposter: flags.canEditComposters ? () => handlers.openPanel('add-composter') : undefined,
              onPaste: () => {
                view.setHistoryOpen(false);
                view.setPanel(null);
                clipboard.paste();
              },
            }}
            editable={!editor.locked}
          />
        }
      />
      <div className="relative min-h-0 min-w-0 flex-1">
        <div className="pointer-events-none absolute inset-x-2 top-2 z-30 max-h-[70%] space-y-2 overflow-y-auto [&>*]:pointer-events-auto [&>*]:rounded-lg [&>*]:shadow-lg">
          {feedback}
          {clipboard.feedback.text && (
            <div className="flex items-center justify-between gap-2 bg-white px-3 py-1 text-sm dark:bg-stone-900">
              <p role={clipboard.feedback.error ? 'alert' : 'status'}>{clipboard.feedback.text}</p>
              <button
                type="button"
                className="min-h-11 cursor-pointer px-2 underline"
                onClick={clipboard.dismissFeedback}
              >
                {t('editor.dismiss')}
              </button>
            </div>
          )}
        </div>
        {canvas.resizeError && (
          <p
            role="status"
            className="pointer-events-none absolute inset-x-2 bottom-2 z-20 rounded-lg border border-amber-300 bg-amber-50/95 px-3 py-2 text-sm text-amber-950 shadow-lg dark:border-amber-800 dark:bg-amber-950/95 dark:text-amber-100"
          >
            {canvas.resizeError}
          </p>
        )}
        <GardenCanvas
          dimensions={layout.dimensions}
          beds={layout.beds}
          composters={layout.composters}
          selection={{ selectedId: view.selectedBedId, onSelect: handlers.selectObject }}
          camera={{ command: canvas.cameraCommand, panning: canvas.panning }}
          handlers={{
            onMoveBed: (id, position) => {
              if (!scopeBed || scopeBed === id) layout.moveBed(id, position);
            },
            onMoveComposter: flags.canEditComposters ? layout.moveComposter : undefined,
            onResizeBed: (id, bounds) => {
              if (!scopeBed || scopeBed === id) layout.resizeBed(id, bounds);
            },
            onResizeBlocked: canvas.setResizeError,
            onEditBed: handlers.editBed,
            // The editor always has the garden's size, so it never asks to set it up.
            onSetup: () => {},
          }}
          mode={{
            showDimensions: true,
            resizing: view.resizingBedId === view.selectedBedId && !!view.selectedBedId && !editor.locked,
            editableBedId: scopeBed,
            // A garden changed elsewhere: beds still open, to read, until Reload.
            readOnly: editor.locked,
            allowReadOnlyOpen: true,
          }}
        />
      </div>
    </div>
  );
}
