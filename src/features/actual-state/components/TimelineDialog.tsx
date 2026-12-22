import { useState } from 'react';
import type { FormEvent } from 'react';

import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import { greenManureCutWork } from '@/domain/activities/greenManurePlan';
import { generateTaskWork } from '@/domain/activities/taskWork';
import type { WorkLanguage } from '@/domain/activities/taskWork';
import { layoutActivityTypes } from '@/domain/activities/workModel';
import type { TaskDetails } from '@/domain/activities/workModel';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import { useSeedbedQuantities } from '@/features/actual-state/hooks/useSeedbedQuantities';
import { useTransplantRecording } from '@/features/actual-state/hooks/useTransplantRecording';
import type { TransplantRecording } from '@/features/actual-state/hooks/useTransplantRecording';
import type { DialogAction, TimelineSubmission, TimelineSubmit } from '@/features/actual-state/types/timelineAction';
import { actionHelpKey, actionLabelKey } from '@/features/actual-state/utils/timelineDialogText';
import { checkSubmission, transplantLossesShown } from '@/features/actual-state/utils/timelineSubmission';
import type { TransplantCheck } from '@/features/actual-state/utils/timelineSubmission';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { GreenManureCutAdvice } from '@/features/planning/components/work/GreenManureCutAdvice';
import { SeedbedCompletionFields } from '@/features/seedbed/components/SeedbedCompletionFields';
import { errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useToday } from '@/shared/hooks/useToday';
import { messageText } from '@/shared/i18n/i18n';
import type { Message } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { focusFirstInvalid } from '@/shared/ui/focusFirstInvalid';
import { Hint } from '@/shared/ui/Hint';
import { Sheet } from '@/shared/ui/Sheet';
import { LAST_DAY } from '@/shared/units/days';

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
  onClose: () => void;
  onSubmit: TimelineSubmit;
};

type DialogButtonsProps = {
  /** The submit label, the name of the action. */
  label: string;
  /** Whether the action takes something away, shown as a danger. */
  danger: boolean;
  pending: boolean;
  onClose: () => void;
};

type DoneConfirmationProps = {
  checked: boolean;
  /** Whether the work is a green manure cut, which is confirmed in its own words. */
  cut: boolean;
  onChange: (checked: boolean) => void;
};

export function TimelineDialog({ action, garden, start, task, inline = false, onClose, onSubmit }: Props) {
  const { t, locale } = useI18n();
  const today = useToday();
  const display = useCatalogueText();
  const save = useSave({ name: 'timeline-dialog', save: (submission: TimelineSubmission) => onSubmit(submission) });
  // What the checks before a save found, which the failure of a save replaces.
  const [checkError, setCheckError] = useState<Message | null>(null);
  const failure = save.failure && errorText(save.failure, t);
  const error = checkError ? messageText(t, checkError) : (failure ?? '');
  const transplant = useTransplantRecording(task, garden, action === 'done');
  const quantities = useSeedbedQuantities(task);
  const [details, setDetails] = useState<TaskDetails>(() => startDetails(garden, start, task, { t, locale, display }));
  const [initialDetails] = useState(details);
  const [confirmed, setConfirmed] = useState(false);
  const recordDraft = action === 'done' && !task;
  const cut = task?.greenManureCut;
  const seedbedType = isSeedbedActivityType(details.activityType) ? details.activityType : undefined;
  const seedbedLines = task?.seedbedLines ?? [];
  // Work done and corrections of records cannot be dated after today.
  const pastOnly = action === 'done' || action === 'correct';
  const fixedType = task && (task.draftActivity || isSeedbedActivityType(task.activityType));
  const types = fixedType ? [task.activityType] : layoutActivityTypes;
  const label = t(actionLabelKey(action));
  const transplanted = transplantCheck(transplant);
  const showSeedbedFields = action === 'done' && seedbedType && (!transplanted || transplantLossesShown(transplanted));
  const dirty =
    JSON.stringify(details) !== JSON.stringify(initialDetails) || confirmed || transplant.changed || quantities.changed;
  const form = useFormLeave({ dirty: dirty || save.pending, pending: save.pending, submit, discard: onClose });

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const checked = checkSubmission({
      action,
      details,
      confirmed,
      cut: !!cut,
      recordDraft,
      transplant: transplanted,
      fields: quantities.fields,
      seedbedDone: action === 'done' && !!seedbedType,
    });
    if (checked.error !== null) {
      save.clear();
      setCheckError(checked.error);
      focusFirstInvalid(form.current);
      return false;
    }
    setCheckError(null);
    const { event: record, actual } = checked;
    const outcome = await save.run({ details, event: record, target: task, actual });
    return outcome.status === 'saved';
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
      {error && <ErrorText role="alert">{error}</ErrorText>}
      <fieldset disabled={save.pending} className="space-y-4">
        <TimelineRecordFields
          action={action}
          details={details}
          beds={garden.beds}
          titleReadOnly={action === 'done' && !!task}
          latestDay={pastOnly ? today : LAST_DAY}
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
      full={action === 'done' || action === 'revise' || action === 'correct'}
    >
      {content}
    </Sheet>
  );
}

// The submit and cancel buttons of the dialog.
function DialogButtons({ label, danger, pending, onClose }: DialogButtonsProps) {
  const { t } = useI18n();
  return (
    <div data-phone-form-actions className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
      <Button type="submit" variant={danger ? 'danger' : 'primary'} disabled={pending}>
        {label}
      </Button>
      <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
        {t('timeline.cancel')}
      </Button>
    </div>
  );
}

// The box that confirms the work was done.
function DoneConfirmation({ checked, cut, onChange }: DoneConfirmationProps) {
  const { t } = useI18n();
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm">
      <input
        type="checkbox"
        required
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-5 w-5"
      />
      {t(cut ? 'greenManure.confirmCut' : 'timeline.confirm')}
    </label>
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
    homeGrown: recording.homeGrown,
    plannedHomeGrown: recording.plannedHomeGrown,
    sourcesConfirmed: recording.sourcesConfirmed,
  };
}
