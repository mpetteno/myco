import type { ReactNode } from 'react';

import { CanvasNavigation } from '@/features/canvas/components/CanvasNavigation';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { GardenEditorModel } from '@/features/layout-editor/garden/types/gardenEditor';
import { messageText } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { GardenBedTools } from './GardenBedTools';
import { GardenCanvas } from './GardenCanvas';

type Props = { editor: GardenEditorModel; feedback: ReactNode };

/** The garden editor's canvas with its camera and bed tools, and the save, clipboard and resize messages over it. */
export function GardenEditorCanvas({ editor, feedback }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { layout, view, send, viewActions, flags, shownSelection, correctionBedId, clipboard, host } = editor;
  const camera = { handle: editor.camera, panning: view.panning, togglePan: () => send({ type: 'panToggled' }) };
  const resizing = !!view.resizingId && view.resizingId === view.selectedId;
  return (
    <div inert={host.busy || editor.settingsPending} className="flex min-h-0 min-w-0 flex-1">
      <CanvasNavigation
        scope="garden"
        camera={camera}
        focusId={shownSelection?.id ?? editor.selectedComposter?.id}
        composterSelected={!!editor.selectedComposter}
        disabled={false}
        actions={
          <GardenBedTools
            selection={{
              name: shownSelection?.name,
              resizing,
              onEdit: () => {
                if (shownSelection) viewActions.editBed(shownSelection.id);
              },
              onResize: viewActions.toggleResize,
              onMore: flags.bedActionsInSidebar ? () => viewActions.togglePanel('more') : undefined,
            }}
            add={{
              open: flags.addBedOpen,
              composterOpen: flags.addComposterOpen,
              canAdd: !!layout.dimensions && !correctionBedId,
              canPaste: clipboard.canPaste,
              onAdd: () => viewActions.togglePanel('add-bed'),
              onAddComposter: flags.canEditComposters ? () => viewActions.togglePanel('add-composter') : undefined,
              onPaste: () => viewActions.pasteWith(clipboard.paste),
            }}
            editable={!editor.locked}
          />
        }
      />
      <div className="relative min-h-0 min-w-0 flex-1">
        <div className="pointer-events-none absolute inset-x-2 top-2 z-30 max-h-[70%] space-y-2 overflow-y-auto [&>*]:pointer-events-auto [&>*]:rounded-lg [&>*]:shadow-lg">
          {feedback}
          <div
            className={
              clipboard.feedback.text
                ? 'flex items-center justify-between gap-2 bg-white px-3 py-1 text-sm dark:bg-stone-900'
                : 'sr-only'
            }
          >
            <p role={clipboard.feedback.error ? 'alert' : 'status'}>{clipboard.feedback.text}</p>
            {clipboard.feedback.text && (
              <button
                type="button"
                className="min-h-11 cursor-pointer px-2 underline"
                onClick={clipboard.feedback.dismiss}
              >
                {t('editor.dismiss')}
              </button>
            )}
          </div>
        </div>
        <p
          role="status"
          className="pointer-events-none absolute inset-x-2 bottom-2 z-20 rounded-lg border border-amber-300 bg-amber-50/95 px-3 py-2 text-sm text-amber-950 shadow-lg empty:sr-only dark:border-amber-800 dark:bg-amber-950/95 dark:text-amber-100"
        >
          {view.resizeError && messageText(t, view.resizeError, display.entry)}
        </p>
        <GardenCanvas
          dimensions={layout.dimensions}
          beds={layout.beds}
          composters={layout.composters}
          selection={{ selectedId: view.selectedId, onSelect: viewActions.select }}
          camera={camera}
          handlers={{
            onMoveBed: (id, position) => {
              if (!correctionBedId || correctionBedId === id) layout.moveBed(id, position);
            },
            onMoveComposter: flags.canEditComposters ? layout.moveComposter : undefined,
            onResizeBed: (id, bounds) => {
              if (!correctionBedId || correctionBedId === id) layout.resizeBed(id, bounds);
            },
            onResizeBlocked: (message) => send({ type: 'resizeRefused', message }),
            onEditBed: viewActions.editBed,
          }}
          mode={{
            showDimensions: true,
            resizing: resizing && !editor.locked,
            correctionBedId,
            // A garden changed elsewhere: beds still open, to read, until Reload.
            readOnly: editor.locked,
            allowReadOnlyOpen: true,
          }}
        />
      </div>
    </div>
  );
}
