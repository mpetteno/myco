import { useState } from 'react';
import type { FormEvent } from 'react';

import { layoutActivityTypes } from '@/domain/activities/activities';
import type { ActivityDetails, Activity } from '@/domain/activities/activities';
import { generateActivityWork } from '@/domain/activities/activityWork';
import type { WorkLanguage } from '@/domain/activities/activityWork';
import { greenManureCutWork } from '@/domain/activities/greenManurePlan';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import { useSeedbedQuantities } from '@/features/actual-state/hooks/useSeedbedQuantities';
import { useTransplantRecording } from '@/features/actual-state/hooks/useTransplantRecording';
import type { TransplantRecording } from '@/features/actual-state/hooks/useTransplantRecording';
import type { DialogAction, ChangeSubmission, SubmitChange } from '@/features/actual-state/types/gardenChange';
import { actionHelpKey, actionLabelKey } from '@/features/actual-state/utils/changeDialogText';
import { checkSubmission, transplantLossesShown } from '@/features/actual-state/utils/changeSubmission';
import type { TransplantCheck } from '@/features/actual-state/utils/changeSubmission';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { GreenManureCutAdvice } from '@/features/planning/components/work/GreenManureCutAdvice';
import { RecordingPhotosField } from '@/features/records/components/RecordingPhotosField';
import { useRecordingPhotos } from '@/features/records/hooks/useRecordingPhotos';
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

import { ChangeRecordFields } from './ChangeRecordFields';
import { ChangeReviseFields } from './ChangeReviseFields';
import { TransplantRecordFields } from './TransplantRecordFields';

/** What the dialog opens with: the date, title and notes, and the bed of new work. */
export type DialogStart = { date: string; title: string; notes?: string; bedId?: string };

type Props = {
  action: DialogAction;
  garden: SavedGarden;
  start: DialogStart;
  activity?: Activity;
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
  onChange: (checked: boolean) => void;
};

export function GardenChangeDialog({ action, garden, start, activity, inline = false, onClose, onSubmit }: Props) {
  const { t, locale } = useI18n();
  const today = useToday();
  const display = useCatalogueText();
  const photos = useRecordingPhotos(garden.id);
  const save = useSave({
    name: 'timeline-dialog',
    save: ({ recordDetails, ...submission }: ChangeSubmission) =>
      photos.recordWith((photoPaths) => onSubmit({ ...submission, recordDetails: { ...recordDetails, photoPaths } })),
  });
  // What the checks before a save found, which the failure of a save replaces.
  const [checkError, setCheckError] = useState<Message | null>(null);
  const failure = save.failure && errorText(save.failure, t);
  const error = checkError ? messageText(t, checkError) : (failure ?? '');
  const transplant = useTransplantRecording(activity, garden, action === 'done');
  const quantities = useSeedbedQuantities(activity);
  const [details, setDetails] = useState<ActivityDetails>(() =>
    startDetails(garden, start, activity, { t, locale, display }),
  );
  const [initialDetails] = useState(details);
  const [confirmed, setConfirmed] = useState(false);
  const recordDraft = action === 'done' && !activity;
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
    JSON.stringify(details) !== JSON.stringify(initialDetails) ||
    confirmed ||
    transplant.changed ||
    quantities.changed ||
    photos.dirty;
  const form = useFormLeave({ dirty: dirty || save.pending, pending: save.pending, submit, discard: onClose });

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (photos.blocked) return false;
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
    const { recordDetails, actual } = checked;
    const outcome = await save.run({ details, recordDetails, target: activity, actual });
    return outcome.status === 'saved';
  }

  function regenerateWork() {
    const work = cut
      ? greenManureCutWork(cut.profile, t)
      : generateActivityWork(
          garden,
          { bedId: details.bedId, activity: details.activityType, areaId: activity?.areaId },
          { t, locale, display },
        );
    setDetails({ ...details, ...work });
  }

  const content = (
    <form data-timeline-form ref={form} noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
      {inline && <h3 className="font-semibold">{label}</h3>}
      <Hint size="sm">{t(actionHelpKey(action, !!activity?.draftActivity))}</Hint>
      {error && <ErrorText role="alert">{error}</ErrorText>}
      <fieldset disabled={save.pending} className="space-y-4">
        <ChangeRecordFields
          action={action}
          details={details}
          beds={garden.beds}
          titleReadOnly={action === 'done' && !!activity}
          latestDay={pastOnly ? today : LAST_DAY}
          chooseScope={recordDraft}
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
        {action === 'done' && <RecordingPhotosField photos={photos} name={details.title} disabled={save.pending} />}
        {action === 'done' && <DoneConfirmation checked={confirmed} cut={!!cut} onChange={setConfirmed} />}
      </fieldset>
      <DialogButtons
        label={label}
        danger={action === 'cancel' || action === 'remove' || action === 'deleteRecord'}
        busyLabel={t(action === 'deleteRecord' ? 'editor.deleting' : 'common.saving')}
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
      {t(cut ? 'greenManure.confirmCut' : 'activity.confirm')}
    </label>
  );
}

// The work as the dialog opens it: the planned activity's own, or new work written from the garden.
function startDetails(
  garden: SavedGarden,
  { date, title, notes = '', bedId = '' }: DialogStart,
  activity: Activity | undefined,
  language: WorkLanguage,
): ActivityDetails {
  return {
    gardenId: garden.id,
    bedId: activity?.bedId ?? bedId,
    activityType: activity?.activityType ?? 'planting',
    plannedDate: date,
    title,
    notes,
    ...(activity
      ? { workRecap: activity.workRecap ?? '', workItems: structuredClone(activity.workItems ?? []) }
      : generateActivityWork(garden, { bedId, activity: 'planting' }, language)),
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
