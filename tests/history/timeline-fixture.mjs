import { isSeedbedPlanType, seedbedPlanLines } from '../../src/features/seedbed/recordedSeedbed.ts';
import { plantSelectionKey } from '../../src/features/planting/plantingPlan.ts';

const f=()=>globalThis.__editorFixture;
const clone=value=>structuredClone(value);
export const timelineError=error=>error instanceof Error?error:new Error('Timeline failed');
export const listDrafts=async()=>clone(f().drafts??[]);
export const loadTimelineWork=async()=>{await f().timelineLoad?.();return{tasks:clone(f().tasks??[]),events:clone((f().historyEvents??[]).map(event=>({...event,deleted:false}))),planningAvailable:true};};
export const loadDraft=async id=>{await f().draftLoad?.(id);return clone(f().drafts.find(value=>value.id===id));};
export const saveDraft=async(gardenId,id,version,title,document,request)=>{
  await f().draftSave?.();f().draftWrites??=[];f().draftWrites.push(clone({gardenId,id,version,title,document,request}));
  const previous=f().drafts?.find(value=>value.id===id);
  if(previous&&previous.version!==version)throw Error('Draft changed');
  const saved={gardenId,id,title,createdBy:previous ? previous.createdBy : 'owner-a',creatorLabel:previous?.creatorLabel,createdAt:previous?.createdAt??'2026-11-24T12:00:00Z',document:clone(document),version:(version??0)+1,updatedAt:'2026-11-24'};
  f().drafts=[...(f().drafts??[]).filter(value=>value.id!==id),saved];return clone(saved);
};
export const removeDraft=async current=>{f().drafts=f().drafts.filter(value=>value.id!==current.id);};
export const loadPlannedTask=async id=>clone(f().tasks.find(value=>value.id===id));
export const planDraft=async(source,details,current,id,request)=>{
  await f().planSave?.();f().planWrites??=[];f().planWrites.push(clone({source,details,current,id,request}));
  const garden=source.draftId?f().drafts.find(value=>value.id===source.draftId).document:f().currentGarden??source.garden;
  const saved={...clone(details),id,version:(current?.version??0)+1,order:1,status:'planned',hasSnapshot:true,plannedSnapshot:clone({name:garden.name,dimensions:garden.dimensions,beds:garden.beds}),sourceDraftId:source.draftId,plannedSourceVersion:source.version};
  if (isSeedbedPlanType(details.activityType)) {
    saved.bedId = details.activityType === 'seedbed_sowing' ? '' : details.bedId;
    saved.seedbedPlan = clone(seedbedPlanLines(garden, details.activityType, saved.bedId));
  }
  f().tasks=[...(f().tasks??[]).filter(value=>value.id!==id),saved];return clone(saved);
};
export const revisePlan=async(current,details,request,cancel=false)=>{const saved={...clone(current),...clone(details),version:current.version+1,status:cancel?'cancelled':'planned'};f().tasks=f().tasks.map(value=>value.id===saved.id?saved:value);return clone(saved);};
function addSeedbedEvent(event) {
  f().seedbedEvents ??= [];
  f().seedbedEvents.push({ ...event, order: f().seedbedEvents.length + 1 });
}
export const completePlan=async(current,details,request,actual)=>{
  await f().completionSave?.();f().completionWrites??=[];f().completionWrites.push(clone({current,details,request,actual}));
  const seedbed = isSeedbedPlanType(current.activityType);
  const sowing = current.activityType === 'seedbed_sowing';
  const event={id:request,gardenId:current.gardenId,kind:current.bedId?'bed':'layout',bedId:current.bedId||undefined,status:'completed',order:(f().historyEvents?.length??0)+1,sourceVersion:1,eventVersion:1,recordedAt:'2026-11-24',...details,title:current.title,document:clone(current.plannedSnapshot)};
  if (!sowing) f().historyEvents = [...(f().historyEvents ?? []), event];
  if (seedbed) addSeedbedEvent({ id: request, taskId: current.id, layoutEventId: sowing ? undefined : event.id,
    date: details.date, notes: details.notes, kind: current.activityType, changes: current.seedbedPlan.map((line, index) => ({
      plant: line.plant, area: sowing ? undefined : line.sources[0], sown: sowing ? actual[index].actual : 0,
      transplanted: sowing ? 0 : actual[index].actual, lost: actual[index].lost, discarded: actual[index].discarded,
    })) });
  const saved = { ...current, status: 'completed', completionEventId: sowing ? undefined : event.id, completedDate: details.date, version: current.version+1 };
  f().tasks = f().tasks.map(value => value.id === saved.id ? saved : value);
  return clone(saved);
};
export const loadRecordedSeedbed = async gardenId => {
  await f().seedbedLoad?.();
  return clone((f().seedbedEvents ?? []).filter(event => !event.gardenId || event.gardenId === gardenId));
};
export const recordSeedbedAdjustment = async (gardenId, requestId, details) => {
  const plant = f().seedbedEvents.flatMap(event => event.changes).find(change => plantSelectionKey(change.plant) === details.cropKey).plant;
  const task = { id: requestId, gardenId, bedId: '', status: 'completed', version: 1, order: f().tasks.length + 1,
    plannedDate: details.date, completedDate: details.date, completedNotes: details.notes, notes: details.notes, title: details.title,
    activityType: `seedbed_${details.kind}` };
  addSeedbedEvent({ id: requestId, gardenId, taskId: task.id, date: details.date, notes: details.notes, kind: details.kind, changes: [{
    plant, sown: 0, transplanted: 0, lost: details.kind === 'loss' ? details.count : 0,
    discarded: details.kind === 'discard' ? details.count : 0,
  }] });
  f().tasks.push(task);
  return clone(task);
};
export const recordDraft=async(source,details,bedId,id,request)=>{
  const event={id,gardenId:source.garden.id,kind:bedId?'bed':'layout',bedId:bedId||undefined,status:'completed',order:(f().historyEvents?.length??0)+1,sourceVersion:source.version,eventVersion:1,recordedAt:'2026-11-24',...details,document:clone({name:source.garden.name,dimensions:source.garden.dimensions,beds:source.garden.beds})};f().historyEvents=[...(f().historyEvents??[]),event];return clone(event);
};
