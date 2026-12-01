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
  f().tasks=[...(f().tasks??[]).filter(value=>value.id!==id),saved];return clone(saved);
};
export const revisePlan=async(current,details,request,cancel=false)=>{const saved={...clone(current),...clone(details),version:current.version+1,status:cancel?'cancelled':'planned'};f().tasks=f().tasks.map(value=>value.id===saved.id?saved:value);return clone(saved);};
export const completePlan=async(current,details,request)=>{
  await f().completionSave?.();f().completionWrites??=[];f().completionWrites.push(clone({current,details,request}));
  const event={id:request,gardenId:current.gardenId,kind:current.bedId?'bed':'layout',bedId:current.bedId||undefined,status:'completed',order:(f().historyEvents?.length??0)+1,sourceVersion:1,eventVersion:1,recordedAt:'2026-11-24',...details,title:current.title,document:clone(current.plannedSnapshot)};
  f().historyEvents=[...(f().historyEvents??[]),event];const saved={...current,status:'completed',completionEventId:event.id,completedDate:details.date,version:current.version+1};f().tasks=f().tasks.map(value=>value.id===current.id?saved:value);return clone(saved);
};
export const recordDraft=async(source,details,bedId,id,request)=>{
  const event={id,gardenId:source.garden.id,kind:bedId?'bed':'layout',bedId:bedId||undefined,status:'completed',order:(f().historyEvents?.length??0)+1,sourceVersion:source.version,eventVersion:1,recordedAt:'2026-11-24',...details,document:clone({name:source.garden.name,dimensions:source.garden.dimensions,beds:source.garden.beds})};f().historyEvents=[...(f().historyEvents??[]),event];return clone(event);
};
