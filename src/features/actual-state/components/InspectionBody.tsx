/*
 * The read-only body of one inspected day, as Actual state and the calendar's preview draw it:
 * completed work, a planned sowing's seedbed lines (the preview's: the page draws them in its
 * seedbed view), what a transplant placed, a planned transplant's positions, the bed or the
 * garden, or why none of them can be drawn. The page and the preview fill the two slots, the bed
 * and the garden, with their own: the page's carry notes, outcomes and composters the preview
 * has not.
 */

import type { ReactNode } from 'react';

import type { Activity } from '@/domain/activities/gardenTimeline';
import { transplantArea, transplantSourceCounts } from '@/domain/activities/transplantPositions';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { missingMessage } from '@/features/actual-state/utils/gardenInspection';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type { InspectionWork } from '@/features/actual-state/utils/inspectionFocus';
import { CropColorContext, useGardenCropColors } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { TransplantPositionPicker } from '@/features/planning/components/work/TransplantPositionPicker';
import { SeedbedLinesPreview } from '@/features/seedbed/components/SeedbedLinesPreview';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { CompletedWork } from './CompletedWork';

type Props = {
  inspection: GardenInspection;
  work: InspectionWork;
  /** The garden of the day: a record's, or the plan's for planned work. */
  document?: GardenDocument;
  /** The bed asked for, when the day holds it. */
  bed?: ReactNode;
  /** The garden, when no bed is asked for and the day holds one. */
  garden?: ReactNode;
  /** Says why nothing can be drawn (`missingMessage`), when the page puts its own frame around it. */
  missing?: ReactNode;
};

/** One inspected day, read-only: its work, its bed or garden, or why nothing can be drawn. */
export function InspectionBody({ inspection, work, document, bed, garden, missing }: Props) {
  const { t } = useI18n();
  const colors = useGardenCropColors(document?.beds ?? []);
  if (inspection.kind === 'work') return <CompletedWork activity={inspection.activity} date={inspection.date} />;
  if (work.sowingActivity)
    return (
      <div className="min-h-0 overflow-y-auto p-4">
        <SeedbedLinesPreview lines={work.sowingActivity.seedbedLines ?? []} type="seedbed_sowing" />
      </div>
    );
  const { focusActivity: activity, transplantPlan } = work;
  // The compiler keeps it while the plan, the garden and the activity stay the same.
  const layout = transplantPlan && document && activity ? transplantArea(document, activity) : undefined;
  const drawn = bed || garden;
  return (
    <CropColorContext value={colors}>
      <TransplantNotice activity={activity} transplanted={!!work.transplant} />
      {layout && transplantPlan ? (
        <div className="min-h-0 overflow-y-auto p-4">
          <p className="mb-2 text-sm">{t('timeline.transplantSourceSplit', transplantSourceCounts(transplantPlan))}</p>
          <TransplantPositionPicker layout={layout} selected={transplantPlan.positions} />
        </div>
      ) : (
        drawn || missing || <p className="p-4 text-center text-sm">{t(missingMessage(inspection, document))}</p>
      )}
    </CropColorContext>
  );
}

// How many plants a completed transplant placed, or that a recorded one has positions planned.
function TransplantNotice({ activity, transplanted }: { activity?: Activity; transplanted: boolean }) {
  const { t } = useI18n();
  if (!activity?.completedTransplantPositions) {
    return transplanted && <p className="shrink-0 p-2 text-sm">{t('seedbed.plannedPositions')}</p>;
  }
  const count = activity.completedTransplantPositions.length;
  return (
    <div className="shrink-0 p-2 text-sm">
      <p>{t('timeline.actualPositionCount', { count })}</p>
      {activity.transplantBatch && (
        <p>
          {t(
            'timeline.transplantSourceSplit',
            transplantSourceCounts(activity.transplantBatch, count, activity.completedTransplantSeedbedCount),
          )}
        </p>
      )}
    </div>
  );
}
