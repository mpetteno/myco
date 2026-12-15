import { useState } from 'react';
import type { FormEvent } from 'react';

import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import { greenManureCutWork } from '@/domain/activities/greenManurePlan';
import { generateTaskWork } from '@/domain/activities/taskWork';
import type { WorkLanguage } from '@/domain/activities/taskWork';
import { layoutActivityTypes } from '@/domain/activities/workModel';
import type { TaskDetails } from '@/domain/activities/workModel';
import { LAST_DAY } from '@/domain/calendar/days';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { groundApplication } from '@/domain/layout/groundWork';
import { dayKey } from '@/domain/records/gardenHistory';
import { isSeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import { useDialogSave } from '@/features/actual-state/hooks/useDialogSave';
import { useSeedbedQuantities } from '@/features/actual-state/hooks/useSeedbedQuantities';
import { useTransplantRecording } from '@/features/actual-state/hooks/useTransplantRecording';
import type { TransplantRecording } from '@/features/actual-state/hooks/useTransplantRecording';
import type { DialogAction, TimelineSubmit } from '@/features/actual-state/types/timelineAction';
import { actionHelpKey, actionLabelKey } from '@/features/actual-state/utils/timelineDialogText';
import { checkSubmission } from '@/features/actual-state/utils/timelineSubmission';
import type { TransplantCheck } from '@/features/actual-state/utils/timelineSubmission';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { GreenManureCutAdvice } from '@/features/planning/components/work/GreenManureCutAdvice';
import { GroundWorkPreview } from '@/features/planning/components/work/GroundWorkPreview';
import { SeedbedCompletionFields } from '@/features/seedbed/components/SeedbedCompletionFields';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { ErrorText } from '@/shared/ui/ErrorText';
import { focusFirstInvalid } from '@/shared/ui/focusFirstInvalid';
import { Hint } from '@/shared/ui/Hint';
import { Sheet } from '@/shared/ui/Sheet';

import { DialogButtons } from './DialogButtons';
import { DoneConfirmation } from './DoneConfirmation';
import { ProductAmountField } from './ProductAmountField';
import { TimelineRecordFields } from './TimelineRecordFields';
import { TimelineReviseFields } from './TimelineReviseFields';
import { TransplantRecordFields } from './TransplantRecordFields';

// What the dialog opens with: the date, title and notes, and the bed of new work.
type DialogStart = { date: string; title: string; notes?: string; bedId?: string };

type Props = {
  action: DialogAction;
  garden: SavedGarden;
  start: DialogStart;
  task?: PlannedTask;
  inline?: boolean;
  /** Whether a planned activity is recorded as done on a past day, so the date cannot be after today. */
  pastCompletion?: boolean;
  onClose: () => void;
  onSubmit: TimelineSubmit;
};

export function TimelineDialog({
  action,
  garden,
  start,
  task,
  inline = false,
  pastCompletion = false,
  onClose,
  onSubmit,
}: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const save = useDialogSave();
  const transplant = useTransplantRecording(task, garden, action === 'done');
  const quantities = useSeedbedQuantities(task);
  const [details, setDetails] = useState<TaskDetails>(() => startDetails(garden, start, task, { t, locale, display }));
  const [initialDetails] = useState(details);
  const [confirmed, setConfirmed] = useState(false);
  const [productAmount, setProductAmount] = useState('');
  const recordDraft = action === 'done' && !task;
  const cut = task?.greenManureCut;
  const application =
    action === 'done' && task?.groundWork?.product ? groundApplication(task.groundWork.work) : undefined;
  const seedbedType = isSeedbedPlanType(details.activityType) ? details.activityType : undefined;
  const seedbedLines = task?.seedbedPlan ?? [];
  const pastOnly = recordDraft || pastCompletion || !!transplant.batch;
  const fixedType = task && (task.draftActivity || isSeedbedPlanType(task.activityType));
  const types = fixedType ? [task.activityType] : layoutActivityTypes;
  const label = t(actionLabelKey(action));
  const showSeedbedFields =
    action === 'done' &&
    seedbedType &&
    (!transplant.batch || transplant.plannedHomeGrown > 0 || (transplant.sourceSplit && transplant.homeGrown > 0));
  const dirty =
    JSON.stringify(details) !== JSON.stringify(initialDetails) ||
    confirmed ||
    !!productAmount ||
    transplant.changed ||
    quantities.changed;
  const form = useFormLeave({ dirty: dirty || save.pending, pending: save.pending, submit, discard: onClose });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.running()) return false;
    const checked = checkSubmission(
      {
        action,
        details,
        confirmed,
        cut: !!cut,
        pastOnly,
        transplant: transplantCheck(transplant),
        fields: quantities.fields,
        seedbedDone: action === 'done' && !!seedbedType,
        productAmount: application ? productAmount : undefined,
      },
      t,
    );
    if (checked.error !== null) {
      save.setError(checked.error);
      focusFirstInvalid(form.current);
      return false;
    }
    const { event: record, actual, actualProductAmount } = checked;
    return save.send(() => onSubmit({ details, event: record, target: task, actual, actualProductAmount }));
  }

  function regenerateWork() {
    const work = cut
      ? greenManureCutWork(cut.profile, t)
      : generateTaskWork(
          garden,
          { bedId: details.bedId, activity: details.activityType, areaId: task?.areaId },
          { t, locale, display },
        );
    setDetails({ ...details, ...work });
  }

  const content = (
    <form data-timeline-form ref={form} noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
      {inline && <h3 className="font-semibold">{label}</h3>}
      <Hint size="sm">{t(actionHelpKey(action, !!task?.draftActivity))}</Hint>
      {save.error && <ErrorText role="alert">{save.error}</ErrorText>}
      <fieldset disabled={save.pending} className="space-y-4">
        <TimelineRecordFields
          action={action}
          details={details}
          beds={garden.beds}
          titleReadOnly={action === 'done' && !!task}
          latestDay={pastOnly ? dayKey() : LAST_DAY}
          chooseScope={recordDraft}
          onDetails={setDetails}
        />
        {cut && (action === 'revise' || action === 'done') && (
          <GreenManureCutAdvice
            profile={cut.profile}
            sowingDate={task?.greenManureSownOn ?? ''}
            cutDate={details.plannedDate}
            nextCropDate={cut.nextCropDate}
            onUseDate={action === 'revise' ? (plannedDate) => setDetails({ ...details, plannedDate }) : undefined}
          />
        )}
        {action === 'revise' && (
          <TimelineReviseFields
            details={details}
            types={types}
            seedbedLines={seedbedLines}
            pending={save.pending}
            onDetails={setDetails}
            onGenerate={regenerateWork}
          />
        )}
        {transplant.batch && transplant.layout && (
          <TransplantRecordFields batch={transplant.batch} layout={transplant.layout} recording={transplant} />
        )}
        {showSeedbedFields && (
          <SeedbedCompletionFields
            lines={seedbedLines}
            type={seedbedType}
            fields={quantities.fields}
            positions={!!transplant.batch}
            onChange={quantities.setField}
          />
        )}
        {action === 'done' && task?.groundWork && <GroundWorkPreview task={task} />}
        {application && (
          <ProductAmountField unit={application.dose.unit} value={productAmount} onChange={setProductAmount} />
        )}
        {action === 'done' && <DoneConfirmation checked={confirmed} cut={!!cut} onChange={setConfirmed} />}
      </fieldset>
      <DialogButtons
        label={label}
        danger={action === 'cancel' || action === 'remove' || action === 'deleteRecord'}
        pending={save.pending}
        onClose={onClose}
      />
    </form>
  );
  return inline ? (
    content
  ) : (
    <Sheet
      title={label}
      dismissible={!save.pending}
      onClose={onClose}
      phone={{ full: action === 'done' || action === 'revise' || action === 'correct' }}
    >
      {content}
    </Sheet>
  );
}

// The work as the dialog opens it: the planned activity's own, or new work written from the garden.
function startDetails(
  garden: SavedGarden,
  { date, title, notes = '', bedId = '' }: DialogStart,
  task: PlannedTask | undefined,
  language: WorkLanguage,
): TaskDetails {
  return {
    gardenId: garden.id,
    bedId: task?.bedId ?? bedId,
    activityType: task?.activityType ?? 'planting',
    plannedDate: date,
    title,
    notes,
    ...(task
      ? { workRecap: task.workRecap ?? '', workItems: structuredClone(task.workItems ?? []) }
      : generateTaskWork(garden, { bedId, activity: 'planting' }, language)),
  };
}

function transplantCheck(recording: TransplantRecording): TransplantCheck | undefined {
  if (!recording.batch) return undefined;
  return {
    batch: recording.batch,
    placed: !!recording.layout,
    positions: recording.positions,
    sourceSplit: recording.sourceSplit,
    homeGrown: recording.homeGrown,
    plannedHomeGrown: recording.plannedHomeGrown,
    sourcesConfirmed: recording.sourcesConfirmed,
  };
}
