/*
 * The calendar's and the phone's read-only preview of one inspected day: its date and title, a
 * plant outcome's details, then the day's body as Actual state draws it (InspectionBody), with
 * the preview's own bed and garden; a seedbed record shows its seedbed instead.
 */

import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { inspectionDocument, inspectionKey } from '@/features/actual-state/utils/gardenInspection';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import { inspectionWork } from '@/features/actual-state/utils/inspectionFocus';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { InspectionBody } from './InspectionBody';
import { PlantOutcomeDetails } from './PlantOutcomeDetails';
import { PreviewGarden } from './PreviewGarden';
import { ReadOnlyBed } from './ReadOnlyBed';
import { SeedbedRecordPreview } from './SeedbedRecordPreview';

type Props = {
  inspection: GardenInspection;
  /** The bed to preview; without one, the bed of an area's work or of a plant outcome, else the garden. */
  bedId?: string;
  seedbedEvents?: readonly SeedbedEvent[];
};

/** A read-only preview of one inspected day. */
export function TimelinePreview({ inspection, bedId, seedbedEvents }: Props) {
  const { t } = useI18n();
  const document = inspectionDocument(inspection);
  // Any inspection's task, a seedbed record's or a work's too; the focus's task is only a planned or recorded one's.
  const activity = inspection.kind === 'empty' ? undefined : inspection.task;
  const outcome = inspection.kind === 'recorded' ? inspection.event.plantOutcome : undefined;
  const scopedBedId = bedId ?? previewBedId(inspection, activity);
  const bed = document?.beds.find((item) => item.id === scopedBedId);
  const work = inspectionWork(inspection, seedbedEvents);
  const title = previewTitle(inspection);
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
      {inspection.kind === 'seedbed' ? (
        <SeedbedRecordPreview
          key={inspectionKey(inspection)}
          gardenId={inspection.task.gardenId}
          taskId={inspection.task.id}
          events={seedbedEvents}
        />
      ) : (
        <InspectionBody
          inspection={inspection}
          work={work}
          document={document}
          bed={
            bed && (
              <ReadOnlyBed
                key={`${inspectionKey(inspection)}:${bed.id}`}
                bed={bed}
                transplant={work.transplant}
                areaId={activity?.areaId ?? outcome?.areaId}
              />
            )
          }
          garden={
            document &&
            !scopedBedId && (
              <PreviewGarden
                key={inspectionKey(inspection)}
                document={document}
                day={inspection.date}
                gardenId={inspection.kind === 'recorded' ? inspection.event.gardenId : undefined}
              />
            )
          }
        />
      )}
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
