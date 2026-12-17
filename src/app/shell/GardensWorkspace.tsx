import { useState } from 'react';

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { AuthShell } from '@/features/account/components/AuthShell';
import { CatalogueContent } from '@/features/catalogue/components/CatalogueContent';
import { CatalogueImportOffer } from '@/features/catalogue/transfer/components/CatalogueImportOffer';
import { GardenTimelinePage } from '@/features/garden-workspace/components/GardenTimelinePage';
import { GardensPicker } from '@/features/gardens/components/GardensPicker';
import { useGardens } from '@/features/gardens/hooks/useGardens';
import { useSignedInUser } from '@/shared/account/SessionProvider';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import type { EditorContext } from '@/shared/navigation/address';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { WorkspaceNavigation } from '@/shared/navigation/WorkspaceNavigation';
import { FieldScope } from '@/shared/ui/FieldScope';
import { Sheet } from '@/shared/ui/Sheet';

import { NoGardenStatus } from './NoGardenStatus';
import { useWorkspaceDestination } from './useWorkspaceDestination';
import type { BackTarget } from './useWorkspaceDestination';

const editorBackKeys: Record<EditorContext, TranslationKey> = {
  garden: 'workspace.backGarden',
  bed: 'workspace.backBed',
};

export function GardensWorkspace() {
  const { t } = useI18n();
  const userId = useSignedInUser().id;
  const store = useGardens(userId);
  const phone = usePhoneLayout();
  const settled = !store.loading && !store.error;
  const { destination, behind, catalogueVisited, picking, setPicking, navigate, back, showGarden } =
    useWorkspaceDestination(store.active?.id);
  const [creatingGarden, setCreatingGarden] = useState(false);
  const [editorContext, setEditorContext] = useState<EditorContext>('garden');
  const [changing, setChanging] = useState(false);
  const catalogueOpen = destination === 'catalogue';
  const calendarOpen = destination === 'calendar';
  const backLabel = t(backLabelKey(behind, !!store.active, editorContext));

  function openPicker() {
    setCreatingGarden(false);
    setPicking(true);
  }
  function openCreateForm() {
    setCreatingGarden(true);
    setPicking(true);
  }
  // After the open garden is deleted or left: the list if other gardens remain, else the empty start.
  async function closeActiveGarden(garden: SavedGarden, close: (garden: SavedGarden) => Promise<void>) {
    await close(garden);
    setPicking(store.gardens.some((item) => item.id !== garden.id));
    setCreatingGarden(false);
  }
  return (
    <WorkspaceNavigation destination={destination} onNavigate={navigate} calendarAvailable={!!store.active && settled}>
      {/* Keep the editor draft mounted: the active document may predate its latest autosave. */}
      <FieldScope prefix={catalogueOpen ? 'hidden-gardens-' : ''}>
        <div data-workspace-screen="gardens" hidden={catalogueOpen} inert={catalogueOpen}>
          <ScreenShownScope value={!catalogueOpen}>
            {store.active && settled ? (
              <GardenTimelinePage
                key={`${store.active.id}:${store.editorVersion}`}
                garden={store.active}
                onEditorContextChange={setEditorContext}
                onSaved={store.remember}
                active={!picking && !catalogueOpen}
                pickerOpen={picking || catalogueOpen}
                fullCalendar={{ active: calendarOpen, onBack: back, onShowGarden: showGarden, backLabel }}
                onOpenCalendar={() => navigate('calendar')}
                onChooseGardens={openPicker}
                onDeleteGarden={(garden) => closeActiveGarden(garden, store.remove)}
                onLeaveGarden={(garden) => closeActiveGarden(garden, store.leave)}
                onReload={() => store.choose(store.active!.id)}
                onDiscardChanges={store.retry}
              />
            ) : (
              <AuthShell
                title={store.loading ? t('workspace.loadingGardens') : t('workspace.yourGardens')}
                back={
                  phone
                    ? {
                        label: t('catalogue.backToGardens'),
                        onClick: openPicker,
                        disabled: store.loading || !!store.error,
                      }
                    : undefined
                }
                actions={<WorkspaceNav phoneMenu={phone} onChooseGardens={settled ? openPicker : undefined} />}
              >
                <NoGardenStatus
                  loading={store.loading}
                  error={store.error}
                  hasGardens={store.gardens.length > 0}
                  missing={store.missing}
                  onRetry={store.retry}
                  onChoose={openPicker}
                  onCreate={openCreateForm}
                />
              </AuthShell>
            )}
            {picking && (
              <Sheet
                title={
                  creatingGarden || !store.gardens.length ? t('workspace.createGarden') : t('workspace.yourGardens')
                }
                dismissible={!changing}
                onClose={() => setPicking(false)}
                phone={{ full: creatingGarden || !store.gardens.length }}
              >
                <GardensPicker
                  gardens={store.gardens}
                  currentId={store.active?.id}
                  userId={userId}
                  onRefresh={store.refresh}
                  onPendingChange={setChanging}
                  creating={{
                    initial: creatingGarden,
                    onChange: setCreatingGarden,
                    withoutCalendars: <CatalogueImportOffer />,
                  }}
                  onChoose={async (id) => {
                    await store.choose(id);
                    setPicking(false);
                  }}
                  onCreate={async (document, id) => {
                    await store.create(document, id);
                    setPicking(false);
                  }}
                />
              </Sheet>
            )}
          </ScreenShownScope>
        </div>
      </FieldScope>
      <FieldScope prefix={destination !== 'catalogue' ? 'hidden-catalogue-' : ''}>
        <div data-workspace-screen="catalogue" hidden={destination !== 'catalogue'} inert={destination !== 'catalogue'}>
          <ScreenShownScope value={catalogueOpen}>
            {catalogueVisited && <CatalogueContent backLabel={backLabel} onBack={back} />}
          </ScreenShownScope>
        </div>
      </FieldScope>
    </WorkspaceNavigation>
  );
}

// Back names the screen it returns to: the calendar, the catalogue, the open garden's editor or the gardens.
function backLabelKey(behind: BackTarget, hasActive: boolean, editorContext: EditorContext): TranslationKey {
  if (behind === 'calendar') return 'calendar.back';
  if (behind === 'catalogue') return 'catalogue.cancel';
  if (hasActive && behind !== 'list') return editorBackKeys[editorContext];
  return 'catalogue.backToGardens';
}
