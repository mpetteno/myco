import { useMemo } from 'react';

import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import { transplantArea, transplantSourceCounts } from '@/domain/activities/transplantPositions';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { inspectionDocument, inspectionKey } from '@/features/actual-state/utils/gardenInspection';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import { CropColorContext, useGardenCropColors } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { TransplantPositionPicker } from '@/features/planning/components/work/TransplantPositionPicker';
import { SeedbedPlanPreview } from '@/features/seedbed/components/SeedbedPlanPreview';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { CompletedWork } from './CompletedWork';
import { PlantOutcomeDetails } from './PlantOutcomeDetails';
import { PreviewGarden } from './PreviewGarden';
import { ReadOnlyBed } from './ReadOnlyBed';
import { SeedbedRecordPreview } from './SeedbedRecordPreview';

export function TimelinePreview({
  inspection,
  bedId,
  seedbedEvents,
}: {
  inspection: GardenInspection;
  bedId?: string;
  seedbedEvents?: readonly SeedbedEvent[];
}) {
  const { t } = useI18n();
  const document = inspectionDocument(inspection);
  const colors = useGardenCropColors(document?.beds ?? []);
  const activity = inspection.kind === 'empty' ? undefined : inspection.task;
  const outcome = inspection.kind === 'recorded' ? inspection.event.plantOutcome : undefined;
  const scopedBedId = bedId ?? previewBedId(inspection, activity);
  const bed = document?.beds.find((item) => item.id === scopedBedId);
  const title = previewTitle(inspection);
  const sowing =
    inspection.kind === 'planned' && inspection.task.activityType === 'seedbed_sowing' ? inspection.task : undefined;
  const transplant =
    inspection.kind === 'recorded'
      ? seedbedEvents?.find((event) => event.layoutEventId === inspection.event.id)
      : undefined;
  const transplantPlan = inspection.kind === 'planned' ? inspection.task.transplantBatch : undefined;
  const positionLayout = useMemo(
    () => (transplantPlan && document && activity ? transplantArea(document, activity) : undefined),
    [transplantPlan, document, activity],
  );
  return (
    <section aria-label={t('workspace.preview')} className="flex min-h-0 min-w-0 flex-1 flex-col">
      <p
        className="shrink-0 truncate border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs dark:border-amber-900 dark:bg-amber-950"
        title={title}
      >
        {t('workspace.preview')} · {outcome && inspection.kind === 'recorded' ? inspection.event.date : inspection.date}
        {title && ` · ${title}`}
      </p>
      {outcome && (
        <div className="shrink-0 p-2">
          <PlantOutcomeDetails
            outcome={outcome}
            notes={inspection.kind === 'recorded' ? inspection.event.notes : undefined}
          />
        </div>
      )}
      <CropColorContext value={colors}>
        {positionLayout && transplantPlan && (
          <div className="min-h-0 overflow-y-auto p-4">
            <p className="mb-2 text-sm">
              {t('timeline.transplantSourceSplit', transplantSourceCounts(transplantPlan))}
            </p>
            <TransplantPositionPicker layout={positionLayout} selected={transplantPlan.positions} />
          </div>
        )}
        {inspection.kind === 'recorded' && activity?.completedTransplantPositions && (
          <div className="shrink-0 px-3 py-2 text-sm">
            <p>{t('timeline.actualPositionCount', { count: activity.completedTransplantPositions.length })}</p>
            {activity.transplantBatch && (
              <p>
                {t(
                  'timeline.transplantSourceSplit',
                  transplantSourceCounts(
                    activity.transplantBatch,
                    activity.completedTransplantPositions.length,
                    activity.completedTransplantSeedbedCount,
                  ),
                )}
              </p>
            )}
          </div>
        )}
        {bed && !positionLayout && (
          <ReadOnlyBed
            key={`${inspectionKey(inspection)}:${bed.id}`}
            bed={bed}
            transplant={transplant}
            areaId={activity?.areaId ?? outcome?.areaId}
          />
        )}
        {document && !scopedBedId && (
          <PreviewGarden
            key={inspectionKey(inspection)}
            document={document}
            day={inspection.date}
            gardenId={inspection.kind === 'recorded' ? inspection.event.gardenId : undefined}
          />
        )}
        {sowing && (
          <div className="min-h-0 overflow-y-auto p-4">
            <SeedbedPlanPreview lines={sowing.seedbedPlan ?? []} type="seedbed_sowing" />
          </div>
        )}
        {inspection.kind === 'seedbed' && (
          <SeedbedRecordPreview
            key={inspectionKey(inspection)}
            gardenId={inspection.task.gardenId}
            taskId={inspection.task.id}
            events={seedbedEvents}
          />
        )}
        {inspection.kind === 'work' && <CompletedWork task={inspection.task} date={inspection.date} />}
        {!sowing &&
          inspection.kind !== 'seedbed' &&
          inspection.kind !== 'work' &&
          (!document || (scopedBedId && !bed)) && (
            <p className="p-4 text-center text-sm">{t(missingPreviewKey(inspection, { hasDocument: !!document }))}</p>
          )}
      </CropColorContext>
    </section>
  );
}

// The bed a preview without a chosen bed shows: the bed of an area's work, or of a plant outcome.
function previewBedId(inspection: GardenInspection, activity: PlannedTask | undefined): string | undefined {
  if (activity?.areaId) return activity.bedId;
  if (inspection.kind === 'recorded' && inspection.event.plantOutcome) return inspection.event.bedId;
  return undefined;
}

function previewTitle(inspection: GardenInspection): string | undefined {
  if (inspection.kind === 'recorded') return inspection.event.title;
  if (inspection.kind === 'empty') return undefined;
  return inspection.task.title;
}

// Why nothing can be shown: no saved state for the day, or the bed is missing from it.
function missingPreviewKey(inspection: GardenInspection, { hasDocument }: { hasDocument: boolean }) {
  if (hasDocument) return 'editor.missingBedHistory';
  return inspection.kind === 'planned' ? 'workspace.planSourceMissing' : 'workspace.noState';
}
