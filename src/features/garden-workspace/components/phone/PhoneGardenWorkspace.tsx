import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import type { WorkEntry } from '@/domain/activities/workModel';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { wholeGarden } from '@/domain/notes/noteModel';
import type { NoteTarget } from '@/domain/notes/noteModel';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { BedFocus, GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import { GardenSettingsPanel } from '@/features/garden-workspace/components/header/GardenSettingsPanel';
import type { GardenSettingsOptions } from '@/features/garden-workspace/components/header/GardenSettingsPanel';
import { phoneDate } from '@/features/garden-workspace/utils/phoneDate';
import type { GardenWorkspaceView } from '@/features/gardens/utils/workspaceSession';
import { GardenRecap } from '@/features/layout-editor/garden/components/GardenRecap';
import { GardenNotes } from '@/features/notes/components/GardenNotes';
import { PhoneNoteActions } from '@/features/notes/components/PhoneNoteActions';
import type { PhoneNoteMode } from '@/features/notes/components/PhoneNoteActions';
import type { AppUser } from '@/shared/account/appUser';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNavigation';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { Button } from '@/shared/ui/Button';
import { FieldScope } from '@/shared/ui/FieldScope';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Sheet } from '@/shared/ui/Sheet';

import { PhoneActivityDetail } from './PhoneActivityDetail';
import { PhoneActivityList } from './PhoneActivityList';
import { PhoneAgenda } from './PhoneAgenda';
import { PhoneBedAreas } from './PhoneBedAreas';

const tabLabels = { recap: 'phone.recap', activities: 'phone.activities', notes: 'notes.title' } as const;
type Tab = keyof typeof tabLabels;
type Detail = { activityId: string } | { bedId: string };
type NoteView = { target: NoteTarget; mode: PhoneNoteMode };

type Props = {
  visible: boolean;
  active: boolean;
  user: AppUser;
  garden: SavedGarden;
  gardenName: string;
  recordedDate?: string;
  recapLoading: boolean;
  recapError: boolean;
  workLoaded: boolean;
  workError: boolean;
  entries: readonly WorkEntry[];
  seedbedEvents?: readonly SeedbedEvent[];
  plantStatistics?: (bedId?: string, areaId?: string) => ReactNode;
  targets: readonly NoteTarget[];
  externalNoteRevision: number;
  locationsUnavailable: boolean;
  today: string;
  refreshing: boolean;
  recordPending: boolean;
  settings: GardenSettingsOptions;
  onChooseGarden: () => void;
  onDrafts: () => void;
  onEditBed: (bed: BedFocus) => void;
  onCalendar: () => void;
  onRefresh: () => void;
  onMap: (view: GardenWorkspaceView, bedId?: string) => void;
  onComposter: (id: string) => void;
  loadActivity: (entry: WorkEntry) => Promise<GardenInspection>;
  onRecord: (inspection: GardenInspection) => void;
};

