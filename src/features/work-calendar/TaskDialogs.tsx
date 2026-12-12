import { storageErrorText } from '../gardens/gardenErrors';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Sheet } from '../../shared/ui/Sheet';
import { Button } from '../../shared/ui/Button';
import { TextAreaField } from '../../shared/ui/TextAreaField';
import { TaskWorkFields, TaskWorkPreview } from './TaskWorkFields';
import { generateTaskWork } from './taskWork';
import type { TaskWork } from './taskWork';
import { TextField } from '../../shared/ui/TextField';
import { SelectField } from '../../shared/ui/SelectField';
import { useFormLeave, useGuardedBack } from '../../shared/navigation/WorkspaceNavigation';
import type { SavedGarden } from '../gardens/gardenDocument';
import { dayKey, parseDay } from '../history/gardenHistory';
import { completeTask, loadTask, saveTask, taskError } from './taskRepository';
import { loadGarden } from '../gardens/gardenRepository';
import { layoutActivityTypes, validateTask } from './workModel';
import type { GardenTask, TaskDetails } from './workModel';

export function TaskForm({ garden, task, initialDate, initialTitle = '', initialBedId = '', checklistAvailable = true, onSaved, onClose }: { garden: SavedGarden; task?: GardenTask; initialDate: string; initialTitle?: string; initialBedId?: string; checklistAvailable?: boolean; onSaved: (task: GardenTask) => void; onClose: () => void }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [review, setReview] = useState({ garden, task });
  const taskDetails = (value: GardenTask): TaskDetails => ({ gardenId:value.gardenId,bedId:value.bedId,activityType:value.activityType,plannedDate:value.plannedDate,title:value.title,notes:value.notes,
    ...(checklistAvailable ? {workRecap:value.workRecap??'',workItems:value.workItems??[]} : {}) });
  const [initial, setInitial] = useState<TaskDetails>(() => task ? taskDetails(task)
    : { gardenId:garden.id,bedId:initialBedId,activityType:'other',plannedDate:initialDate,title:initialTitle,notes:'',...(checklistAvailable?generateTaskWork(garden,initialBedId,'other', undefined, { t, locale, display }):{}) });
  const [details, setDetails] = useState(initial), [pending, setPending] = useState(false), [error, setError] = useState('');
  const [operation,setOperation] = useState<'save'|'generate'|'reload'>();
  const [conflict, setConflict] = useState(false), [scopeChanged,setScopeChanged] = useState(false);
  const [candidate,setCandidate] = useState<{work:TaskWork;garden:SavedGarden}>();
  const workOf = (value:TaskDetails):TaskWork => ({workRecap:value.workRecap??'',workItems:value.workItems??[]});
  const generated = useRef<string|null>(task?null:JSON.stringify(workOf(initial)));
  const busy = useRef(false), [id] = useState(() => task?.id ?? crypto.randomUUID()), request = useRef({ key: '', id: '' });
  const dirty = JSON.stringify(details) !== JSON.stringify(initial);
  const form = useFormLeave(dirty, pending, submit, () => setDetails(initial));
  const close = useGuardedBack(onClose);
  function change(values: Partial<TaskDetails>) {
    const next = {...details,...values};
    if (checklistAvailable && (values.bedId !== undefined || values.activityType !== undefined)) {
      if (generated.current === JSON.stringify(workOf(details))) {
        const work=generateTaskWork(review.garden,next.bedId,next.activityType, undefined, { t, locale, display });Object.assign(next,work);generated.current=JSON.stringify(work);setScopeChanged(false);
      } else setScopeChanged(true);
      setCandidate(undefined);
    }
    setDetails(next);
  }
  function applyWork(work:TaskWork,garden:SavedGarden) {
    setReview(current=>({...current,garden}));setDetails(current=>({...current,...work}));generated.current=JSON.stringify(work);setCandidate(undefined);setScopeChanged(false);
  }
  async function regenerate() {
    if (busy.current) return;busy.current=true;setPending(true);setOperation('generate');setError('');
    try {
      const saved=await loadGarden(details.gardenId);
      if (details.bedId&&!saved.beds.some(bed=>bed.id===details.bedId)) throw Error(t('calendar.chooseExistingBed'));
      const work=generateTaskWork(saved,details.bedId,details.activityType, undefined, { t, locale, display }),current=workOf(details);
      if ((current.workRecap||current.workItems.length)&&generated.current!==JSON.stringify(current)) setCandidate({work,garden:saved});
      else applyWork(work,saved);
    } catch(problem) {setError(storageErrorText(taskError(problem), t));}
    finally {busy.current=false;setPending(false);setOperation(undefined);}
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy.current || conflict || candidate) return false;
    const problem = validateTask(details, t) ?? (details.bedId && !review.garden.beds.some(bed => bed.id === details.bedId) ? t('calendar.chooseExistingBed') : null);
    if (problem) { setError(problem); return false; }
    const key = JSON.stringify(details); if (request.current.key !== key) request.current = { key, id: crypto.randomUUID() };
    busy.current = true; setPending(true); setOperation('save'); setError('');
    try { onSaved(await saveTask(details, review.task, id, request.current.id)); return true; }
    catch (problem) { const failure = taskError(problem); setError(storageErrorText(failure, t)); setConflict(failure.conflict); return false; }
    finally { busy.current = false; setPending(false); setOperation(undefined); }
  }
  async function reload() {
    if (busy.current || !task) return; busy.current = true; setPending(true); setOperation('reload');
    try {
      const latest = await loadTask(task.id), saved = await loadGarden(task.gardenId);
      if (latest.status !== 'planned') throw Error(t('calendar.taskNotPlanned'));
      const values=taskDetails(latest);generated.current=null;setCandidate(undefined);setScopeChanged(false);
      setReview({ task: latest, garden: saved }); setInitial(values); setDetails(values); setConflict(false); setError('');
    } catch (problem) { setError(storageErrorText(taskError(problem), t)); }
    finally { busy.current = false; setPending(false); setOperation(undefined); }
  }
  return <Sheet phoneFull title={task ? t('calendar.editTask') : t('calendar.plan')} dismissible={!pending} onClose={close}>
    <form ref={form} onSubmit={submit} className="space-y-3">
      <p className="break-words text-sm font-medium">{review.garden.name}</p>
      <p className="text-xs text-stone-600 dark:text-stone-400">{t('calendar.taskHelp')}</p>
      <SelectField id="task-bed" label={t('timeline.scope')} value={details.bedId} disabled={pending} onChange={e => change({ bedId: e.target.value })}>
        <option value="">{t('timeline.whole')}</option>{details.bedId && !review.garden.beds.some(bed => bed.id === details.bedId) && <option value={details.bedId}>{t('calendar.bedGone')}</option>}
        {review.garden.beds.map(bed => <option key={bed.id} value={bed.id}>{bed.name}</option>)}
      </SelectField>
      <SelectField id="task-type" label={t('timeline.type')} value={details.activityType} disabled={pending} onChange={e => change({ activityType: e.target.value as TaskDetails['activityType'] })}>
        {layoutActivityTypes.map(type => <option key={type} value={type}>{t(`timeline.${type}`)}</option>)}
      </SelectField>
      <TextField id="task-date" label={t('calendar.plannedDate')} type="date" min="0001-01-01" max="9999-12-31" required value={details.plannedDate} disabled={pending} onChange={e => change({ plannedDate: e.target.value })} />
      <TextField id="task-title" label={t('timeline.title')} required maxLength={120} value={details.title} disabled={pending} onChange={e => change({ title: e.target.value })} />
      {checklistAvailable ? <>
        {scopeChanged&&<p role="status" className="text-xs text-amber-800 dark:text-amber-300">{t('calendar.changedScope')}</p>}
        <TaskWorkFields work={workOf(details)} pending={pending||!!candidate} onChange={work=>{setDetails(current=>({...current,...work}));setScopeChanged(false);}} onGenerate={()=>void regenerate()} />
        {candidate&&<section aria-label={t('calendar.replaceInstructions')} className="space-y-3 rounded-lg border border-amber-300 p-3 dark:border-amber-800">
          <p className="text-sm">{t('calendar.replaceHelp')}</p>
          <TaskWorkPreview work={candidate.work} open />
          <Button type="button" onClick={()=>applyWork(candidate.work,candidate.garden)}>{t('calendar.replaceWork')}</Button>
          <Button type="button" variant="secondary" onClick={()=>setCandidate(undefined)}>{t('calendar.keepInstructions')}</Button>
        </section>}
      </> : <p role="status" className="text-xs text-stone-600 dark:text-stone-400">{t('calendar.noChecklist')}</p>}
      <TextAreaField id="task-notes" label={t('timeline.notes')} rows={2} maxLength={2000} value={details.notes} disabled={pending} onChange={e => change({ notes: e.target.value })} />
      <div data-phone-form-actions className="space-y-2">
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
        {conflict && task && <Button type="button" variant="secondary" disabled={pending} onClick={() => void reload()}>{t('calendar.reloadDiscard')}</Button>}
        <div className="grid gap-2 sm:grid-cols-2">
          <Button type="submit" disabled={pending || conflict || !!candidate}>{pending ? operation==='generate'?t('calendar.generating'):operation==='reload'?t('calendar.reloading'):t('editor.saving') : t('calendar.saveTask')}</Button>
          <Button type="button" variant="secondary" disabled={pending} onClick={close}>{t('calendar.back')}</Button>
        </div>
      </div>
    </form>
  </Sheet>;
}

