import { useInspectionCommands, useInspectionShown } from '@/features/actual-state/hooks/inspectionContext';
import type { InspectionControls } from '@/features/actual-state/types/inspectionPage';
import { PhoneNoteActions } from '@/features/notes/components/PhoneNoteActions';
import { RecordedSeedbed } from '@/features/seedbed/components/RecordedSeedbed';
import { SeedbedPlanPreview } from '@/features/seedbed/components/SeedbedPlanPreview';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { InspectionSidebar } from './InspectionSidebar';

type Props = { controls: InspectionControls };

/** Actual state on the seedbed: a planned sowing, or the seedbed as recorded on the day. */
export function SeedbedStage({ controls }: Props) {
  const { t } = useI18n();
  const scene = useInspectionShown();
  const { chooseSeedbedCrop } = useInspectionCommands();
  const { inspection, screen, calendar, seedbed, onNotes } = scene.props;
  const { sowingPlan, panels, cropNotes } = scene;
  const record = {
    events: seedbed.events,
    error: seedbed.error ? t('seedbed.recordedLoadFailed') : undefined,
    onRefresh: seedbed.onRefresh,
  };
  const cropSelection = cropNotes
    ? { selected: panels.seedbedCrop, onSelect: chooseSeedbedCrop, onNotes: cropNotes }
    : undefined;
  const noteActions = screen.phone && !calendar.reviewing && onNotes && (
    <PhoneNoteActions
      target={{ kind: 'seedbed' }}
      onOpen={(target, mode, origin) => onNotes(target, mode === 'create' ? 'new' : undefined, origin)}
    />
  );
  if (sowingPlan)
    return (
      <section className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {noteActions}
        <h2 className="font-semibold">
          {t('timeline.seedbed_sowing')} · {sowingPlan.title}
        </h2>
        <SeedbedPlanPreview type="seedbed_sowing" lines={sowingPlan.seedbedPlan ?? []} />
      </section>
    );
  return (
    <div className="flex min-h-0 flex-1">
      {!screen.phone && <InspectionSidebar seedbed controls={controls} />}
      <RecordedSeedbed
        record={record}
        day={inspection.date}
        noteActions={noteActions}
        cropSelection={cropSelection}
        selectedTaskId={scene.seedbedSelection?.id}
        disabled={screen.busy}
        onAdjust={seedbed.onSaveAdjustment}
      />
    </div>
  );
}
