import type { ReactNode, RefObject } from 'react';

import { wholeGarden } from '@/domain/notes/notes';
import type { NoteTarget } from '@/domain/notes/notes';
import type { PhonePlace, PhoneStatus, PhoneWork } from '@/features/garden-workspace/types/phoneWorkspace';
import { phoneScrollClass } from '@/features/garden-workspace/utils/phoneTabs';
import { GardenSummary } from '@/features/layout-editor/garden/components/GardenSummary';
import { PhoneNoteActions } from '@/features/notes/components/PhoneNoteActions';
import type { PhoneNoteMode } from '@/features/notes/components/PhoneNoteActions';
import { useI18n } from '@/shared/i18n/I18nProvider';
import type { GardenWorkspaceView } from '@/shared/navigation/address';
import { Button } from '@/shared/ui/Button';
import { formatDay } from '@/shared/units/days';

import { PhoneRecapPlaces } from './PhoneRecapPlaces';
import { PhoneRetry } from './PhoneRetry';

type Props = {
  shown: boolean;
  scrollRef: RefObject<HTMLDivElement | null>;
  place: PhonePlace;
  status: PhoneStatus;
  renderPlantStatistics: PhoneWork['renderPlantStatistics'];
  /** The saved-note notice, the work retry and the recent work, each when there is one. */
  notices: { saved: ReactNode; retry: ReactNode; recent: ReactNode };
  onNotes: (target: NoteTarget, mode: PhoneNoteMode, origin: HTMLElement) => void;
  recapActions: {
    onBed: (id: string) => void;
    onComposter: (id: string, button: HTMLElement) => void;
    onMap: (view: GardenWorkspaceView) => void;
    onDrafts: () => void;
    onSettings: () => void;
    onRefresh: () => void;
  };
};

export function PhoneRecapTab({
  shown,
  scrollRef,
  place,
  status,
  renderPlantStatistics,
  notices,
  onNotes,
  recapActions,
}: Props) {
  const { t, locale } = useI18n();
  const { garden, recordedDate } = place;
  const { recapLoading, recapError, workLoaded, workError, refreshing } = status;
  return (
    <div ref={scrollRef} hidden={!shown} inert={!shown} className={phoneScrollClass}>
      <div className="phone-content space-y-6">
        <PhoneNoteActions target={wholeGarden} onOpen={onNotes} />
        {notices.saved}
        {notices.retry}
        {recapLoading && (
          <p role="status" className="text-sm">
            {t('workspace.readingVersion')}
          </p>
        )}
        {recapError && (
          <PhoneRetry message="phone.loadRecapFailed" disabled={refreshing} onRetry={recapActions.onRefresh} />
        )}
        {recordedDate ? (
          <>
            <p className="text-sm font-medium">{t('workspace.effective', { date: formatDay(recordedDate, locale) })}</p>
            <GardenSummary
              garden={garden}
              phoneLayout
              afterCrops={
                <>
                  {renderPlantStatistics?.()}
                  {notices.recent}
                </>
              }
            />
          </>
        ) : (
          <>
            {workLoaded && !workError && !recapLoading && !recapError && (
              <p className="text-sm">{t('phone.noRecordedGarden')}</p>
            )}
            {renderPlantStatistics?.()}
            {notices.recent}
          </>
        )}
        {recordedDate && (
          <PhoneRecapPlaces garden={garden} onBed={recapActions.onBed} onComposter={recapActions.onComposter} />
        )}
        <div className="grid gap-2 min-[380px]:grid-cols-2">
          {(recordedDate || (workLoaded && !workError && !recapLoading)) && (
            <Button variant="secondary" onClick={() => recapActions.onMap('layout')}>
              {t('phone.viewMap')}
            </Button>
          )}
          <Button variant="secondary" onClick={() => recapActions.onMap('seedbed')}>
            {t('seedbed.title')}
          </Button>
          <Button variant="secondary" onClick={recapActions.onDrafts}>
            {t('draft.list')}
          </Button>
          <Button variant="secondary" aria-haspopup="dialog" onClick={recapActions.onSettings}>
            {t('workspace.settings')}
          </Button>
          <Button variant="secondary" disabled={refreshing} onClick={recapActions.onRefresh}>
            {t('phone.refresh')}
          </Button>
        </div>
      </div>
    </div>
  );
}
