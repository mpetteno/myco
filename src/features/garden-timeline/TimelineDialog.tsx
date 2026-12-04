import { useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { useFormLeave } from '../../shared/navigation/WorkspaceNavigation';
import { Select } from '../../shared/ui/SelectField';
import { Button } from '../../shared/ui/Button';
import { Sheet } from '../../shared/ui/Sheet';
import type { SavedGarden } from '../gardens/gardenDocument';
import { layoutActivityTypes, plannedActivityTypes, validateTask } from '../work-calendar/workModel';
import type { TaskDetails } from '../work-calendar/workModel';
import { TaskWorkFields } from '../work-calendar/TaskWorkFields';
import { generateTaskWork } from '../work-calendar/taskWork';
import type { GardenEventDetails } from '../history/gardenHistory';
import { validateEventDetails } from '../history/gardenHistory';
import { timelineError } from './timelineRepository';
import type { PlannedTask } from './gardenTimeline';
import { SeedbedCompletionFields, SeedbedPlanPreview } from '../seedbed/SeedbedActivityFields';
import type { ActualFields } from '../seedbed/SeedbedActivityFields';
import { isSeedbedPlanType, seedbedPlanLines, validActual } from '../seedbed/recordedSeedbed';
import type { SeedbedActual } from '../seedbed/recordedSeedbed';

export type TimelineAction = 'copy' | 'rename' | 'plan' | 'done' | 'correct' | 'revise' | 'cancel' | 'remove' | 'deleteRecord';
export function TimelineDialog({ action, garden, date, title, notes = '', task, planChoices = [], inline = false, bedId = '', onClose, onSubmit }: {
  action: TimelineAction; garden: SavedGarden; date: string; title: string; notes?: string; task?: PlannedTask; planChoices?: PlannedTask[]; inline?: boolean; bedId?: string;
  onClose: () => void; onSubmit: (details: TaskDetails, event: GardenEventDetails, target?: PlannedTask, actual?: SeedbedActual[]) => Promise<void>;
}) {
  const { t } = useI18n();
  const [details, setDetails] = useState<TaskDetails>(() => ({gardenId:garden.id,bedId:task?.bedId??bedId,activityType:task?.activityType??'planting',plannedDate:date,title,notes,
    ...(task ? {workRecap:task.workRecap??'',workItems:structuredClone(task.workItems??[])} : generateTaskWork(garden,bedId,'planting'))}));
  const initialDetails = useRef(details);
  const [target,setTarget] = useState<PlannedTask | undefined>(task);
  const [confirmed,setConfirmed] = useState(false), [pending,setPending] = useState(false), [error,setError] = useState('');
  const submitting = useRef(false);
  const plan = action==='plan'||action==='revise';
  const seedbedType = isSeedbedPlanType(details.activityType) ? details.activityType : undefined;
  const seedbedLines = useMemo(() => seedbedType && action === 'plan' ? seedbedPlanLines(garden, seedbedType, details.bedId)
    : task?.seedbedPlan ?? [], [seedbedType, action, garden, details.bedId, task]);
  const [actualFields, setActualFields] = useState<ActualFields[]>(() =>
    (task?.seedbedPlan ?? []).map(line => ({ actual: String(line.planned), lost: '', discarded: '' })));
  const eligiblePlans = planChoices.filter(choice => seedbedType
    ? choice.activityType === seedbedType : !isSeedbedPlanType(choice.activityType));
  const types = target ? isSeedbedPlanType(target.activityType) ? [target.activityType] : layoutActivityTypes
    : action === 'plan' ? plannedActivityTypes : layoutActivityTypes;
  const label = t(action==='rename'?'workspace.rename':action==='copy'?'workspace.newDraft':action==='plan'?'timeline.plan':action==='done'?'timeline.done':action==='correct'?'timeline.saveCorrection':action==='revise'?'timeline.reschedule':action==='cancel'?'timeline.cancelPlan':action==='deleteRecord'?'timeline.deleteRecord':'timeline.remove');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if(submitting.current)return false;
    const record={date:details.plannedDate,title:details.title,notes:details.notes};
    const missingBed = action === 'plan' && seedbedType !== 'seedbed_sowing' && details.bedId && !garden.beds.some(bed => bed.id === details.bedId);
    const problem=missingBed?t('workspace.choosePlanScope'):plan?validateTask(details):(action==='copy'||action==='rename')?(!details.title.trim()||details.title.length>120?t('timeline.invalid'):null):['done','correct'].includes(action)?validateEventDetails(record):null;
    if(problem || (action==='done'&&!confirmed)){setError(problem??t('timeline.doneHelp'));return false;}
    if (action === 'plan' && seedbedType && !seedbedLines.length) {
      setError(t(seedbedType === 'transplant' ? 'seedbed.noTransplantPlan' : 'seedbed.empty')); return false;
    }
    const actual = action === 'done' && seedbedType ? actualFields.map(field => ({
      actual: field.actual.trim() ? Number(field.actual) : NaN, lost: Number(field.lost), discarded: Number(field.discarded),
    })) : undefined;
    if (actual && (actual.some(field => !Object.values(field).every(validActual)) || !actual.some(field => field.actual > 0))) {
      setError(t('seedbed.checkQuantities')); return false;
    }
    submitting.current=true;setPending(true);setError('');
    try { await onSubmit(details,record,target,actual); return true; }
    catch(problem){const failure=timelineError(problem);setError(failure.translationKey?t(failure.translationKey):failure.message);return false;}
    finally{submitting.current=false;setPending(false);}
  }
  const dirty = JSON.stringify(details) !== JSON.stringify(initialDetails.current) || target?.id !== task?.id || confirmed
    || actualFields.some((field, index) => field.actual !== String(task?.seedbedPlan?.[index]?.planned) || field.lost || field.discarded);
  const form = useFormLeave(dirty || pending, pending, submit, onClose);
  const field='block min-h-11 w-full rounded-lg border border-stone-300 bg-white p-2 text-sm dark:border-stone-700 dark:bg-stone-900';
  const content = <form data-timeline-form ref={form} onSubmit={event=>void submit(event)} className="space-y-4">
    {inline && <h3 className="font-semibold">{label}</h3>}
    <p className="text-sm text-stone-600 dark:text-stone-400">{t(action==='plan'?'timeline.planHelp':action==='done'?'timeline.doneHelp':action==='correct'?'timeline.correctHelp':action==='remove'?'timeline.removeHelp':action==='deleteRecord'?'timeline.deleteRecordHelp':'timeline.help')}</p>
    {error&&<p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
    <fieldset disabled={pending} className="space-y-4">
      {action === 'plan' && eligiblePlans.length > 0 && <label className="block text-sm">{t('workspace.planTarget')}
        <Select className="mt-1 block w-full" value={target?.id ?? ''} onChange={event => {
          const chosen = eligiblePlans.find(value => value.id === event.target.value);
          setTarget(chosen);
          setDetails(chosen ? { gardenId: garden.id, bedId: chosen.bedId, activityType: chosen.activityType,
            plannedDate: chosen.plannedDate, title: chosen.title, notes: chosen.notes, workRecap: chosen.workRecap ?? '', workItems: structuredClone(chosen.workItems ?? []) }
            : { gardenId: garden.id, bedId: seedbedType === 'seedbed_sowing' ? '' : bedId, activityType: seedbedType ?? 'planting',
              plannedDate: date, title, notes, ...(seedbedType ? { workRecap: '', workItems: [] } : generateTaskWork(garden, bedId, 'planting')) });
        }}>
          <option value="">{t('workspace.newActivity')}</option>
          {eligiblePlans.map(value => <option value={value.id} key={value.id}>{t('workspace.updatePlan', { title: value.title, date: value.plannedDate })}</option>)}
        </Select>
      </label>}
      {action==='plan'&&target&&<p className="text-sm">{t('workspace.replacement')}</p>}
      {!['cancel','remove','deleteRecord'].includes(action)&&<label className="block text-sm">{t(action==='copy'||action==='rename'?'timeline.name':'timeline.title')}<input className={field} readOnly={action==='done'&&!!task} required maxLength={120} value={details.title} onChange={e=>setDetails({...details,title:e.target.value})}/></label>}
      {!['copy','rename','cancel','remove','deleteRecord'].includes(action)&&<>
        <label className="block text-sm">{t('timeline.date')}<input type="date" required min="0001-01-01" max="9999-12-31" className={field} value={details.plannedDate} onChange={e=>setDetails({...details,plannedDate:e.target.value})}/></label>
        <label className="block text-sm">{t('timeline.notes')}<textarea className={field} maxLength={2000} rows={3} value={details.notes} onChange={e=>setDetails({...details,notes:e.target.value})}/></label>
      </>}
      {(action==='plan'||(action==='done'&&!task))&&seedbedType!=='seedbed_sowing'&&<label className="block text-sm">{t('timeline.scope')}<Select className="mt-1 block w-full" value={details.bedId} onChange={e=>setDetails({...details,bedId:e.target.value})}>
        {details.bedId && !garden.beds.some(bed => bed.id === details.bedId) &&
          <option value={details.bedId} disabled>{t('workspace.choosePlanScope')}</option>}
        <option value="">{t('timeline.whole')}</option>{garden.beds.map(bed=><option value={bed.id} key={bed.id}>{bed.name}</option>)}
      </Select></label>}
      {plan && <>
        <label className="block text-sm">{t('timeline.type')}
          <Select className="mt-1 block w-full" value={details.activityType} disabled={types.length === 1} onChange={event => {
            const activityType = event.target.value as TaskDetails['activityType'];
            setDetails({ ...details, activityType, bedId: activityType === 'seedbed_sowing' ? '' : details.bedId,
              ...(isSeedbedPlanType(activityType) ? { workRecap: '', workItems: [] } : {}) });
          }}>
            {types.map(type => <option key={type} value={type}>{t(`timeline.${type}`)}</option>)}
          </Select>
        </label>
        {seedbedType ? <SeedbedPlanPreview lines={seedbedLines} type={seedbedType} />
          : <TaskWorkFields pending={pending} work={{ workRecap: details.workRecap ?? '', workItems: details.workItems ?? [] }}
            onChange={work => setDetails({ ...details, ...work })} onGenerate={() => setDetails({ ...details, ...generateTaskWork(garden, details.bedId, details.activityType) })} />}
      </>}
      {action === 'done' && seedbedType && <SeedbedCompletionFields lines={seedbedLines} type={seedbedType} fields={actualFields}
        onChange={(index, field, value) => setActualFields(previous => previous.map((entry, row) => row === index ? { ...entry, [field]: value } : entry))} />}
      {action==='done'&&<label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} className="h-5 w-5"/>{t('timeline.confirm')}</label>}
    </fieldset>
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2"><Button type="submit" variant={action==='cancel'||action==='remove'||action==='deleteRecord'?'danger':'primary'} disabled={pending}>{label}</Button>
    <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>{t('timeline.cancel')}</Button></div>
  </form>;
  return inline ? content : <Sheet title={label} dismissible={!pending} onClose={onClose}>{content}</Sheet>;
}
