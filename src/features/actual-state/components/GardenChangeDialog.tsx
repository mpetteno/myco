import { useState } from 'react';
import type { FormEvent } from 'react';

import { layoutActivityTypes } from '@/domain/activities/activities';
import type { Activity } from '@/domain/activities/activities';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { plantedInTurns } from '@/domain/layout/succession';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import { useChangeDetails } from '@/features/actual-state/hooks/useChangeDetails';
import type { DialogStart } from '@/features/actual-state/hooks/useChangeDetails';
import { useSeedbedQuantities } from '@/features/actual-state/hooks/useSeedbedQuantities';
import { useSpreadMaterials } from '@/features/actual-state/hooks/useSpreadMaterials';
import { useTransplantRecording } from '@/features/actual-state/hooks/useTransplantRecording';
import type { TransplantRecording } from '@/features/actual-state/hooks/useTransplantRecording';
import type { DialogAction, ChangeSubmission, SubmitChange } from '@/features/actual-state/types/gardenChange';
import { actionHelpKey, actionLabelKey } from '@/features/actual-state/utils/changeDialogText';
import { fieldError, unplacedError } from '@/features/actual-state/utils/changeProblems';
import type { ChangeProblem } from '@/features/actual-state/utils/changeProblems';
import { checkSubmission, transplantLossesShown } from '@/features/actual-state/utils/changeSubmission';
import type { TransplantCheck } from '@/features/actual-state/utils/changeSubmission';
import { SpreadMaterialsField } from '@/features/calendar/components/SpreadMaterialsField';
import { GreenManureCutAdvice } from '@/features/planning/components/work/GreenManureCutAdvice';
import { RecordingPhotosField } from '@/features/records/components/RecordingPhotosField';
import { useRecordingPhotos } from '@/features/records/hooks/useRecordingPhotos';
import { SeedbedCompletionFields } from '@/features/seedbed/components/SeedbedCompletionFields';
import { errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useToday } from '@/shared/hooks/useToday';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { CheckboxField } from '@/shared/ui/CheckboxField';
import { warningText } from '@/shared/ui/classNames';
import { ErrorText } from '@/shared/ui/ErrorText';
import { useInvalidFocus } from '@/shared/ui/focusFirstInvalid';
import { Hint } from '@/shared/ui/Hint';
import { Sheet } from '@/shared/ui/Sheet';
import { LAST_DAY } from '@/shared/units/days';

import { ChangeRecordFields } from './ChangeRecordFields';
import { ChangeReviseFields } from './ChangeReviseFields';
import { DeletePlannedField } from './DeletePlannedField';
import { TransplantRecordFields } from './TransplantRecordFields';

type Props = {
  action: DialogAction;
  garden: SavedGarden;
  start: DialogStart;
  activity?: Activity;
  /** For a draft being deleted: how many activities are still planned from it, undefined when that is not known. */
  plannedCount?: number;
  inline?: boolean;
  onClose: () => void;
  onSubmit: SubmitChange;
};

type DialogButtonsProps = {
  /** The submit label, the name of the action. */
  label: string;
  /** Whether the action takes something away, shown as a danger. */
  danger: boolean;
  /** What the submit says while it runs. */
  busyLabel: string;
  /** The photos keep the dialog from being saved. */
  blocked: boolean;
  pending: boolean;
  onClose: () => void;
};

type DoneConfirmationProps = {
  checked: boolean;
  /** Whether the work is a green manure cut, which is confirmed in its own words. */
  cut: boolean;
  /** What kept the last submit from being saved: the box says it when it is about the box. */
  problem: ChangeProblem | null;
  onChange: (checked: boolean) => void;
};

