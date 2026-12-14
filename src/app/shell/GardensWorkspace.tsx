import { useCallback, useLayoutEffect, useState } from 'react';

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { AuthShell } from '@/features/account/components/AuthShell';
import { CataloguePage } from '@/features/catalogue/components/CataloguePage';
import { GardenTimelinePage } from '@/features/garden-workspace/components/GardenTimelinePage';
import { GardensPicker } from '@/features/gardens/components/GardensPicker';
import { useGardens } from '@/features/gardens/hooks/useGardens';
import type { EditorContext } from '@/features/gardens/utils/workspaceSession';
import { readDestination, writeDestination } from '@/features/gardens/utils/workspaceSession';
import type { AppUser } from '@/shared/account/appUser';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { WorkspaceNavigation } from '@/shared/navigation/WorkspaceNavigation';
import type { Destination } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { FieldScope } from '@/shared/ui/FieldScope';
import { Hint } from '@/shared/ui/Hint';
import { Sheet } from '@/shared/ui/Sheet';

export function GardensWorkspace({ user }: { user: AppUser }) {
  const { t } = useI18n();
  const store = useGardens(user.id);
  const phone = usePhoneLayout();
  const [picking, setPicking] = useState(false);
  const [creatingGarden, setCreatingGarden] = useState(false);
  const [editorContext, setEditorContext] = useState<EditorContext>('garden');
  const [latestGarden, setLatestGarden] = useState<SavedGarden>();
  const rememberCurrentState = useCallback((garden: SavedGarden) => setLatestGarden(garden), []);
  const calendarGarden =
    latestGarden?.id === store.active?.id ? latestGarden : store.active ? { ...store.active, beds: [] } : undefined;
  const [changing, setChanging] = useState(false);
  const [requestedDestination, setDestination] = useState<Destination>(() => readDestination(user.id));
  const calendarUnavailable = requestedDestination === 'calendar' && !store.active;
  const destination = calendarUnavailable ? 'gardens' : requestedDestination;
  const catalogueOpen = destination === 'catalogue';
  const calendarOpen = destination === 'calendar';
  const [catalogueVisited, setCatalogueVisited] = useState(catalogueOpen);
  const [trail, setTrail] = useState<readonly { destination: Destination; picking: boolean }[]>([]);
  const previous = trail.at(-1);
  const backLabel =
    previous?.destination === 'calendar'
      ? t('calendar.back')
      : previous?.destination === 'catalogue'
        ? t('catalogue.cancel')
        : store.active && !previous?.picking
          ? t(
              editorContext === 'garden'
                ? 'workspace.backGarden'
                : editorContext === 'bed'
                  ? 'workspace.backBed'
                  : 'workspace.backArea',
            )
          : t('catalogue.backToGardens');

  // The calendar needs an open garden. Once the gardens have loaded without one, the request is dropped.
  if (calendarUnavailable && !store.loading && !store.error) setDestination('gardens');
  useLayoutEffect(() => {
    if (!calendarUnavailable) writeDestination(user.id, destination);
  }, [user.id, destination, calendarUnavailable]);

  function navigate(next: Destination) {
    if (next === destination) return;
    setTrail([...trail, { destination, picking }]);
    setPicking(false);
    if (next === 'catalogue') setCatalogueVisited(true);
    setDestination(next);
  }
  function back() {
    setTrail(trail.slice(0, -1));
    setDestination(previous?.destination ?? 'gardens');
    setPicking(previous?.picking ?? false);
  }
  function openPicker() {
    setCreatingGarden(false);
    setPicking(true);
  }
  async function deleteActiveGarden(garden: SavedGarden) {
    await store.remove(garden);
    setLatestGarden(undefined);
    setTrail([]);
    setDestination('gardens');
    setCreatingGarden(false);
    setPicking(store.gardens.some((item) => item.id !== garden.id));
  }
  return (
    <WorkspaceNavigation
      destination={destination}
      onNavigate={navigate}
      user={user}
      calendarAvailable={!!store.active && !store.loading && !store.error}
    >
      {/* Keep the editor draft mounted: the active document may predate its latest autosave. */}
      <FieldScope prefix={catalogueOpen ? 'hidden-gardens-' : ''}>
        <div data-workspace-screen="gardens" hidden={catalogueOpen} inert={catalogueOpen}>
          {store.active && !store.loading && !store.error ? (
            <GardenTimelinePage
              key={`${store.active.id}:${store.editorVersion}`}
              user={user}
              garden={store.active}
              onCurrentState={rememberCurrentState}
              onEditorContextChange={setEditorContext}
              onSaved={store.remember}
              active={!picking && !catalogueOpen}
              pickerOpen={picking || catalogueOpen}
              fullCalendar={{ active: calendarOpen, onBack: back, backLabel }}
              onOpenCalendar={() => navigate('calendar')}
              onChooseGardens={openPicker}
              onDeleteGarden={deleteActiveGarden}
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
              actions={
                <WorkspaceNav
                  phoneMenu={phone}
                  onChooseGardens={!store.loading && !store.error ? openPicker : undefined}
                />
              }
            >
              {store.loading ? (
                <p role="status">{t('workspace.loading')}</p>
              ) : store.error ? (
                <>
                  <ErrorText role="alert">{store.error}</ErrorText>
                  <Button onClick={store.retry}>{t('translation.retry')}</Button>
                </>
              ) : (
                <>
                  <Hint size="sm">{t('workspace.firstGarden')}</Hint>
                  <Button onClick={openPicker}>{t('workspace.createFirstGarden')}</Button>
                  <Button variant="secondary" onClick={store.retry}>
                    {t('workspace.refreshGardens')}
                  </Button>
                </>
              )}
            </AuthShell>
          )}
          {picking && (
            <Sheet
              title={creatingGarden || !store.gardens.length ? t('workspace.createGarden') : t('workspace.yourGardens')}
              phoneFull={creatingGarden || !store.gardens.length}
              dismissible={!changing}
              onClose={() => setPicking(false)}
            >
              <GardensPicker
                gardens={store.gardens}
                currentId={store.active?.id}
                userId={user.id}
                onRefresh={store.refresh}
                onPendingChange={setChanging}
                onCreatingChange={setCreatingGarden}
                onChoose={async (id) => {
                  await store.choose(id);
                  setPicking(false);
                }}
                onCreate={async (document) => {
                  await store.create(document);
                  setPicking(false);
                }}
              />
            </Sheet>
          )}
        </div>
      </FieldScope>
      <FieldScope prefix={destination !== 'catalogue' ? 'hidden-catalogue-' : ''}>
        <div data-workspace-screen="catalogue" hidden={destination !== 'catalogue'} inert={destination !== 'catalogue'}>
          {catalogueVisited && (
            <CataloguePage userId={user.id} backLabel={backLabel} onBack={back} garden={calendarGarden ?? undefined} />
          )}
        </div>
      </FieldScope>
    </WorkspaceNavigation>
  );
}
