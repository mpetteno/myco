import { useMemo } from 'react';

import { transplantArea, transplantSourceCounts } from '@/domain/activities/transplantPositions';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { inspectionDocument, inspectionKey } from '@/features/actual-state/utils/gardenInspection';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import { CropColorContext, useGardenCropColors } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { TaskWorkPreview } from '@/features/planning/components/work/TaskWorkPreview';
import { TransplantPositionPicker } from '@/features/planning/components/work/TransplantPositionPicker';
import { SeedbedPlanPreview } from '@/features/seedbed/components/SeedbedActivityFields';
import { useI18n } from '@/shared/i18n/I18nProvider';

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
  const scopedBedId =
    bedId ??
    (activity?.areaId
      ? activity.bedId
      : outcome && inspection.kind === 'recorded'
        ? inspection.event.bedId
        : undefined);
  const bed = document?.beds.find((item) => item.id === scopedBedId);
  const title =
    inspection.kind === 'recorded'
      ? inspection.event.title
      : inspection.kind !== 'empty'
        ? inspection.task.title
        : undefined;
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
            <p className="p-4 text-center text-sm">
              {t(
                !document
                  ? inspection.kind === 'planned'
                    ? 'workspace.planSourceMissing'
                    : 'workspace.noState'
                  : 'editor.missingBedHistory',
              )}
            </p>
          )}
      </CropColorContext>
    </section>
  );
}

export function CompletedWork({
  task,
  date,
}: {
  task: Extract<GardenInspection, { kind: 'work' }>['task'];
  date: string;
}) {
  const { t } = useI18n();
  return (
    <section className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
      <h2 className="font-semibold">{task.title}</h2>
      <p className="text-sm">
        {t('timeline.recorded', { date })} · {task.bedName ?? t('timeline.whole')}
        {task.areaNumber && ` · ${t('editor.areaNumber', { number: task.areaNumber })}`}
      </p>
      {task.completedNotes && <p className="text-sm break-words whitespace-pre-wrap">{task.completedNotes}</p>}
      <TaskWorkPreview work={task} />
    </section>
  );
}
