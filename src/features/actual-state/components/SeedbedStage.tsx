import { withAreaNumbers } from '@/domain/activities/areaMark';
import { wholeSeedbed } from '@/domain/notes/notes';
import { useActualStateCommands, useActualStateShown } from '@/features/actual-state/hooks/actualStateContext';
import type { ActualStateControls } from '@/features/actual-state/types/actualStatePage';
import { PhoneNoteActions } from '@/features/notes/components/PhoneNoteActions';
import { RecordedSeedbed } from '@/features/seedbed/components/RecordedSeedbed';
import { SeedbedLinesPreview } from '@/features/seedbed/components/SeedbedLinesPreview';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { ActualStateSidebar } from './ActualStateSidebar';

type Props = { controls: ActualStateControls };

/** Actual state on the seedbed: a planned sowing, or the seedbed as recorded on the day. */
export function SeedbedStage({ controls }: Props) {
  const { t } = useI18n();
  const shown = useActualStateShown();
  const { chooseSeedbedCrop } = useActualStateCommands();
  const { shownState, screen, calendar, seedbed, onNotes } = shown.props;
  const { sowingActivity, panels, seedbedCropNotes } = shown;
  const record = {
    events: seedbed.events,
    error: seedbed.loadFailed ? t('seedbed.recordedLoadFailed') : undefined,
    onRefresh: seedbed.onRefresh,
  };
  const cropSelection = seedbedCropNotes
    ? { selected: panels.seedbedCrop, onSelect: chooseSeedbedCrop, onNotes: seedbedCropNotes }
    : undefined;
  const noteActions = screen.phoneLayout && !calendar.reviewing && onNotes && (
    <PhoneNoteActions
      target={wholeSeedbed}
      onOpen={(target, mode, origin) => onNotes(target, mode === 'create' ? 'new' : undefined, origin)}
    />
  );
  if (sowingActivity)
    return (
      <section className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {noteActions}
        <h2 className="font-semibold">
          {t('activity.type.seedbed_sowing')} · {withAreaNumbers(sowingActivity.title, sowingActivity.areaNumbers)}
        </h2>
        <SeedbedLinesPreview type="seedbed_sowing" lines={sowingActivity.seedbedLines ?? []} />
      </section>
    );
  return (
    <div className="flex min-h-0 flex-1">
      {!screen.phoneLayout && <ActualStateSidebar seedbed controls={controls} />}
      <RecordedSeedbed
        gardenId={screen.garden.id}
        seedbedLoad={record}
        day={shownState.date}
        noteActions={noteActions}
        cropSelection={cropSelection}
        selectedActivityId={shown.seedbedSelection?.id}
        disabled={screen.busy}
        onAdjust={seedbed.onSaveAdjustment}
      />
    </div>
  );
}
