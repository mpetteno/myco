import { useState } from 'react';

import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import { usePhoneNavigation } from '@/features/garden-workspace/hooks/usePhoneNavigation';
import type {
  PhoneActions,
  PhoneDisplay,
  PhonePlace,
  PhoneStatus,
  PhoneWork,
} from '@/features/garden-workspace/types/phoneWorkspace';
import { detailSubject, notesBackLabel, phoneTitle } from '@/features/garden-workspace/utils/phoneDetail';
import { showsWork } from '@/features/garden-workspace/utils/phoneTabs';
import { GardenSettingsPanel } from '@/features/layout-editor/garden/components/GardenSettingsPanel';
import { useSettingsSave } from '@/features/layout-editor/garden/hooks/useSettingsSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import type { GardenWorkspaceView } from '@/shared/navigation/address';
import { useTabTitle } from '@/shared/navigation/useTabTitle';
import { Button } from '@/shared/ui/Button';

import { PhoneActivityList } from './PhoneActivityList';
import { PhoneAgenda } from './PhoneAgenda';
import { PhoneAgendaTab } from './PhoneAgendaTab';
import { PhoneDetailScreen } from './PhoneDetailScreen';
import { PhoneMainHeader } from './PhoneMainHeader';
import { PhoneNoteOverlay } from './PhoneNoteOverlay';
import { PhoneNoteSaved } from './PhoneNoteSaved';
import { PhoneNotesTab } from './PhoneNotesTab';
import { PhoneRecapButtons } from './PhoneRecapButtons';
import { PhoneRecapGarden } from './PhoneRecapGarden';
import { PhoneRecapPlaces } from './PhoneRecapPlaces';
import { PhoneRecapTab } from './PhoneRecapTab';
import { PhoneRetry } from './PhoneRetry';
import { PhoneTabBar } from './PhoneTabBar';

type Props = {
  display: PhoneDisplay;
  place: PhonePlace;
  status: PhoneStatus;
  work: PhoneWork;
  actions: PhoneActions;
};

type RecentWorkProps = {
  entries: readonly CalendarEntry[];
  onOpen: (entry: CalendarEntry) => void;
  onShowCompleted: () => void;
};

