import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import { transplantSourceCounts } from '@/domain/activities/transplantPositions';
import type { InspectionView } from '@/features/actual-state/hooks/useInspectionPage';
import type { InspectionControls } from '@/features/actual-state/types/inspectionPage';
import { CropColorContext } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { TransplantPositionPicker } from '@/features/planning/components/work/TransplantPositionPicker';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { CompletedWork } from './CompletedWork';
import { InspectedBed } from './InspectedBed';
import { InspectionCanvas } from './InspectionCanvas';
import { MissingInspection } from './MissingInspection';
import { SeedbedStage } from './SeedbedStage';

type Props = { view: InspectionView; controls: InspectionControls };

/** The main area of Actual state: the seedbed, completed work, or the garden or bed of the day. */
export function InspectionStage({ view, controls }: Props) {
  const { inspection } = view.props;
  if (view.scene.showingSeedbed) return <SeedbedStage view={view} controls={controls} />;
  if (inspection.kind === 'work') return <CompletedWork task={inspection.task} date={inspection.date} />;
  return (
    <CropColorContext value={view.scene.colors}>
      <TransplantNotice task={view.scene.task} transplanted={!!view.scene.transplant} />
      <GardenStage view={view} controls={controls} />
    </CropColorContext>
  );
}

// How many plants a completed transplant placed, or that a recorded one has positions planned.
function TransplantNotice({ task, transplanted }: { task?: PlannedTask; transplanted: boolean }) {
  const { t } = useI18n();
  if (!task?.completedTransplantPositions) {
    return transplanted && <p className="shrink-0 p-2 text-sm">{t('seedbed.plannedPositions')}</p>;
  }
  const count = task.completedTransplantPositions.length;
  return (
    <div className="shrink-0 p-2 text-sm">
      <p>{t('timeline.actualPositionCount', { count })}</p>
      {task.transplantBatch && (
        <p>
          {t(
            'timeline.transplantSourceSplit',
            transplantSourceCounts(task.transplantBatch, count, task.completedTransplantSeedbedCount),
          )}
        </p>
      )}
    </div>
  );
}

// A planned transplant's positions, the bed in focus, the garden, or why none of them can be shown.
function GardenStage({ view, controls }: Props) {
  const { t } = useI18n();
  const { scene, props } = view;
  if (scene.transplantPlan && scene.transplantLayout)
    return (
      <div className="min-h-0 overflow-y-auto p-4">
        <p className="mb-2 text-sm">
          {t('timeline.transplantSourceSplit', transplantSourceCounts(scene.transplantPlan))}
        </p>
        <TransplantPositionPicker layout={scene.transplantLayout} selected={scene.transplantPlan.positions} />
      </div>
    );
  if (scene.bed && scene.document)
    return <InspectedBed view={view} bed={scene.bed} document={scene.document} sidebarActions={controls.note} />;
  if (scene.document && !props.navigation.bedFocus)
    return <InspectionCanvas view={view} document={scene.document} controls={controls} />;
  return <MissingInspection view={view} controls={controls} />;
}
