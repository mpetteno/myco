import { useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';

import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import { greenManureCutWork } from '@/domain/activities/greenManurePlan';
import { generateTaskWork } from '@/domain/activities/taskWork';
import { homeGrownCount, transplantArea } from '@/domain/activities/transplantPositions';
import { layoutActivityTypes, validateTask, activityTypeLabels } from '@/domain/activities/workModel';
import type { TaskDetails } from '@/domain/activities/workModel';
import { LAST_DAY } from '@/domain/calendar/days';
import { MAX_NOTES_LENGTH, MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { groundApplication, validAmount } from '@/domain/layout/groundWork';
import type { GardenEventDetails } from '@/domain/records/gardenHistory';
import { dayKey, validateEventDetails } from '@/domain/records/gardenHistory';
import { isSeedbedPlanType, validActual } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedActual } from '@/domain/seedbed/recordedSeedbed';
import { timelineError } from '@/features/actual-state/api/timelineRepository';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { GreenManureCutAdvice } from '@/features/planning/components/work/GreenManureCutAdvice';
import { GroundWorkPreview } from '@/features/planning/components/work/GroundWorkPreview';
import { TaskWorkFields } from '@/features/planning/components/work/TaskWorkFields';
import { TransplantPositionPicker } from '@/features/planning/components/work/TransplantPositionPicker';
import { SeedbedCompletionFields } from '@/features/seedbed/components/SeedbedCompletionFields';
import type { ActualFields } from '@/features/seedbed/components/SeedbedCompletionFields';
import { SeedbedPlanPreview } from '@/features/seedbed/components/SeedbedPlanPreview';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { plainInput } from '@/shared/ui/classNames';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { Select } from '@/shared/ui/Select';
import { Sheet } from '@/shared/ui/Sheet';

export type TimelineAction =
  | 'copy'
  | 'rename'
  | 'plan'
  | 'done'
  | 'correct'
  | 'revise'
  | 'cancel'
  | 'remove'
  | 'deleteRecord';

/** Saves what the dialog holds: the work, the record, and the seedbed and product amounts actually used. */
export type TimelineSubmit = (
  details: TaskDetails,
  event: GardenEventDetails,
  target?: PlannedTask,
  actual?: readonly SeedbedActual[],
  actualProductAmount?: number,
) => Promise<void>;

export function TimelineDialog({
  action,
  garden,
  date,
  title,
  notes = '',
  task,
  inline = false,
  bedId = '',
  pastCompletion = false,
  onClose,
  onSubmit,
}: {
  action: Exclude<TimelineAction, 'plan'>;
  garden: SavedGarden;
  date: string;
  title: string;
  notes?: string;
  task?: PlannedTask;
  inline?: boolean;
  bedId?: string;
  pastCompletion?: boolean;
  onClose: () => void;
  onSubmit: TimelineSubmit;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [details, setDetails] = useState<TaskDetails>(() => ({
    gardenId: garden.id,
    bedId: task?.bedId ?? bedId,
    activityType: task?.activityType ?? 'planting',
    plannedDate: date,
    title,
    notes,
    ...(task
      ? { workRecap: task.workRecap ?? '', workItems: structuredClone(task.workItems ?? []) }
      : generateTaskWork(garden, { bedId, activity: 'planting' }, { t, locale, display })),
  }));
  const [initialDetails] = useState(details);
  const [confirmed, setConfirmed] = useState(false),
    [pending, setPending] = useState(false),
    [error, setError] = useState('');
  const submitting = useRef(false);
  const revise = action === 'revise';
  const recordDraft = action === 'done' && !task;
  const cut = task?.greenManureCut;
  const application =
    action === 'done' && task?.groundWork?.product ? groundApplication(task.groundWork.work) : undefined;
  const [productAmount, setProductAmount] = useState('');
  const seedbedType = isSeedbedPlanType(details.activityType) ? details.activityType : undefined;
  const seedbedLines = task?.seedbedPlan ?? [];
  const transplant = action === 'done' ? task?.transplantBatch : undefined;
  const [positions, setPositions] = useState(() => transplant?.positions ?? []);
  const sourceSplit = transplant?.seedbedCount !== undefined;
  const plannedHomeGrown = transplant ? homeGrownCount(transplant) : 0;
  const [actualHomeGrown, setActualHomeGrown] = useState(String(plannedHomeGrown));
  const [sourcesConfirmed, setSourcesConfirmed] = useState(false);
  const homeGrown = actualHomeGrown === '' ? NaN : Number(actualHomeGrown);
  const [actualFields, setActualFields] = useState<readonly ActualFields[]>(() =>
    (task?.seedbedPlan ?? []).map((line) => ({ actual: String(line.planned), lost: '', discarded: '' })),
  );
  const transplantLayout = useMemo(
    () => (transplant && task ? transplantArea(task.plannedSnapshot ?? garden, task) : undefined),
    [transplant, task, garden],
  );
  const fixedType = task && (task.draftActivity || isSeedbedPlanType(task.activityType));
  const types = fixedType ? [task.activityType] : layoutActivityTypes;
  const label = t(
    action === 'rename'
      ? 'workspace.rename'
      : action === 'copy'
        ? 'workspace.newDraft'
        : action === 'done'
          ? 'timeline.done'
          : action === 'correct'
            ? 'timeline.saveCorrection'
            : action === 'revise'
              ? 'timeline.reschedule'
              : action === 'cancel'
                ? 'timeline.cancelPlan'
                : action === 'deleteRecord'
                  ? 'timeline.deleteRecord'
                  : 'timeline.remove',
  );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return false;
    const record = { date: details.plannedDate, title: details.title, notes: details.notes };
    const problem = revise
      ? validateTask(details, t)
      : action === 'copy' || action === 'rename'
        ? !details.title.trim() || details.title.length > MAX_TITLE_LENGTH
          ? t('timeline.invalid')
          : null
        : ['done', 'correct'].includes(action)
          ? validateEventDetails(record, t)
          : null;
    if (problem || (action === 'done' && !confirmed)) {
      setError(problem ?? t(cut ? 'greenManure.confirmCut' : 'timeline.doneHelp'));
      return false;
    }
    if ((recordDraft || pastCompletion || transplant) && record.date > dayKey()) {
      setError(t('timeline.recordFutureDate'));
      return false;
    }
    if (transplant && (!transplantLayout || !positions.length)) {
      setError(t('timeline.invalidTransplantPositions'));
      return false;
    }
    if (
      sourceSplit &&
      (!validActual(homeGrown) ||
        homeGrown > positions.length ||
        (!sourcesConfirmed &&
          plannedHomeGrown > 0 &&
          plannedHomeGrown < transplant.positions.length &&
          positions.length !== transplant.positions.length))
    ) {
      setError(t('timeline.confirmTransplantSources'));
      return false;
    }
    const selectedPositions = new Set(positions);
    const actual: readonly SeedbedActual[] | undefined = transplant
      ? [
          {
            positions: transplant.positions.filter((position) => selectedPositions.has(position)),
            actual: positions.length,
            lost: Number(actualFields[0]?.lost ?? ''),
            discarded: Number(actualFields[0]?.discarded ?? ''),
            ...(sourceSplit ? { seedbedCount: homeGrown } : {}),
          },
        ]
      : action === 'done' && seedbedType
        ? actualFields.map((field) => ({
            actual: field.actual.trim() ? Number(field.actual) : NaN,
            lost: Number(field.lost),
            discarded: Number(field.discarded),
          }))
        : undefined;
    if (
      actual &&
      (actual.some(({ actual, lost, discarded }) => ![actual, lost, discarded].every(validActual)) ||
        !actual.some((field) => field.actual > 0))
    ) {
      setError(t('seedbed.checkQuantities'));
      return false;
    }
    const actualProductAmount = application ? Number(productAmount) : undefined;
    if (actualProductAmount !== undefined && !validAmount(actualProductAmount)) {
      setError(t('ground.invalid'));
      return false;
    }
    submitting.current = true;
    setPending(true);
    setError('');
    try {
      await onSubmit(details, record, task, actual, actualProductAmount);
      return true;
    } catch (problem) {
      const failure = timelineError(problem);
      setError(storageErrorText(failure, t));
      return false;
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  const dirty =
    JSON.stringify(details) !== JSON.stringify(initialDetails) ||
    confirmed ||
    !!productAmount ||
    positions.length !== (transplant?.positions.length ?? 0) ||
    actualHomeGrown !== String(plannedHomeGrown) ||
    actualFields.some(
      (field, index) => field.actual !== String(task?.seedbedPlan?.[index]?.planned) || field.lost || field.discarded,
    );
  const form = useFormLeave({ dirty: dirty || pending, pending, submit, discard: onClose });
  const content = (
    <form data-timeline-form ref={form} onSubmit={(event) => void submit(event)} className="space-y-4">
      {inline && <h3 className="font-semibold">{label}</h3>}
      <Hint size="sm">
        {t(
          action === 'done'
            ? task?.draftActivity
              ? 'timeline.activityDoneHelp'
              : 'timeline.doneHelp'
            : action === 'correct'
              ? 'timeline.correctHelp'
              : action === 'remove'
                ? 'timeline.removeHelp'
                : action === 'deleteRecord'
                  ? 'timeline.deleteRecordHelp'
                  : 'timeline.help',
        )}
      </Hint>
      {error && <ErrorText role="alert">{error}</ErrorText>}
      <fieldset disabled={pending} className="space-y-4">
        {!['cancel', 'remove', 'deleteRecord'].includes(action) && (
          <label className="block text-sm">
            {t(action === 'copy' || action === 'rename' ? 'timeline.name' : 'timeline.title')}
            <input
              className={plainInput}
              readOnly={action === 'done' && !!task}
              required
              maxLength={MAX_TITLE_LENGTH}
              value={details.title}
              onChange={(e) => setDetails({ ...details, title: e.target.value })}
            />
          </label>
        )}
        {!['copy', 'rename', 'cancel', 'remove', 'deleteRecord'].includes(action) && (
          <>
            <label className="block text-sm">
              {t('timeline.date')}
              <input
                type="date"
                required
                min="0001-01-01"
                max={recordDraft || pastCompletion || transplant ? dayKey() : LAST_DAY}
                className={plainInput}
                value={details.plannedDate}
                onChange={(e) => setDetails({ ...details, plannedDate: e.target.value })}
              />
            </label>
            <label className="block text-sm">
              {t('timeline.notes')}
              <textarea
                className={plainInput}
                maxLength={MAX_NOTES_LENGTH}
                rows={3}
                value={details.notes}
                onChange={(e) => setDetails({ ...details, notes: e.target.value })}
              />
            </label>
          </>
        )}
        {recordDraft && (
          <label className="block text-sm">
            {t('timeline.scope')}
            <Select
              className="mt-1 block w-full"
              value={details.bedId}
              onChange={(e) => setDetails({ ...details, bedId: e.target.value })}
            >
              {details.bedId && !garden.beds.some((bed) => bed.id === details.bedId) && (
                <option value={details.bedId} disabled>
                  {t('workspace.choosePlanScope')}
                </option>
              )}
              <option value="">{t('timeline.whole')}</option>
              {garden.beds.map((bed) => (
                <option value={bed.id} key={bed.id}>
                  {bed.name}
                </option>
              ))}
            </Select>
          </label>
        )}
        {cut && (action === 'revise' || action === 'done') && (
          <GreenManureCutAdvice
            profile={cut.profile}
            sowingDate={task?.greenManureSownOn ?? ''}
            cutDate={details.plannedDate}
            nextCropDate={cut.nextCropDate}
            onUseDate={action === 'revise' ? (plannedDate) => setDetails({ ...details, plannedDate }) : undefined}
          />
        )}
        {revise && (
          <>
            <label className="block text-sm">
              {t('timeline.type')}
              <Select
                className="mt-1 block w-full"
                value={details.activityType}
                disabled={types.length === 1}
                onChange={(event) => {
                  const activityType = event.target.value as TaskDetails['activityType'];
                  setDetails({
                    ...details,
                    activityType,
                    bedId: activityType === 'seedbed_sowing' ? '' : details.bedId,
                    ...(isSeedbedPlanType(activityType) ? { workRecap: '', workItems: [] } : {}),
                  });
                }}
              >
                {types.map((type) => (
                  <option key={type} value={type}>
                    {t(activityTypeLabels[type])}
                  </option>
                ))}
              </Select>
            </label>
            {seedbedType ? (
              <SeedbedPlanPreview lines={seedbedLines} type={seedbedType} />
            ) : (
              <TaskWorkFields
                pending={pending}
                work={{ workRecap: details.workRecap ?? '', workItems: details.workItems ?? [] }}
                onChange={(work) => setDetails({ ...details, ...work })}
                onGenerate={() =>
                  setDetails({
                    ...details,
                    ...(cut
                      ? greenManureCutWork(cut.profile, t)
                      : generateTaskWork(
                          garden,
                          { bedId: details.bedId, activity: details.activityType, areaId: task?.areaId },
                          {
                            t,
                            locale,
                            display,
                          },
                        )),
                  })
                }
              />
            )}
          </>
        )}
        {transplant && transplantLayout && (
          <>
            <p className="text-sm">{t('timeline.transplantRemainingHelp')}</p>
            <TransplantPositionPicker
              layout={transplantLayout}
              selected={positions}
              selectable={transplant.positions}
              onChange={(next) => {
                setPositions(next);
                if (!sourceSplit) return;
                if (next.length === transplant.positions.length) setActualHomeGrown(String(plannedHomeGrown));
                else if (plannedHomeGrown === 0 || plannedHomeGrown === transplant.positions.length)
                  setActualHomeGrown(String(plannedHomeGrown ? next.length : 0));
                else setActualHomeGrown('');
                setSourcesConfirmed(false);
              }}
              recording
            />
            {sourceSplit && (
              <div className="space-y-2">
                <label className="block text-sm">
                  {t('timeline.actualHomeGrown')}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    max={positions.length}
                    required
                    className={plainInput}
                    value={actualHomeGrown}
                    onChange={(event) => {
                      setActualHomeGrown(event.target.value);
                      setSourcesConfirmed(true);
                    }}
                  />
                </label>
                {validActual(homeGrown) && homeGrown <= positions.length && (
                  <p className="text-sm">
                    {t('timeline.actualPurchasedCount', { count: positions.length - homeGrown })}
                  </p>
                )}
              </div>
            )}
          </>
        )}
        {action === 'done' &&
          seedbedType &&
          (!transplant || plannedHomeGrown > 0 || (sourceSplit && homeGrown > 0)) && (
            <SeedbedCompletionFields
              lines={seedbedLines}
              type={seedbedType}
              fields={actualFields}
              positions={!!transplant}
              onChange={(index, field, value) =>
                setActualFields((previous) =>
                  previous.map((entry, row) => (row === index ? { ...entry, [field]: value } : entry)),
                )
              }
            />
          )}
        {action === 'done' && task?.groundWork && <GroundWorkPreview task={task} />}
        {application && (
          <label className="block text-sm">
            {t('ground.actual')} ({application.dose.unit})
            <input
              type="number"
              step="any"
              min="0"
              required
              className={plainInput}
              value={productAmount}
              onChange={(event) => setProductAmount(event.target.value)}
            />
          </label>
        )}
        {action === 'done' && (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              required
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="h-5 w-5"
            />
            {t(cut ? 'greenManure.confirmCut' : 'timeline.confirm')}
          </label>
        )}
      </fieldset>
      <div data-phone-form-actions className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <Button
          type="submit"
          variant={action === 'cancel' || action === 'remove' || action === 'deleteRecord' ? 'danger' : 'primary'}
          disabled={pending}
        >
          {label}
        </Button>
        <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
          {t('timeline.cancel')}
        </Button>
      </div>
    </form>
  );
  return inline ? (
    content
  ) : (
    <Sheet
      phoneFull={action === 'done' || action === 'revise' || action === 'correct'}
      title={label}
      dismissible={!pending}
      onClose={onClose}
    >
      {content}
    </Sheet>
  );
}
