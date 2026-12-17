import { GardenAdvice } from '@/features/advice/components/GardenAdvice';
import { ComposterDetails } from '@/features/composters/components/ComposterDetails';
import { ComposterForm } from '@/features/composters/components/ComposterForm';
import { GardenSettingsPanel } from '@/features/garden-workspace/components/header/GardenSettingsPanel';
import { BedForm } from '@/features/layout-editor/bed/components/inspector/BedForm';
import type { GardenEditorModel } from '@/features/layout-editor/garden/types/gardenEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';
import { SidebarPanel } from '@/shared/ui/SidebarPanel';

import { gardenCanvasId } from './GardenCanvas';
import { GardenSummaryPanel } from './GardenSummaryPanel';

type Props = { editor: GardenEditorModel };

/** The side panels beside the garden canvas: summary, advice, settings, new bed, composters and history. */
export function GardenEditorSidebars({ editor }: Props) {
  const { t } = useI18n();
  const { layout, view, flags, session, garden, scopeBed, selectedComposter } = editor;
  const close = () => view.setPanel(null);
  // Someone who may not edit composters reads one in a panel, on a phone too.
  const ComposterPanel = flags.canEditComposters ? EditorSidebar : SidebarPanel;
  const advice = session.advice;
  return (
    <>
      {flags.summaryOpen && <GardenSummaryPanel garden={layout} bed={editor.bedRecap} onClose={close} />}
      {flags.adviceOpen && advice && (
        <GardenAdvice
          garden={{ ...layout, location: garden.location }}
          scope={{ gardenId: garden.id, revision: session.historyRevision ?? '' }}
          selectedBedId={view.selectedBedId}
          selection={editor.adviceSelection}
          draft={{
            session: advice,
            source: editor.adviceSource,
            saving: !editor.active || editor.persistence.status.state === 'saving',
            saveFailed: editor.persistence.status.state === 'error',
            saveConflict: editor.persistence.status.state === 'error' && editor.persistence.status.conflict,
          }}
          onClose={close}
          onOpenBed={(id, areaId, date) => {
            editor.setAdviceSelection({ bedId: id, areaId, date });
            editor.handlers.showBed(id, { areaId, date });
          }}
        />
      )}
      {flags.settingsOpen && (
        <GardenSettingsPanel
          settings={session.settings}
          size={
            !scopeBed && !editor.locked ? { dimensions: layout.dimensions, onApply: layout.applyDimensions } : undefined
          }
          onClose={close}
          onPendingChange={editor.setSettingsPending}
        />
      )}
      {flags.addOpen && (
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
                const error = layout.saveBed(details, undefined, (id) => {
                  view.setSelectedBedId(id);
                  view.setResizingBedId(id);
                });
                if (!error) view.setPanel(null);
                return error;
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
              layout.saveComposter(details, undefined, (id) => {
                view.setSelectedBedId(id);
                view.setPanel('composter');
              })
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
              bin={selectedComposter}
              beds={layout.beds}
              onSave={(details) => layout.saveComposter(details, selectedComposter.id)}
              onRemove={() => {
                layout.deleteComposter(selectedComposter.id);
                editor.handlers.selectBed(null);
              }}
            />
          ) : (
            <ComposterDetails bin={selectedComposter} beds={layout.beds} />
          )}
        </ComposterPanel>
      )}
      {view.historyOpen && session.draftHistory?.render(editor.historyScope, () => view.setHistoryOpen(false))}
    </>
  );
}
