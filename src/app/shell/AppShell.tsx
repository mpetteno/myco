import { useState } from 'react';

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { CardScreen } from '@/features/account/components/CardScreen';
import { CatalogueContent } from '@/features/catalogue/components/CatalogueContent';
import { GardenWorkspacePage } from '@/features/garden-workspace/components/GardenWorkspacePage';
import type { FullCalendarFrame, ShellActions } from '@/features/garden-workspace/types/workspaceTypes';
import { GardensPicker } from '@/features/gardens/components/GardensPicker';
import type { GardenWays } from '@/features/gardens/components/GardensPicker';
import { useGardens } from '@/features/gardens/hooks/useGardens';
import { useSignedInUser } from '@/shared/account/SessionProvider';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import type { EditorContext, Place } from '@/shared/navigation/address';
import { useAddress } from '@/shared/navigation/AddressProvider';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';
import { WorkspaceMenu } from '@/shared/navigation/WorkspaceMenu';
import { WorkspaceNavigationProvider } from '@/shared/navigation/WorkspaceNavigationProvider';
import { KeptScreen } from '@/shared/ui/KeptScreen';

import { NoCalendarNotice } from './NoCalendarNotice';
import { NoGardenStatus } from './NoGardenStatus';
import { useGardenHeading } from './useGardenHeading';
import { useWorkspaceDestination } from './useWorkspaceDestination';
import type { BackTarget } from './useWorkspaceDestination';

const editorBackKeys: Record<EditorContext, TranslationKey> = {
  garden: 'common.backToGarden',
  bed: 'common.backToBed',
};

export function AppShell() {
  const { t } = useI18n();
  const userId = useSignedInUser().id;
  const store = useGardens(userId);
  const phoneLayout = usePhoneLayout();
  const settled = !store.loading && !store.error;
  const { destination, behind, catalogueVisited, list, openList, closeList, navigate, back, showGarden } =
    useWorkspaceDestination(store.active?.id);
  const { place } = useAddress();
  const [editorContext, setEditorContext] = useState<EditorContext>('garden');
  const catalogueOpen = destination === 'catalogue';
  const calendarOpen = destination === 'calendar';
  const backLabel = t(backLabelKey(behind, !!store.active, editorContext));
  // The list opens on the form for a new garden while there is none to choose.
  const showList = () => openList(store.gardens.length === 0 ? 'newGarden' : 'gardens');

  // After the open garden is deleted or left: the list if other gardens remain, else the empty start.
  async function closeActiveGarden(garden: SavedGarden, close: (garden: SavedGarden) => Promise<void>) {
    await close(garden);
    if (store.gardens.some((item) => item.id !== garden.id)) openList();
    else closeList();
  }
  const open = store.active;
  const openPage = open ? `${open.id}:${store.editorVersion}` : undefined;
  useGardenHeading(openPage, list !== 'closed', store.loading);
  const shell: ShellActions = {
    onSaved: store.updateListed,
    onReload: async () => {
      if (open) await store.choose(open.id);
    },
    onDiscardChanges: store.retry,
    onEditorContextChange: setEditorContext,
    onChooseGardens: showList,
    onDeleteGarden: (garden) => closeActiveGarden(garden, store.remove),
    onLeaveGarden: (garden) => closeActiveGarden(garden, store.leave),
  };
  const ways: GardenWays = {
    onChoose: async (id) => {
      await store.choose(id);
      closeList();
    },
    onCreate: async (document, id) => {
      await store.create(document, id);
      closeList();
    },
    onImported: (garden) => {
      store.open(garden);
      closeList();
    },
  };
  const fullCalendar: FullCalendarFrame = { active: calendarOpen, onBack: back, onShowGarden: showGarden, backLabel };
  return (
    <WorkspaceNavigationProvider
      destination={destination}
      onNavigate={navigate}
      calendarAvailable={!!store.active && settled}
      helpBack={list === 'closed' ? pageBackKey(place, editorContext) : 'gardens.back'}
    >
      {/* Keep the editor draft mounted: the active document may predate its latest autosave. */}
      <KeptScreen shown={!catalogueOpen} prefix="hidden-gardens-" screen="gardens">
        <ScreenShownScope value={!catalogueOpen}>
          {open && settled ? (
            <GardenWorkspacePage
              key={openPage}
              garden={open}
              active={list === 'closed' && !catalogueOpen}
              shell={shell}
              fullCalendar={fullCalendar}
            />
          ) : (
            <CardScreen
              title={store.loading ? t('gardens.loading') : t('gardens.yours')}
              actions={<WorkspaceMenu phoneMenu={phoneLayout} onChooseGardens={settled ? showList : undefined} />}
            >
              <NoGardenStatus
                loading={store.loading}
                error={store.error}
                hasGardens={store.gardens.length > 0}
                missing={store.missing}
                onRetry={store.retry}
                onChoose={showList}
                onCreate={() => openList('newGarden')}
                onImported={ways.onImported}
              />
            </CardScreen>
          )}
          {list !== 'closed' && (
            <GardensPicker
              gardens={store.gardens}
              currentId={store.active?.id}
              list={list}
              onList={(next) => (next === 'closed' ? closeList() : openList(next))}
              withoutCalendars={<NoCalendarNotice />}
              onRefresh={store.refresh}
              ways={ways}
            />
          )}
        </ScreenShownScope>
      </KeptScreen>
      <KeptScreen shown={destination === 'catalogue'} prefix="hidden-catalogue-" screen="catalogue">
        <ScreenShownScope value={catalogueOpen}>
          {catalogueVisited && <CatalogueContent backLabel={backLabel} onBack={back} />}
        </ScreenShownScope>
      </KeptScreen>
    </WorkspaceNavigationProvider>
  );
}

// Back names the screen it returns to: the calendar, the catalogue, the open garden's editor or the gardens.
function backLabelKey(behind: BackTarget, hasActive: boolean, editorContext: EditorContext): TranslationKey {
  if (behind === 'calendar') return 'calendar.back';
  if (behind === 'catalogue') return 'catalogue.cancel';
  if (hasActive && behind !== 'list') return editorBackKeys[editorContext];
  return 'gardens.back';
}

// Names the page shown, as the address and the editor say.
function pageBackKey(place: Place, editorContext: EditorContext): TranslationKey {
  if (place.screen === 'catalogue') return 'catalogue.cancel';
  if (place.screen === 'calendar') return 'calendar.back';
  if (place.screen !== 'garden') return 'gardens.back';
  if (editorContext === 'bed') return editorBackKeys.bed;
  if (place.view === 'seedbed') return 'phone.backToSeedbed';
  return place.draftId === undefined ? editorBackKeys.garden : 'draft.back';
}