export function GardenChangeDialog(props: Props) {
  const { action, garden, start, activity, plannedCount, inline = false, onClose, onSubmit } = props;
  const { t } = useI18n();
  const today = useToday();
  const photos = useRecordingPhotos(garden.id);
  const save = useSave({
    name: 'timeline-dialog',
    save: ({ recordDetails, ...submission }: ChangeSubmission) =>
      photos.recordWith((photoPaths) => onSubmit({ ...submission, recordDetails: { ...recordDetails, photoPaths } })),
    marks: photos.marks,
  });
  // What the checks before a save found, which the failure of a save replaces. The field it is about says it.
  const [problem, setProblem] = useState<ChangeProblem | null>(null);
  const failure = save.failure && errorText(save.failure, t);
  const error = problem ? unplacedError(problem, t) : failure;
  const transplant = useTransplantRecording(activity, garden, action === 'done');
  const quantities = useSeedbedQuantities(activity);
  const fields = useChangeDetails({ action, garden, start, activity });
  const { details, change: setDetails } = fields;
  const materials = useSpreadMaterials(action, garden, activity);
  const [confirmed, setConfirmed] = useState(false);
  const [withPlanned, setWithPlanned] = useState(true);
  const recordDraft = action === 'done' && !activity;
  const offersPlanned = action === 'remove' && plannedCount !== 0;
  const cut = activity?.greenManureCut;
  const seedbedType = isSeedbedActivityType(details.activityType) ? details.activityType : undefined;
  const seedbedLines = activity?.seedbedLines ?? [];
  // Work done and corrections of records cannot be dated after today.
  const pastOnly = action === 'done' || action === 'correct';
  const fixedType = activity && (activity.draftActivity || isSeedbedActivityType(activity.activityType));
  const types = fixedType ? [activity.activityType] : layoutActivityTypes;
  const label = t(actionLabelKey(action));
  const transplanted = transplantCheck(transplant);
  const showSeedbedFields = action === 'done' && seedbedType && (!transplanted || transplantLossesShown(transplanted));
  const dirty =
    fields.changed || confirmed || transplant.changed || quantities.changed || !!materials.changed || photos.dirty;
  const leave = useFormLeave({ dirty: dirty || save.pending, pending: save.pending, submit, discard: onClose });
  const { form, refuse } = useInvalidFocus(leave);

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (photos.blocked) return false;
    const checked = checkSubmission({
      action,
      details,
      confirmed,
      recordDraft,
      transplant: transplanted,
      fields: quantities.fields,
      seedbedDone: action === 'done' && !!seedbedType,
    });
    if (checked.error !== null) {
      save.clear();
      setProblem(checked);
      refuse();
      return false;
    }
    setProblem(null);
    const written = fields.written();
    const recordDetails = { ...checked.recordDetails, title: written.title };
    const sent = { details: written, recordDetails, target: activity, actual: checked.actual };
    const outcome = await save.run({
      ...sent,
      amendments: materials.changed,
      withPlanned: offersPlanned && withPlanned,
    });
    return outcome.status === 'saved';
  }

  const content = (
    <form data-timeline-form ref={form} noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
      {inline && <h3 className="font-semibold">{label}</h3>}
      <Hint size="sm">{t(actionHelpKey(action, recordDraft))}</Hint>
      {recordDraft && plantedInTurns(garden) && <p className={`text-sm ${warningText}`}>{t('activity.turnsWhole')}</p>}
      {error && <ErrorText role="alert">{error}</ErrorText>}
      <fieldset disabled={save.pending} className="space-y-4">
        <ChangeRecordFields
          action={action}
          details={details}
          beds={garden.beds}
          titleReadOnly={action === 'done' && !!activity}
          latestDay={pastOnly ? today : LAST_DAY}
          chooseScope={recordDraft}
          problem={problem}
          onDetails={setDetails}
        />
        {cut && (action === 'revise' || action === 'done') && (
          <GreenManureCutAdvice
            profile={cut.profile}
            sowingDate={activity?.greenManureSownOn ?? ''}
            cutDate={details.plannedDate}
            nextCropDate={cut.nextCropDate}
            onUseDate={action === 'revise' ? (plannedDate) => setDetails({ ...details, plannedDate }) : undefined}
          />
        )}
        {action === 'revise' && (
          <ChangeReviseFields
            details={details}
            types={types}
            seedbedLines={seedbedLines}
            pending={save.pending}
            onDetails={setDetails}
            onGenerate={fields.generate}
          />
        )}
        {transplant.batch && transplant.layout && (
          <TransplantRecordFields
            batch={transplant.batch}
            layout={transplant.layout}
            recording={transplant}
            error={fieldError(problem, 'homeGrown', t)}
          />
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
        {materials.field && <SpreadMaterialsField done {...materials.field} />}
        {action === 'done' && <RecordingPhotosField photos={photos} name={details.title} disabled={save.pending} />}
        {offersPlanned && <DeletePlannedField count={plannedCount} checked={withPlanned} onChange={setWithPlanned} />}
        {action === 'done' && (
          <DoneConfirmation checked={confirmed} cut={!!cut} problem={problem} onChange={setConfirmed} />
        )}
      </fieldset>
      <DialogButtons
        label={label}
        danger={action === 'cancel' || action === 'remove' || action === 'deleteRecord'}
        busyLabel={t(action === 'deleteRecord' || action === 'remove' ? 'editor.deleting' : 'common.saving')}
        blocked={photos.blocked}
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
function DialogButtons({ label, danger, busyLabel, blocked, pending, onClose }: DialogButtonsProps) {
  const { t } = useI18n();
  return (
    <div data-phone-form-actions className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
      <Button
        type="submit"
        variant={danger ? 'danger' : 'primary'}
        disabled={blocked}
        busy={pending}
        busyLabel={busyLabel}
      >
        {label}
      </Button>
      <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
        {t('common.cancel')}
      </Button>
    </div>
  );
}

// The box that confirms the work was done.
function DoneConfirmation({ checked, cut, problem, onChange }: DoneConfirmationProps) {
  const { t } = useI18n();
  return (
    <CheckboxField
      label={t(cut ? 'greenManure.confirmCut' : 'activity.confirm')}
      required
      checked={checked}
      error={fieldError(problem, 'confirmation', t)}
      onChange={(event) => onChange(event.target.checked)}
    />
  );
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
