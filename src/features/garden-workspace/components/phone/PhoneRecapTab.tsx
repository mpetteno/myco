import type { ReactNode, RefObject } from 'react';

import { wholeGarden } from '@/domain/notes/noteModel';
import type { NoteTarget } from '@/domain/notes/noteModel';
import type { PhonePlace, PhoneStatus, PhoneWork } from '@/features/garden-workspace/types/phoneWorkspace';
import { phoneDate } from '@/features/garden-workspace/utils/phoneDate';
import { phoneScrollClass } from '@/features/garden-workspace/utils/phoneTabs';
import type { GardenWorkspaceView } from '@/features/gardens/utils/workspaceSession';
import { GardenRecap } from '@/features/layout-editor/garden/components/GardenRecap';
import { PhoneNoteActions } from '@/features/notes/components/PhoneNoteActions';
import type { PhoneNoteMode } from '@/features/notes/components/PhoneNoteActions';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { PhoneRecapPlaces } from './PhoneRecapPlaces';
import { PhoneRetry } from './PhoneRetry';

type Props = {
  shown: boolean;
  scrollRef: RefObject<HTMLDivElement | null>;
  place: PhonePlace;
  status: PhoneStatus;
  plantStatistics: PhoneWork['plantStatistics'];
  /** The saved-note notice, the work retry and the recent work, each when there is one. */
  notices: { saved: ReactNode; retry: ReactNode; recent: ReactNode };
  onNotes: (target: NoteTarget, mode: PhoneNoteMode, origin: HTMLElement) => void;
  handlers: {
    onBed: (id: string) => void;
    onComposter: (id: string, button: HTMLElement) => void;
    onMap: (view: GardenWorkspaceView) => void;
    onGardenActions: () => void;
    onRefresh: () => void;
  };
};

export function PhoneRecapTab({ shown, scrollRef, place, status, plantStatistics, notices, onNotes, handlers }: Props) {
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
          <PhoneRetry message="phone.loadRecapFailed" disabled={refreshing} onRetry={handlers.onRefresh} />
        )}
        {recordedDate ? (
          <>
            <p className="text-sm font-medium">{t('workspace.effective', { date: phoneDate(recordedDate, locale) })}</p>
            <GardenRecap
              garden={garden}
              phone
              afterCrops={
                <>
                  {plantStatistics?.()}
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
            {plantStatistics?.()}
            {notices.recent}
          </>
        )}
        {recordedDate && <PhoneRecapPlaces garden={garden} onBed={handlers.onBed} onComposter={handlers.onComposter} />}
        <div className="grid gap-2 min-[380px]:grid-cols-2">
          {(recordedDate || (workLoaded && !workError && !recapLoading)) && (
            <Button variant="secondary" onClick={() => handlers.onMap('layout')}>
              {t('phone.viewMap')}
            </Button>
          )}
          <Button variant="secondary" onClick={() => handlers.onMap('seedbed')}>
            {t('seedbed.title')}
          </Button>
          <Button variant="secondary" aria-haspopup="dialog" onClick={handlers.onGardenActions}>
            {t('phone.gardenActions')}
          </Button>
          <Button variant="secondary" disabled={refreshing} onClick={handlers.onRefresh}>
            {t('phone.refresh')}
          </Button>
        </div>
      </div>
    </div>
  );
}
