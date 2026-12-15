import { useCallback, useState } from 'react';

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { AuthShell } from '@/features/account/components/AuthShell';
import { CatalogueContent } from '@/features/catalogue/components/CatalogueContent';
import { GardenTimelinePage } from '@/features/garden-workspace/components/GardenTimelinePage';
import { GardensPicker } from '@/features/gardens/components/GardensPicker';
import { useGardens } from '@/features/gardens/hooks/useGardens';
import type { EditorContext } from '@/features/gardens/utils/workspaceSession';
import type { AppUser } from '@/shared/account/appUser';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { WorkspaceNavigation } from '@/shared/navigation/WorkspaceNavigation';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { FieldScope } from '@/shared/ui/FieldScope';
import { Hint } from '@/shared/ui/Hint';
import { Sheet } from '@/shared/ui/Sheet';

import type { TrailStep } from './useWorkspaceDestination';
import { useWorkspaceDestination } from './useWorkspaceDestination';

const editorBackKeys: Record<EditorContext, TranslationKey> = {
  garden: 'workspace.backGarden',
  bed: 'workspace.backBed',
  area: 'workspace.backArea',
};

type NoGardenStatusProps = {
  loading: boolean;
  error: string;
  /** Whether the person still has gardens, as after deleting the open one. */
  hasGardens: boolean;
  onRetry: () => void;
  onChoose: () => void;
  onCreate: () => void;
};

export function GardensWorkspace({ user }: { user: AppUser }) {
  const { t } = useI18n();
  const store = useGardens(user.id);
  const phone = usePhoneLayout();
  const settled = !store.loading && !store.error;
  const { destination, previous, catalogueVisited, picking, setPicking, navigate, back, restart } =
    useWorkspaceDestination(user.id, { hasActive: !!store.active, settled });
  const [creatingGarden, setCreatingGarden] = useState(false);
  const [editorContext, setEditorContext] = useState<EditorContext>('garden');
  const [latestGarden, setLatestGarden] = useState<SavedGarden>();
  const calendarGarden = currentGarden(latestGarden, store.active);
  const [changing, setChanging] = useState(false);
  const catalogueOpen = destination === 'catalogue';
  const calendarOpen = destination === 'calendar';
  const rememberCurrentState = useCallback((garden: SavedGarden) => setLatestGarden(garden), []);
  const backLabel = t(backLabelKey(previous, !!store.active, editorContext));

  function openPicker() {
    setCreatingGarden(false);
    setPicking(true);
  }
  function openCreateForm() {
    setCreatingGarden(true);
    setPicking(true);
  }
  async function deleteActiveGarden(garden: SavedGarden) {
    await store.remove(garden);
    setLatestGarden(undefined);
    restart(store.gardens.some((item) => item.id !== garden.id));
    setCreatingGarden(false);
  }
  return (
    <WorkspaceNavigation
      destination={destination}
      onNavigate={navigate}
      user={user}
      calendarAvailable={!!store.active && settled}
    >
      {/* Keep the editor draft mounted: the active document may predate its latest autosave. */}
      <FieldScope prefix={catalogueOpen ? 'hidden-gardens-' : ''}>
        <div data-workspace-screen="gardens" hidden={catalogueOpen} inert={catalogueOpen}>
          <ScreenShownScope value={!catalogueOpen}>
            {store.active && settled ? (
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
                actions={<WorkspaceNav phoneMenu={phone} onChooseGardens={settled ? openPicker : undefined} />}
              >
                <NoGardenStatus
                  loading={store.loading}
                  error={store.error}
                  hasGardens={store.gardens.length > 0}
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
                  userId={user.id}
                  onRefresh={store.refresh}
                  onPendingChange={setChanging}
                  creating={{ initial: creatingGarden, onChange: setCreatingGarden }}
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
          {catalogueVisited && (
            <CatalogueContent
              userId={user.id}
              backLabel={backLabel}
              onBack={back}
              garden={calendarGarden ?? undefined}
            />
          )}
        </div>
      </FieldScope>
    </WorkspaceNavigation>
  );
}

// Back names the screen it returns to: the calendar, the catalogue, the open garden's editor or the gardens.
function backLabelKey(
  previous: TrailStep | undefined,
  hasActive: boolean,
  editorContext: EditorContext,
): TranslationKey {
  if (previous?.destination === 'calendar') return 'calendar.back';
  if (previous?.destination === 'catalogue') return 'catalogue.cancel';
  if (hasActive && !previous?.picking) return editorBackKeys[editorContext];
  return 'catalogue.backToGardens';
}

// The open garden as last edited, or as saved without its beds until the editor reports it.
function currentGarden(latest: SavedGarden | undefined, active: SavedGarden | null) {
  if (latest?.id === active?.id) return latest;
  return active ? { ...active, beds: [] } : undefined;
}

function NoGardenStatus({ loading, error, hasGardens, onRetry, onChoose, onCreate }: NoGardenStatusProps) {
  const { t } = useI18n();
  if (loading) return <p role="status">{t('workspace.loading')}</p>;
  if (error)
    return (
      <>
        <ErrorText role="alert">{error}</ErrorText>
        <Button onClick={onRetry}>{t('translation.retry')}</Button>
      </>
    );
  if (hasGardens)
    return (
      <>
        <Hint size="sm">{t('workspace.chooseGardenHint')}</Hint>
        <Button onClick={onChoose}>{t('workspace.chooseAGarden')}</Button>
        <Button variant="secondary" onClick={onCreate}>
          {t('workspace.createFirstGarden')}
        </Button>
      </>
    );
  return (
    <>
      <Hint size="sm">{t('workspace.firstGarden')}</Hint>
      <Button onClick={onCreate}>{t('workspace.createFirstGarden')}</Button>
      <Button variant="secondary" onClick={onRetry}>
        {t('workspace.refreshGardens')}
      </Button>
    </>
  );
}