export function PhoneGardenWorkspace({ display, place, status, work, actions }: Props) {
  const { t } = useI18n();
  const navigation = usePhoneNavigation(display, status.recordPending);
  const [completed, setCompleted] = useState(false);
  const [notesEditing, setNotesEditing] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { visible, active } = display;
  const { garden, name: gardenName } = place;
  const closeSettings = () => setSettingsOpen(false);
  const settingsSave = useSettingsSave({
    settings: place.settings,
    open: settingsOpen && visible,
    onClose: closeSettings,
  });
  const { entries } = work;
  const { tab, detail, noteView, refs } = navigation;
  const mainVisible = visible && !detail && !noteView;
  const notesVisible = mainVisible && tab === 'notes';
  const subject = detailSubject(detail, garden, entries);
  useTabTitle(visible ? phoneTitle({ tab, detail, noteView }, subject, t) : undefined, gardenName);
  const noteProps = { garden: place.notes, onChooseGardens: actions.onChooseGarden };
  const retryWork = status.workError && (
    <PhoneRetry message="phone.loadWorkFailed" disabled={status.refreshing} onRetry={actions.onRefresh} />
  );
  const savedNotice = <PhoneNoteSaved saved={navigation.noteSaved} />;
  const openActivity = (item: CalendarEntry) => navigation.openDetail({ activityId: item.id });
  const recentWork = showsWork(status, entries) && (
    <PhoneRecentWork entries={entries} onOpen={openActivity} onShowCompleted={showCompleted} />
  );

  const openBed = (bedId: string) => navigation.openDetail({ bedId });

  function showCompleted() {
    setCompleted(true);
    navigation.chooseTab('activities');
  }

  function showMap(view: GardenWorkspaceView, bedId?: string) {
    navigation.returnFocusTo();
    actions.onMap(view, bedId);
  }

  function noteSaved() {
    navigation.showNoteSaved();
    navigation.closeNotes();
  }

  function openComposter(id: string, button: HTMLElement) {
    navigation.returnFocusTo(button);
    navigation.saveRecapScroll();
    actions.onComposter(id);
  }

  return (
    <section
      hidden={!visible}
      inert={!visible}
      className={`${visible ? 'flex' : 'hidden'} min-h-0 min-w-0 flex-1 flex-col bg-stone-50 ps-[env(safe-area-inset-left)] pe-[env(safe-area-inset-right)] dark:bg-stone-950`}
    >
      {!notesEditing && (
        <div hidden={!mainVisible} inert={!mainVisible} className="shrink-0 pt-[env(safe-area-inset-top)]">
          <PhoneMainHeader
            tab={tab}
            gardenName={gardenName}
            headingRef={refs.heading}
            onChooseGarden={actions.onChooseGarden}
            onRecap={() => navigation.chooseTab('recap')}
          />
        </div>
      )}
      <PhoneRecapTab
        shown={mainVisible && tab === 'recap'}
        scrollRef={refs.recapScroll}
        status={status}
        notices={
          <>
            {savedNotice}
            {retryWork}
          </>
        }
        onNotes={navigation.openNotes}
        onRefresh={actions.onRefresh}
      >
        <PhoneRecapGarden place={place} status={status}>
          {work.renderPlantStatistics?.()}
          {recentWork}
        </PhoneRecapGarden>
        {place.recordedDate && <PhoneRecapPlaces garden={garden} onBed={openBed} onComposter={openComposter} />}
        <PhoneRecapButtons
          place={place}
          status={status}
          onMap={showMap}
          onDrafts={actions.onDrafts}
          onSettings={() => setSettingsOpen(true)}
          onRefresh={actions.onRefresh}
        />
      </PhoneRecapTab>
      <PhoneAgendaTab
        shown={mainVisible && tab === 'activities'}
        scrollRef={refs.agendaScroll}
        status={status}
        retry={retryWork}
        onRefresh={actions.onRefresh}
        onAdd={actions.onAdd && (() => actions.onAdd?.(openActivity))}
      >
        {showsWork(status, entries) && (
          <PhoneAgenda
            entries={entries}
            care={work.care}
            today={status.today}
            completed={completed}
            onFilter={setCompleted}
            onOpen={openActivity}
          />
        )}
      </PhoneAgendaTab>
      {navigation.notesVisited && (
        <PhoneNotesTab
          shown={notesVisible}
          notes={noteProps}
          active={active}
          onScreenChange={setNotesEditing}
          onClose={() => navigation.chooseTab('recap')}
        />
      )}
      {mainVisible && !notesEditing && <PhoneTabBar tab={tab} onTab={navigation.chooseTab} />}
      {detail && (
        <PhoneDetailScreen
          navigation={navigation}
          subject={subject}
          place={place}
          status={status}
          work={work}
          actions={actions}
          savedNotice={savedNotice}
          onMap={showMap}
        />
      )}
      {noteView && (
        <PhoneNoteOverlay
          view={noteView}
          notes={noteProps}
          active={active && visible}
          backLabel={notesBackLabel(subject.bed, detail, t)}
          onClose={navigation.closeNotes}
          onSaved={noteSaved}
        />
      )}
      {settingsOpen && visible && (
        <GardenSettingsPanel openedFromRecap settings={place.settings} saving={settingsSave} onClose={closeSettings} />
      )}
    </section>
  );
}

// The last three activities done, on the recap.
function PhoneRecentWork({ entries, onOpen, onShowCompleted }: RecentWorkProps) {
  const { t } = useI18n();
  const recent = entries
    .filter((item) => item.status === 'completed')
    .slice(-3)
    .reverse();
  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold">{t('phone.recentWork')}</h2>
      {recent.length > 0 ? (
        <>
          <PhoneActivityList entries={recent} onOpen={onOpen} />
          <Button variant="secondary" onClick={onShowCompleted}>
            {t('phone.viewCompleted')}
          </Button>
        </>
      ) : (
        <p className="text-sm">{t('phone.noCompletedWork')}</p>
      )}
    </section>
  );
}
