import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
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
import { dayKey, validateEventDetails } from '../history/gardenHistory';
import { plantSelectionKey } from '../planting/plantingPlan';
import { usePlanningReferences } from '../suggestions/usePlanningReferences';
import { timelineError } from './timelineRepository';
import type { PlannedTask } from './gardenTimeline';
import { SeedbedCompletionFields, SeedbedPlanPreview } from '../seedbed/SeedbedActivityFields';
import type { ActualFields } from '../seedbed/SeedbedActivityFields';
import { bufferedSowingPlan, isSeedbedPlanType, seedbedPlanLines, validActual } from '../seedbed/recordedSeedbed';
import type { SeedbedActual, SeedbedPlanLine } from '../seedbed/recordedSeedbed';
import { MAX_DESTINATION_SEEDS, seedbedLinkKey, seedbedRecommendation } from '../seedbed/seedbed';
import { GreenManureCutAdvice } from './GreenManureAdvice';
import { greenManureCutWork } from './greenManurePlan';
import { groundApplication, validAmount } from '../ground-work/groundWork';
import { GroundWorkPreview } from '../ground-work/GroundWorkPreview';
import { TransplantPositionPicker } from './TransplantPositionPicker';
import { homeGrownCount, transplantArea } from './transplantPositions';

export type TimelineAction = 'copy' | 'rename' | 'plan' | 'done' | 'correct' | 'revise' | 'cancel' | 'remove' | 'deleteRecord';
export function TimelineDialog({ action, garden, date, title, notes = '', task, inline = false, bedId = '', userId,
  pastCompletion = false, onClose, onSubmit }: {
  action: TimelineAction; garden: SavedGarden; date: string; title: string; notes?: string; task?: PlannedTask; inline?: boolean; bedId?: string;
  pastCompletion?: boolean; userId?: string; onClose: () => void;
  onSubmit: (details: TaskDetails, event: GardenEventDetails, target?: PlannedTask, actual?: SeedbedActual[],
    actualProductAmount?: number, seedbedPlan?: SeedbedPlanLine[]) => Promise<void>;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [details, setDetails] = useState<TaskDetails>(() => ({gardenId:garden.id,bedId:task?.bedId??bedId,activityType:task?.activityType??'planting',plannedDate:date,title,notes,
    ...(task ? {workRecap:task.workRecap??'',workItems:structuredClone(task.workItems??[])} : generateTaskWork(garden,bedId,'planting', undefined, { t, locale, display }))}));
  const initialDetails = useRef(details);
  const [confirmed,setConfirmed] = useState(false), [pending,setPending] = useState(false), [error,setError] = useState('');
  const submitting = useRef(false);
  const plan = action==='plan'||action==='revise';
  const recordDraft = action === 'done' && !task;
  const cut = task?.greenManureCut;
  const application = action === 'done' && task?.groundWork?.product ? groundApplication(task.groundWork.work) : undefined;
  const [productAmount, setProductAmount] = useState('');
  const seedbedType = isSeedbedPlanType(details.activityType) ? details.activityType : undefined;
  const planningSowing = action === 'plan' && seedbedType === 'seedbed_sowing';
  const reference = usePlanningReferences(planningSowing ? userId : undefined);
  const [sowingOverrides, setSowingOverrides] = useState<Record<string, number>>({});
  const rawSeedbedLines = useMemo(() => seedbedType && action === 'plan' ? seedbedPlanLines(garden, seedbedType, details.bedId)
    : task?.seedbedPlan ?? [], [seedbedType, action, garden, details.bedId, task]);
  const seedbedLines = useMemo(() => {
    if (!planningSowing) return rawSeedbedLines;
    const links = new Map(garden.seedbed?.links.map(link => [seedbedLinkKey(link), link]));
    return bufferedSowingPlan(rawSeedbedLines, links, reference.references).map(line => {
      const cropKey = plantSelectionKey(line.plant);
      const sources = line.sources.map(source => {
        const override = sowingOverrides[seedbedLinkKey({ ...source, cropKey })];
        return override === undefined ? source : { ...source, count: override };
      });
      return { ...line, sources, planned: line.buffer + sources.reduce((total, source) => total + source.count, 0) };
    });
  }, [garden.seedbed, planningSowing, rawSeedbedLines, reference.references, sowingOverrides]);
  const transplant = action === 'done' ? task?.transplantBatch : undefined;
  const transplantLayout = useMemo(() => transplant && task
    ? transplantArea(task.plannedSnapshot ?? garden, task) : undefined, [transplant, task, garden]);
  const [positions, setPositions] = useState(() => transplant?.positions ?? []);
  const sourceSplit = transplant?.seedbedCount !== undefined;
  const plannedHomeGrown = transplant ? homeGrownCount(transplant) : 0;
  const [actualHomeGrown, setActualHomeGrown] = useState(String(plannedHomeGrown));
  const [sourcesConfirmed, setSourcesConfirmed] = useState(false);
  const homeGrown = actualHomeGrown === '' ? NaN : Number(actualHomeGrown);
  const [actualFields, setActualFields] = useState<ActualFields[]>(() =>
    (task?.seedbedPlan ?? []).map(line => ({ actual: String(line.planned), lost: '', discarded: '' })));
  const fixedType = task && (task.draftActivity || isSeedbedPlanType(task.activityType));
  const types = fixedType ? [task.activityType] : action === 'plan' && !task ? plannedActivityTypes : layoutActivityTypes;
  const label = t(action==='rename'?'workspace.rename':action==='copy'?'workspace.newDraft':action==='plan'?'timeline.plan':action==='done'?'timeline.done':action==='correct'?'timeline.saveCorrection':action==='revise'?'timeline.reschedule':action==='cancel'?'timeline.cancelPlan':action==='deleteRecord'?'timeline.deleteRecord':'timeline.remove');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if(submitting.current)return false;
    const record={date:details.plannedDate,title:details.title,notes:details.notes};
    const missingBed = action === 'plan' && seedbedType !== 'seedbed_sowing' && details.bedId && !garden.beds.some(bed => bed.id === details.bedId);
    const problem=missingBed?t('workspace.choosePlanScope'):plan?validateTask(details, t):(action==='copy'||action==='rename')?(!details.title.trim()||details.title.length>120?t('timeline.invalid'):null):['done','correct'].includes(action)?validateEventDetails(record, t):null;
    if(problem || (action==='done'&&!confirmed)){setError(problem??t(cut ? 'greenManure.confirmCut' : 'timeline.doneHelp'));return false;}
    if ((recordDraft || pastCompletion || transplant) && record.date > dayKey()) {
      setError(t('timeline.recordFutureDate')); return false;
    }
    if (action === 'plan' && seedbedType && !seedbedLines.length) {
      setError(t(seedbedType === 'transplant' ? 'seedbed.noTransplantPlan' : 'seedbed.empty')); return false;
    }
    if (planningSowing && userId && !reference.loaded && seedbedLines.some(line => line.sources.length)) {
      setError(t('seedbed.loadingSurvival')); return false;
    }
    if (planningSowing && seedbedLines.some(line => !validActual(line.planned))) {
      setError(t('seedbed.checkQuantities')); return false;
    }
    if (transplant && (!transplantLayout || !positions.length)) {
      setError(t('timeline.invalidTransplantPositions')); return false;
    }
    if (sourceSplit && (!validActual(homeGrown) || homeGrown > positions.length ||
      (!sourcesConfirmed && plannedHomeGrown > 0 && plannedHomeGrown < transplant.positions.length &&
        positions.length !== transplant.positions.length))) {
      setError(t('timeline.confirmTransplantSources')); return false;
    }
    const selectedPositions = new Set(positions);
    const actual: SeedbedActual[] | undefined = transplant ? [{
      positions: transplant.positions.filter(position => selectedPositions.has(position)),
      actual: positions.length, lost: Number(actualFields[0]?.lost ?? ''), discarded: Number(actualFields[0]?.discarded ?? ''),
      ...(sourceSplit ? { seedbedCount: homeGrown } : {}),
    }] : action === 'done' && seedbedType ? actualFields.map(field => ({
      actual: field.actual.trim() ? Number(field.actual) : NaN, lost: Number(field.lost), discarded: Number(field.discarded),
    })) : undefined;
    if (actual && (actual.some(({ actual, lost, discarded }) => ![actual, lost, discarded].every(validActual)) ||
      !actual.some(field => field.actual > 0))) {
      setError(t('seedbed.checkQuantities')); return false;
    }
    const actualProductAmount = application ? Number(productAmount) : undefined;
    if (actualProductAmount !== undefined && !validAmount(actualProductAmount)) {
      setError(t('ground.invalid')); return false;
    }
    submitting.current=true;setPending(true);setError('');
    try { await onSubmit(details,record,task,actual,actualProductAmount, action === 'plan' && seedbedType ? seedbedLines : undefined); return true; }
    catch(problem){const failure=timelineError(problem);setError(failure.translationKey?t(failure.translationKey):failure.message);return false;}
    finally{submitting.current=false;setPending(false);}
  }
  const dirty = JSON.stringify(details) !== JSON.stringify(initialDetails.current) || confirmed || !!productAmount
    || (planningSowing && Object.keys(sowingOverrides).length > 0)
    || positions.length !== (transplant?.positions.length ?? 0)
    || actualHomeGrown !== String(plannedHomeGrown)
    || actualFields.some((field, index) => field.actual !== String(task?.seedbedPlan?.[index]?.planned) || field.lost || field.discarded);
  const form = useFormLeave(dirty || pending, pending, submit, onClose);
  const field='block min-h-11 w-full rounded-lg border border-stone-300 bg-white p-2 text-sm dark:border-stone-700 dark:bg-stone-900';
  const content = <form data-timeline-form ref={form} onSubmit={event=>void submit(event)} className="space-y-4">
    {inline && <h3 className="font-semibold">{label}</h3>}
    <p className="text-sm text-stone-600 dark:text-stone-400">{t(action==='plan'?'timeline.planHelp':action==='done'?(task?.draftActivity ? 'timeline.activityDoneHelp' : 'timeline.doneHelp'):action==='correct'?'timeline.correctHelp':action==='remove'?'timeline.removeHelp':action==='deleteRecord'?'timeline.deleteRecordHelp':'timeline.help')}</p>
    {error&&<p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
    <fieldset disabled={pending} className="space-y-4">
      {action==='plan'&&task&&<p className="text-sm">{t('workspace.replacement')}</p>}
      {!['cancel','remove','deleteRecord'].includes(action)&&<label className="block text-sm">{t(action==='copy'||action==='rename'?'timeline.name':'timeline.title')}<input className={field} readOnly={action==='done'&&!!task} required maxLength={120} value={details.title} onChange={e=>setDetails({...details,title:e.target.value})}/></label>}
      {!['copy','rename','cancel','remove','deleteRecord'].includes(action)&&<>
        <label className="block text-sm">{t('timeline.date')}<input type="date" required min="0001-01-01" max={recordDraft || pastCompletion || transplant ? dayKey() : '9999-12-31'} className={field} value={details.plannedDate} onChange={e=>setDetails({...details,plannedDate:e.target.value})}/></label>
        <label className="block text-sm">{t('timeline.notes')}<textarea className={field} maxLength={2000} rows={3} value={details.notes} onChange={e=>setDetails({...details,notes:e.target.value})}/></label>
      </>}
      {(action==='plan'||recordDraft)&&seedbedType!=='seedbed_sowing'&&<label className="block text-sm">{t('timeline.scope')}<Select className="mt-1 block w-full" value={details.bedId} onChange={e=>setDetails({...details,bedId:e.target.value})}>
        {details.bedId && !garden.beds.some(bed => bed.id === details.bedId) &&
          <option value={details.bedId} disabled>{t('workspace.choosePlanScope')}</option>}
        <option value="">{t('timeline.whole')}</option>{garden.beds.map(bed=><option value={bed.id} key={bed.id}>{bed.name}</option>)}
      </Select></label>}
      {cut && (action === 'revise' || action === 'done') && <GreenManureCutAdvice profile={cut.profile}
        sowingDate={task?.greenManureSownOn ?? ''} cutDate={details.plannedDate} nextCropDate={cut.nextCropDate}
        onUseDate={action === 'revise' ? plannedDate => setDetails({ ...details, plannedDate }) : undefined} />}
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
        {planningSowing && reference.error && <div className="space-y-2 text-sm">
          <p role="status">{t('suggestions.referencesFailed')}</p>
          <Button type="button" width="auto" variant="secondary" onClick={reference.retry}>{t('suggestions.retry')}</Button>
        </div>}
        {planningSowing && seedbedLines.filter(line => line.sources.length > 0).map(line => {
          const cropKey = plantSelectionKey(line.plant);
          return <fieldset key={cropKey} className="space-y-2">
            <legend>{display.plant(line.plant)}</legend>
            {line.sources.map(source => {
              const key = seedbedLinkKey({ ...source, cropKey });
              const recommendation = source.transplantTarget && seedbedRecommendation(source.transplantTarget, line.plant, reference.references);
              return <div key={key} className="text-sm">
                <label className="block">
                  {t('timeline.seedbedSeedsFor', { area: `${source.bedName} · ${t('editor.areaNumber', { number: source.areaNumber })}` })}
                  <input type="number" min={1} max={MAX_DESTINATION_SEEDS} step={1} className={field}
                    disabled={!!userId && !reference.loaded} value={source.count} onChange={event => {
                      const count = Number(event.target.value);
                      if (Number.isSafeInteger(count) && count >= 1 && count <= MAX_DESTINATION_SEEDS)
                        setSowingOverrides(current => ({ ...current, [key]: count }));
                    }} />
                </label>
                {recommendation && <p>{t('seedbed.survivalSuggestion', recommendation)}</p>}
                {sowingOverrides[key] !== undefined && <Button type="button" width="auto" variant="secondary" onClick={() =>
                  setSowingOverrides(current => {
                    const { [key]: _override, ...rest } = current;
                    return rest;
                  })}>{t('seedbed.useSuggestedQuantity')}</Button>}
              </div>;
            })}
          </fieldset>;
        })}
        {seedbedType ? <SeedbedPlanPreview lines={seedbedLines} type={seedbedType} />
          : <TaskWorkFields pending={pending} work={{ workRecap: details.workRecap ?? '', workItems: details.workItems ?? [] }}
            onChange={work => setDetails({ ...details, ...work })} onGenerate={() => setDetails({ ...details,
              ...(cut ? greenManureCutWork(cut.profile, t) : generateTaskWork(garden, details.bedId, details.activityType, task?.areaId, { t, locale, display })) })} />}
      </>}
      {transplant && transplantLayout && <>
        <p className="text-sm">{t('timeline.transplantRemainingHelp')}</p>
        <TransplantPositionPicker layout={transplantLayout} selected={positions} selectable={transplant.positions} onChange={next => {
          setPositions(next);
          if (!sourceSplit) return;
          if (next.length === transplant.positions.length) setActualHomeGrown(String(plannedHomeGrown));
          else if (plannedHomeGrown === 0 || plannedHomeGrown === transplant.positions.length)
            setActualHomeGrown(String(plannedHomeGrown ? next.length : 0));
          else setActualHomeGrown('');
          setSourcesConfirmed(false);
        }} recording />
        {sourceSplit && <div className="space-y-2">
          <label className="block text-sm">{t('timeline.actualHomeGrown')}
            <input type="number" inputMode="numeric" min={0} step={1} max={positions.length} required className={field}
              value={actualHomeGrown} onChange={event => {
                setActualHomeGrown(event.target.value);
                setSourcesConfirmed(true);
              }} />
          </label>
          {validActual(homeGrown) && homeGrown <= positions.length &&
            <p className="text-sm">{t('timeline.actualPurchasedCount', { count: positions.length - homeGrown })}</p>}
        </div>}
      </>}
      {action === 'done' && seedbedType && (!transplant || plannedHomeGrown > 0 || (sourceSplit && homeGrown > 0)) && <SeedbedCompletionFields
        lines={seedbedLines} type={seedbedType} fields={actualFields} positions={!!transplant}
        onChange={(index, field, value) => setActualFields(previous => previous.map((entry, row) => row === index ? { ...entry, [field]: value } : entry))} />}
      {action === 'done' && task?.groundWork && <GroundWorkPreview task={task} />}
      {application && <label className="block text-sm">{t('ground.actual')} ({application.dose.unit})
        <input type="number" step="any" min="0" required className={field} value={productAmount}
          onChange={event => setProductAmount(event.target.value)} />
      </label>}
      {action==='done'&&<label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} className="h-5 w-5"/>{t(cut ? 'greenManure.confirmCut' : 'timeline.confirm')}</label>}
    </fieldset>
    <div data-phone-form-actions className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2"><Button type="submit" variant={action==='cancel'||action==='remove'||action==='deleteRecord'?'danger':'primary'} disabled={pending}>{label}</Button>
    <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>{t('timeline.cancel')}</Button></div>
  </form>;
  return inline ? content : <Sheet phoneFull={action === 'done' || action === 'plan' || action === 'revise' || action === 'correct'}
    title={label} dismissible={!pending} onClose={onClose}>{content}</Sheet>;
}
