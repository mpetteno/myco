import type { InspectionView } from '@/features/actual-state/hooks/useInspectionPage';
import type { InspectionControls } from '@/features/actual-state/types/inspectionPage';
import { PhoneNoteActions } from '@/features/notes/components/PhoneNoteActions';
import { RecordedSeedbed } from '@/features/seedbed/components/RecordedSeedbed';
import { SeedbedPlanPreview } from '@/features/seedbed/components/SeedbedPlanPreview';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { InspectionSidebar } from './InspectionSidebar';

type Props = { view: InspectionView; controls: InspectionControls };

/** Actual state on the seedbed: a planned sowing, or the seedbed as recorded on the day. */
export function SeedbedStage({ view, controls }: Props) {
  const { t } = useI18n();
  const { scene, props } = view;
  const { inspection, screen, calendar, seedbed, onNotes } = props;
  const { sowingPlan, panels, cropNotes } = scene;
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
        record={{
          events: seedbed.events,
          error: seedbed.error ? t('seedbed.recordedLoadFailed') : undefined,
          onRefresh: seedbed.onRefresh,
        }}
        day={inspection.date}
        noteActions={noteActions}
        cropSelection={
          cropNotes ? { selected: panels.seedbedCrop, onSelect: panels.setSeedbedCrop, onNotes: cropNotes } : undefined
        }
        selectedTaskId={scene.seedbedSelection?.id}
        disabled={screen.busy}
        onAdjust={seedbed.onSaveAdjustment}
      />
    </div>
  );
}
