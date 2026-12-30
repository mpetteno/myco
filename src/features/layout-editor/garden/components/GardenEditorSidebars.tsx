import { withRecordedBedMarks } from '@/domain/layout/spentPlants';
import { GardenAdvice } from '@/features/advice/components/GardenAdvice';
import { ComposterDetailsPanel } from '@/features/composters/components/ComposterDetailsPanel';
import { ComposterForm } from '@/features/composters/components/ComposterForm';
import { BedForm } from '@/features/layout-editor/bed/components/inspector/BedForm';
import type { GardenEditorModel } from '@/features/layout-editor/garden/types/gardenEditor';
import { recordedBeds } from '@/features/layout-editor/garden/utils/bedNaming';
import { invalidError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';
import { SidebarPanel } from '@/shared/ui/SidebarPanel';

import { gardenCanvasId } from './GardenCanvas';
import { GardenSettingsPanel } from './GardenSettingsPanel';
import { GardenSummaryPanel } from './GardenSummaryPanel';

type Props = { editor: GardenEditorModel };

/** The side panels beside the garden canvas: summary, advice, settings, new bed and composters. */
export function GardenEditorSidebars({ editor }: Props) {
  const { t } = useI18n();
  const { layout, view, send, flags, draft, correctionBedId, selectedComposter } = editor;
  const close = () => send({ type: 'panelClosed' });
  // A draft shows the marks the recorded garden has on its spent plants.
  const beds = withRecordedBedMarks(layout.beds, recordedBeds(draft?.bedNames)?.beds);
  // A draft keeps the name the garden had when it was made: the summary says the name of today.
  const shown = { ...layout, beds, name: draft?.settings?.garden.name ?? layout.name };
  // Where the composters cannot be edited, one is read in a panel, on a phone too.
  const ComposterPanel = flags.canEditComposters ? EditorSidebar : SidebarPanel;
  return (
    <>
      {flags.summaryOpen && (
        <GardenSummaryPanel garden={shown} bed={beds.find(({ id }) => id === editor.summaryBed?.id)} onClose={close} />
      )}
      {flags.adviceOpen && (
        <GardenAdvice
          garden={editor.adviceGarden}
          gardenId={editor.garden.id}
          selectedBedId={view.selectedId}
          selection={view.adviceSelection}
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
    </>
  );
}