export function CompleteTaskDialog({ task, initialGarden, onReload, onSaved, onClose }: { task: GardenTask; initialGarden: SavedGarden; onReload: () => Promise<{ task: GardenTask; garden: SavedGarden }>; onSaved: (task: GardenTask) => void; onClose: () => void }) {
  const { t } = useI18n();
  const [review, setReview] = useState({ task, garden: initialGarden }), [date, setDate] = useState(dayKey), [notes, setNotes] = useState('');
  const [confirmed, setConfirmed] = useState(false), [pending, setPending] = useState(false), [error, setError] = useState(''), [conflict, setConflict] = useState(false);
  const busy = useRef(false), request = useRef({ key: '', id: '' });
  const dirty = !!notes || confirmed || date !== dayKey();
  const form = useFormLeave(dirty, pending, submit, () => { setConfirmed(false); setNotes(''); setDate(dayKey()); });
  const close = useGuardedBack(onClose);
  const bed = review.garden.beds.find(bed => bed.id === review.task.bedId);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy.current || conflict) return false;
    if (!confirmed || !parseDay(date) || notes.length > 2000) { setError(t('calendar.confirmCompletion')); return false; }
    const key = JSON.stringify([review.task.version, review.garden.version, date, notes]);
    if (request.current.key !== key) request.current = { key, id: crypto.randomUUID() };
    busy.current = true; setPending(true); setError('');
    try { onSaved(await completeTask(review.task, review.garden, date, notes, confirmed, request.current.id)); return true; }
    catch (problem) { const failure = taskError(problem); setError(storageErrorText(failure, t)); setConflict(failure.conflict); return false; }
    finally { busy.current = false; setPending(false); }
  }
  async function reload() {
    if (busy.current) return; busy.current = true; setPending(true);
    try { setReview(await onReload()); setConfirmed(false); setConflict(false); setError(''); }
    catch (problem) { setError(storageErrorText(taskError(problem), t)); }
    finally { busy.current = false; setPending(false); }
  }
  return <Sheet phoneFull title={t('calendar.recordTaskCompletion')} dismissible={!pending} onClose={close}>
    <form ref={form} onSubmit={submit} className="space-y-3">
      <p className="break-words text-sm font-medium">{review.task.title}</p>
      <p className="break-words text-sm">{review.garden.name} · {bed ? `${bed.name} · ${bed.widthCm} × ${bed.lengthCm} cm` : t('timeline.whole')}</p>
      <p className="text-sm">{t(bed ? 'calendar.completeBedHelp' : 'calendar.completeGardenHelp')}</p>
      <TaskWorkPreview work={review.task} open />
      <TextField id="task-completed-date" label={t('record.completionDate')} type="date" min="0001-01-01" max="9999-12-31" required value={date} disabled={pending} onChange={e => setDate(e.target.value)} />
      <TextAreaField id="task-completed-notes" rows={2} label={t('calendar.completionNotes')} maxLength={2000} value={notes} disabled={pending} onChange={e => setNotes(e.target.value)} />
      <label className="flex min-h-12 items-center gap-3 text-sm"><input id="task-confirm" type="checkbox" checked={confirmed} disabled={pending} onChange={e => setConfirmed(e.target.checked)} />{t(bed ? 'calendar.confirmBed' : 'calendar.confirmGarden')}</label>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
      {conflict && <Button type="button" variant="secondary" disabled={pending} onClick={() => void reload()}>{t('calendar.reloadTaskPlan')}</Button>}
      <div data-phone-form-actions><Button type="submit" disabled={pending || conflict || !confirmed}>{pending ? t('record.recording') : t('calendar.recordCompletion')}</Button></div>
      <Button type="button" variant="secondary" disabled={pending} onClick={close}>{t('calendar.keepPlanned')}</Button>
    </form>
  </Sheet>;
}

export function CancelTaskDialog({ task, onSaved, onClose }: { task: GardenTask; onSaved: (task: GardenTask) => void; onClose: () => void }) {
  const { t } = useI18n();
  const [pending, setPending] = useState(false), [error, setError] = useState('');
  const busy = useRef(false), [requestId] = useState(() => crypto.randomUUID());
  async function cancel() {
    if (busy.current) return; busy.current = true; setPending(true); setError('');
    try { onSaved(await saveTask(task, task, task.id, requestId, true)); }
    catch (problem) { setError(storageErrorText(taskError(problem), t)); }
    finally { busy.current = false; setPending(false); }
  }
  return <Sheet title={t('calendar.cancelQuestion')} dismissible={!pending} onClose={onClose}>
    <div className="space-y-3"><p className="break-words text-sm">{task.title} · {task.plannedDate}</p><p className="text-sm">{t('calendar.cancelHelp')}</p>
      {error && <p role="alert">{error}</p>}
      <Button type="button" variant="danger" disabled={pending} onClick={() => void cancel()}>{pending ? t('calendar.cancelling') : t('calendar.cancelTask')}</Button>
      <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>{t('calendar.keepTask')}</Button>
    </div>
  </Sheet>;
}