export function PhoneGardenWorkspace({
  visible,
  active,
  user,
  garden,
  gardenName,
  recordedDate,
  recapLoading,
  recapError,
  workLoaded,
  workError,
  entries,
  seedbedEvents,
  plantStatistics,
  targets,
  externalNoteRevision,
  locationsUnavailable,
  today,
  refreshing,
  recordPending,
  settings,
  onChooseGarden,
  onDrafts,
  onEditBed,
  onCalendar,
  onRefresh,
  onMap,
  onComposter,
  loadActivity,
  onRecord,
}: Props) {
  const { t, locale } = useI18n();
  const [tab, setTab] = useState<Tab>('recap');
  const [completed, setCompleted] = useState(false);
  const [detail, setDetail] = useState<Detail>();
  const [noteView, setNoteView] = useState<NoteView>();
  const [notesVisited, setNotesVisited] = useState(false);
  const [notesEditing, setNotesEditing] = useState(false);
  const [noteRevision, setNoteRevision] = useState(0);
  const [noteSaved, setNoteSaved] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [gardenActionsOpen, setGardenActionsOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const focusOnReturn = useRef<HTMLElement>(null);
  const detailOrigin = useRef<HTMLElement>(null);
  const noteOrigin = useRef<HTMLElement>(null);
  const recapScroll = useRef<HTMLDivElement>(null);
  const agendaScroll = useRef<HTMLDivElement>(null);
  const detailScroll = useRef<HTMLDivElement>(null);
  const noteReturnScroll = useRef<{ element: HTMLDivElement; top: number }>(null);
  const savedScroll = useRef<{ element: HTMLDivElement; top: number }>(null);
  const mainVisible = visible && !detail && !noteView;
  const notesVisible = mainVisible && tab === 'notes';
  const activeElement = () => (document.activeElement instanceof HTMLElement ? document.activeElement : null);

  useLayoutEffect(() => {
    if (!active || !visible || noteView) return;
    if (noteReturnScroll.current) {
      const { element, top } = noteReturnScroll.current;
      element.scrollTop = top;
      noteReturnScroll.current = null;
    }
    if (!detail && savedScroll.current) {
      const { element, top } = savedScroll.current;
      element.scrollTop = top;
      savedScroll.current = null;
    }
    const origin = focusOnReturn.current;
    if (origin && origin.isConnected && !origin.closest('[hidden], [inert]')) origin.focus({ preventScroll: true });
    else (detail ? detailHeading : heading).current?.focus({ preventScroll: true });
    focusOnReturn.current = null;
  }, [active, visible, tab, detail, noteView]);

  function chooseTab(next: Tab) {
    if (next === 'notes') setNotesVisited(true);
    setNoteSaved(false);
    setTab(next);
  }

  function openDetail(next: Detail) {
    const scroll = (tab === 'activities' ? agendaScroll : recapScroll).current;
    if (scroll) savedScroll.current = { element: scroll, top: scroll.scrollTop };
    detailOrigin.current = activeElement();
    setNoteSaved(false);
    setDetail(next);
  }

  function closeDetail() {
    focusOnReturn.current = detailOrigin.current;
    setDetail(undefined);
  }

  function openNotes(target: NoteTarget, mode: PhoneNoteMode, origin: HTMLElement) {
    noteOrigin.current = origin;
    const scroll = detail ? detailScroll.current : recapScroll.current;
    noteReturnScroll.current = scroll && { element: scroll, top: scroll.scrollTop };
    setNoteSaved(false);
    setNoteView({ target, mode });
  }

  function closeNotes() {
    focusOnReturn.current = noteOrigin.current;
    setNoteView(undefined);
  }

  function showMap(view: GardenWorkspaceView, bedId?: string) {
    focusOnReturn.current = activeElement();
    onMap(view, bedId);
  }

  const noteProps = {
    gardenId: garden.id,
    gardenName,
    targets,
    phone: true,
    locationsUnavailable,
    onRetryLocations: onRefresh,
    onChooseGardens: onChooseGarden,
  };
  const bedsByName = [...garden.beds].sort((a, b) => a.name.localeCompare(b.name, locale, { numeric: true }));
  const compostersByName = [...(garden.composters ?? [])].sort((a, b) =>
    a.name.localeCompare(b.name, locale, { numeric: true }),
  );
  const bed = detail && 'bedId' in detail ? garden.beds.find((item) => item.id === detail.bedId) : undefined;
  const entry = detail && 'activityId' in detail ? entries.find((item) => item.id === detail.activityId) : undefined;
  const displayWork = workLoaded && (!workError || entries.length > 0);
  const recent = entries
    .filter((item) => item.status === 'completed')
    .slice(-3)
    .reverse();
  const activityTarget =
    (entry &&
      targets.find(
        (target) => target.kind === 'area' && target.id === entry.task?.areaId && target.bedId === entry.bedId,
      )) ||
    (entry && targets.find((target) => target.kind === 'bed' && target.id === entry.bedId));
  const scrollClass = 'phone-page-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain';
  const retryWork = workError && (
    <div className="space-y-2">
      <p role="alert" className="text-sm">
        {t('phone.loadWorkFailed')}
      </p>
      <Button variant="secondary" disabled={refreshing} onClick={onRefresh}>
        {t('translation.retry')}
      </Button>
    </div>
  );
  const savedNotice = noteSaved && (
    <p role="status" className="text-sm font-medium text-green-800 dark:text-green-400">
      {t('phone.noteSaved')}
    </p>
  );
  const recentWork = displayWork && (
    <section className="space-y-2">
      <h2 className="text-base font-semibold">{t('phone.recentWork')}</h2>
      {recent.length > 0 ? (
        <>
          <PhoneActivityList entries={recent} onOpen={(item) => openDetail({ activityId: item.id })} />
          <Button
            variant="secondary"
            onClick={() => {
              setCompleted(true);
              chooseTab('activities');
            }}
          >
            {t('phone.viewCompleted')}
          </Button>
        </>
      ) : (
        <p className="text-sm">{t('phone.noCompletedWork')}</p>
      )}
    </section>
  );

  return (
    <section
      data-phone-workspace
      hidden={!visible}
      inert={!visible}
      className={`${visible ? 'flex' : 'hidden'} min-h-0 min-w-0 flex-1 flex-col bg-stone-50 ps-[env(safe-area-inset-left)] pe-[env(safe-area-inset-right)] dark:bg-stone-950`}
    >
      {!notesEditing && (
        <div hidden={!mainVisible} inert={!mainVisible} className="shrink-0 pt-[env(safe-area-inset-top)]">
          <PageHeader
            title={tab === 'recap' ? gardenName : t(tabLabels[tab])}
            headingRef={heading}
            back={{
              label: t(tab === 'recap' ? 'catalogue.backToGardens' : 'phone.backToRecap'),
              onClick: tab === 'recap' ? onChooseGarden : () => chooseTab('recap'),
            }}
            actions={
              <>
                <ThemeToggle />
                <WorkspaceNav user={user} phoneMenu onChooseGardens={onChooseGarden} onOpenCalendar={onCalendar} />
              </>
            }
          />
        </div>
      )}
      <div
        ref={recapScroll}
        hidden={!mainVisible || tab !== 'recap'}
        inert={!mainVisible || tab !== 'recap'}
        className={scrollClass}
      >
        <div className="phone-content space-y-6">
          <PhoneNoteActions target={wholeGarden} onOpen={openNotes} />
          {savedNotice}
          {retryWork}
          {recapLoading && (
            <p role="status" className="text-sm">
              {t('workspace.readingVersion')}
            </p>
          )}
          {recapError && (
            <div className="space-y-2">
              <p role="alert" className="text-sm">
                {t('phone.loadRecapFailed')}
              </p>
              <Button variant="secondary" disabled={refreshing} onClick={onRefresh}>
                {t('translation.retry')}
              </Button>
            </div>
          )}
          {recordedDate ? (
            <>
              <p className="text-sm font-medium">
                {t('workspace.effective', { date: phoneDate(recordedDate, locale) })}
              </p>
              <GardenRecap
                garden={garden}
                phone
                afterCrops={
                  <>
                    {plantStatistics?.()}
                    {recentWork}
                  </>
                }
              />
            </>
          ) : (
            <>
              {workLoaded && !workError && !recapLoading && !recapError && (
                <p className="text-sm">{t('phone.noRecordedGarden')}</p>
              )}
              {plantStatistics?.()}
              {recentWork}
            </>
          )}
          {recordedDate && garden.beds.length > 0 && (
            <section className="space-y-2">
              <h2 className="font-semibold">{t('editor.beds')}</h2>
              <ul className="space-y-2">
                {bedsByName.map((item) => (
                  <li key={item.id}>
                    <Button variant="secondary" onClick={() => openDetail({ bedId: item.id })}>
                      {item.name}
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {recordedDate && compostersByName.length > 0 && (
            <section className="space-y-2" aria-label={t('notes.composters')}>
              <h2 className="font-semibold">{t('notes.composters')}</h2>
              <ul className="space-y-2">
                {compostersByName.map((bin) => (
                  <li key={bin.id}>
                    <Button
                      variant="secondary"
                      onClick={(event) => {
                        focusOnReturn.current = event.currentTarget;
                        if (recapScroll.current)
                          savedScroll.current = { element: recapScroll.current, top: recapScroll.current.scrollTop };
                        onComposter(bin.id);
                      }}
                    >
                      {bin.name}
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className="grid gap-2 min-[380px]:grid-cols-2">
            {(recordedDate || (workLoaded && !workError && !recapLoading)) && (
              <Button variant="secondary" onClick={() => showMap('layout')}>
                {t('phone.viewMap')}
              </Button>
            )}
            <Button variant="secondary" onClick={() => showMap('seedbed')}>
              {t('seedbed.title')}
            </Button>
            <Button variant="secondary" aria-haspopup="dialog" onClick={() => setGardenActionsOpen(true)}>
              {t('phone.gardenActions')}
            </Button>
            <Button variant="secondary" disabled={refreshing} onClick={onRefresh}>
              {t('phone.refresh')}
            </Button>
          </div>
        </div>
      </div>
      <div
        ref={agendaScroll}
        hidden={!mainVisible || tab !== 'activities'}
        inert={!mainVisible || tab !== 'activities'}
        className={scrollClass}
      >
        <div className="phone-content space-y-6">
          {retryWork}
          {!workLoaded && (
            <p role="status" className="text-sm">
              {t('workspace.loading')}
            </p>
          )}
          {displayWork && (
            <PhoneAgenda
              entries={entries}
              today={today}
              completed={completed}
              onFilter={setCompleted}
              onOpen={(item) => openDetail({ activityId: item.id })}
            />
          )}
          <Button variant="secondary" width="auto" disabled={refreshing} onClick={onRefresh}>
            {t('phone.refresh')}
          </Button>
        </div>
      </div>
      {notesVisited && (
        <FieldScope prefix={notesVisible ? '' : 'hidden-phone-feed-'}>
          <div
            hidden={!notesVisible}
            inert={!notesVisible}
            className={`${notesVisible ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col`}
          >
            <GardenNotes
              {...noteProps}
              embedded
              active={active && notesVisible}
              revision={noteRevision + externalNoteRevision}
              onScreenChange={setNotesEditing}
              onClose={() => chooseTab('recap')}
            />
          </div>
        </FieldScope>
      )}
      {mainVisible && !notesEditing && (
        <nav
          aria-label={t('workspace.appNavigation')}
          className="shrink-0 border-t border-stone-200 bg-white px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] dark:border-stone-800 dark:bg-stone-900"
        >
          <div className="mx-auto grid max-w-xl grid-cols-3 gap-1">
            {(Object.keys(tabLabels) as readonly Tab[]).map((item) => (
              <button
                key={item}
                type="button"
                aria-current={tab === item ? 'page' : undefined}
                className="min-h-11 min-w-0 cursor-pointer rounded-lg px-1 py-1 text-sm font-medium break-words focus-visible:outline-2 focus-visible:outline-green-700 aria-[current=page]:bg-green-100 aria-[current=page]:font-semibold aria-[current=page]:text-green-950 dark:focus-visible:outline-green-400 dark:aria-[current=page]:bg-green-950 dark:aria-[current=page]:text-green-200"
                onClick={() => chooseTab(item)}
              >
                {t(tabLabels[item])}
              </button>
            ))}
          </div>
        </nav>
      )}
      {detail && (
        <div
          hidden={!!noteView}
          inert={!!noteView}
          className={`${noteView ? 'hidden' : 'flex'} min-h-0 flex-1 flex-col pt-[env(safe-area-inset-top)]`}
        >
          <PageHeader
            title={bed?.name ?? entry?.title ?? t('phone.activities')}
            headingRef={detailHeading}
            back={{
              label: t(tab === 'activities' ? 'phone.backToActivities' : 'phone.backToRecap'),
              onClick: closeDetail,
              disabled: recordPending,
            }}
            actions={
              <>
                <ThemeToggle />
                <WorkspaceNav
                  user={user}
                  phoneMenu
                  onChooseGardens={onChooseGarden}
                  onOpenCalendar={onCalendar}
                  disabled={recordPending}
                />
              </>
            }
          />
          <div ref={detailScroll} className={`${scrollClass} pb-[max(1rem,env(safe-area-inset-bottom))]`}>
            <div className="phone-content space-y-6">
              {savedNotice}
              {bed ? (
                <>
                  <PhoneNoteActions target={{ kind: 'bed', id: bed.id, label: bed.name }} onOpen={openNotes} />
                  <GardenRecap
                    garden={{ ...garden, name: bed.name, dimensions: bed, beds: [bed] }}
                    scope="bed"
                    phone
                    afterCrops={
                      <>
                        {plantStatistics?.(bed.id)}
                        <PhoneBedAreas
                          key={bed.id}
                          bed={bed}
                          onNotes={openNotes}
                          areaStatistics={(areaId) => plantStatistics?.(bed.id, areaId)}
                        />
                      </>
                    }
                  />
                  <Button
                    variant="secondary"
                    onClick={() => {
                      focusOnReturn.current = activeElement();
                      onEditBed({ id: bed.id, name: bed.name });
                    }}
                  >
                    {t('editor.editBed')}
                  </Button>
                  <Button variant="secondary" onClick={() => showMap('layout', bed.id)}>
                    {t('phone.viewBedMap')}
                  </Button>
                </>
              ) : entry ? (
                <>
                  <PhoneActivityDetail
                    key={entry.id}
                    entry={entry}
                    load={loadActivity}
                    recordPending={recordPending}
                    seedbedEvents={seedbedEvents}
                    onRecord={onRecord}
                  />
                  {activityTarget && (
                    <Button
                      variant="secondary"
                      onClick={(event) => openNotes(activityTarget, 'create', event.currentTarget)}
                    >
                      {t('notes.add')}
                    </Button>
                  )}
                </>
              ) : (
                <p role="status" className="text-sm">
                  {t('workspace.noState')}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
      {noteView && (
        <GardenNotes
          {...noteProps}
          active={active && visible}
          startInForm={noteView.mode === 'create'}
          defaultTarget={noteView.target}
          target={noteView.mode === 'view' ? noteView.target : undefined}
          revision={externalNoteRevision}
          onClose={closeNotes}
          backLabel={bed ? t('editor.backBed') : !detail ? t('phone.backToRecap') : undefined}
          onChange={() => setNoteRevision((value) => value + 1)}
          onSaved={() => {
            setNoteSaved(true);
            closeNotes();
          }}
        />
      )}
      {gardenActionsOpen && visible && (
        <Sheet title={t('phone.gardenActions')} onClose={() => setGardenActionsOpen(false)}>
          <div className="grid gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setGardenActionsOpen(false);
                onDrafts();
              }}
            >
              {t('workspace.drafts')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setGardenActionsOpen(false);
                setSettingsOpen(true);
              }}
            >
              {t('workspace.settings')}
            </Button>
          </div>
        </Sheet>
      )}
      {settingsOpen && visible && (
        <GardenSettingsPanel
          phone
          settings={settings}
          onClose={() => setSettingsOpen(false)}
          onPendingChange={() => {}}
        />
      )}
    </section>
  );
}
