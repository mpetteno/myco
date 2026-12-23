import { GardenAdvice } from '@/features/advice/components/GardenAdvice';
import { ComposterDetailsPanel } from '@/features/composters/components/ComposterDetailsPanel';
import { ComposterForm } from '@/features/composters/components/ComposterForm';
import { BedForm } from '@/features/layout-editor/bed/components/inspector/BedForm';
import type { GardenEditorModel } from '@/features/layout-editor/garden/types/gardenEditor';
import { invalidError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';
import { SidebarPanel } from '@/shared/ui/SidebarPanel';

import { gardenCanvasId } from './GardenCanvas';
import { GardenSettingsPanel } from './GardenSettingsPanel';
import { GardenSummaryPanel } from './GardenSummaryPanel';

type Props = { editor: GardenEditorModel };

/** The side panels beside the garden canvas: summary, advice, settings, new bed, composters and history. */
export function GardenEditorSidebars({ editor }: Props) {
  const { t } = useI18n();
  const { layout, view, send, flags, draft, garden, correctionBedId, selectedComposter, advicePlanning } = editor;
  const close = () => send({ type: 'panelClosed' });
  // Someone who may not edit composters reads one in a panel, on a phone too.
  const ComposterPanel = flags.canEditComposters ? EditorSidebar : SidebarPanel;
  return (
    <>
      {flags.summaryOpen && <GardenSummaryPanel garden={layout} bed={editor.summaryBed} onClose={close} />}
      {flags.adviceOpen && advicePlanning && (
        <GardenAdvice
          garden={{ ...layout, location: garden.location }}
          requester={{ gardenId: garden.id, recordsRevision: draft?.recordsRevision ?? '' }}
          selectedBedId={view.selectedId}
          selection={view.adviceSelection}
          draft={advicePlanning}
          onClose={close}
          onOpenBed={(id, areaId, date) => send({ type: 'bedShown', id, advice: { areaId, date } })}
        />
      )}
      {flags.settingsOpen && (
        <GardenSettingsPanel
          settings={draft?.settings}
          size={
            !correctionBedId && !editor.locked
              ? { dimensions: layout.dimensions, onApply: layout.applyDimensions }
              : undefined
          }
          saving={editor.settingsSave}
          onClose={close}
        />
      )}
      {flags.addBedOpen && (
        <EditorSidebar
          id="garden-add-bed"
          title={t('editor.addBed')}
          focusTarget="garden-add-bed-button"
          onClose={close}
        >
          <fieldset disabled={editor.locked} className="contents">
            <BedForm
              showHeading={false}
              onSave={(details) => {
                return layout.saveBed(details, undefined, (id) => send({ type: 'bedAdded', id }));
              }}
            />
          </fieldset>
        </EditorSidebar>
      )}
      {flags.addComposterOpen && (
        <EditorSidebar
          id="garden-add-composter"
          title={t('composter.add')}
          focusTarget="garden-add-composter-button"
          onClose={close}
        >
          <ComposterForm
            beds={layout.beds}
            onSave={(details) =>
              invalidError(layout.saveComposter(details, undefined, (id) => send({ type: 'composterAdded', id })))
            }
          />
        </EditorSidebar>
      )}
      {view.panel === 'composter' && selectedComposter && (
        <ComposterPanel
          id="garden-composter"
          title={flags.canEditComposters ? t('composter.edit') : selectedComposter.name}
          focusTarget={gardenCanvasId}
          onClose={close}
        >
          {flags.canEditComposters ? (
            <ComposterForm
              key={selectedComposter.id}
              composter={selectedComposter}
              beds={layout.beds}
              onSave={(details) => invalidError(layout.saveComposter(details, selectedComposter.id))}
              onRemove={() => {
                layout.deleteComposter(selectedComposter.id);
                // What was typed goes with the composter.
                send({ type: 'selected', id: null, target: undefined, openDetails: false });
              }}
            />
          ) : (
            <ComposterDetailsPanel composter={selectedComposter} beds={layout.beds} />
          )}
        </ComposterPanel>
      )}
      {view.historyOpen && draft?.draftHistory?.render(editor.historyScope, () => send({ type: 'historyClosed' }))}
    </>
  );
}
