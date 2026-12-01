import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
const db=new PGlite(),owner='11111111-1111-4111-8111-111111111111',editor='22222222-2222-4222-8222-222222222222',outsider='33333333-3333-4333-8333-333333333333';
const bed={id:'a',name:'Herbs',xCm:0,yCm:0,widthCm:100,lengthCm:100}, doc={name:'Garden',dimensions:{widthCm:500,lengthCm:500},beds:[bed]};
let garden,other,legacy,beforeMigration;
const user=async id=>{await db.exec('reset role;set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);};
const row=async(sql,args)=>(await db.query(sql,args)).rows[0];
const save=(id,version=null,document=doc,request=crypto.randomUUID(),gardenId=garden)=>row('select * from public.save_garden_draft($1,$2,$3,$4,$5,$6)',[gardenId,id,version,request,'Alternative',document]);
const plan=(draft,options={})=>row('select * from public.plan_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)',[options.garden??garden,draft?.id??null,options.version??draft?.version??1,options.id??crypto.randomUUID(),options.expected??null,options.request??crypto.randomUUID(),options.bed??null,'planting','2026-11-25',options.title??'Plant herbs','', 'Work',[{id:'one',text:'Plant herbs',done:false}]]);
const complete=(task,options={})=>row('select * from public.complete_garden_draft_task($1,$2,$3,$4,$5,$6,$7)',[garden,task.id,options.version??task.version,options.request??crypto.randomUUID(),'2026-11-26','Done',options.confirmed??true]);
const record=(draft,options={})=>row('select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9)',[garden,draft?.id??null,options.version??draft?.version??1,options.id??crypto.randomUUID(),options.request??crypto.randomUUID(),options.date??'2026-11-24',options.title??'Done','',options.bed??null]);
before(async()=>{
  await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
  insert into auth.users values('${owner}','owner@example.test',now()),('${editor}','editor@example.test',now()),('${outsider}','outsider@example.test',now());`);
  for(const file of (await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')&&f<'202611240040').sort()){
    const sql=await readFile('supabase/migrations/'+file,'utf8');await db.exec(file.includes('021_')?`do $migration$ begin\n${sql.replace(/^begin;\s*/,'').replace(/\s*commit;\s*$/,'')}\nend; $migration$;`:sql);
  }
  await user(owner);garden=(await row('insert into public.gardens(owner_id,name,width_cm,length_cm,beds,location) values($1,$2,500,500,$3,$4) returning id',[owner,'Garden',[bed],{countryCode:'IT',regionCode:'IT-25',displayName:'Lombardia'}])).id;
  await db.query('select public.share_garden($1,$2)',[garden,'editor@example.test']);
  legacy=await row('select * from public.save_garden_task($1,$2,null,$3,null,$4,$5,$6,$7,false)',[garden,crypto.randomUUID(),crypto.randomUUID(),'care','2026-11-24','Legacy task','']);
  await db.query('select * from public.record_garden_layout_event($1,1,$2,$3,$4,$5)',[garden,crypto.randomUUID(),'2026-11-20','Existing record','']);
  beforeMigration={garden:await row('select * from public.gardens where id=$1',[garden]),task:legacy,events:(await db.query('select * from public.garden_layout_events where garden_id=$1',[garden])).rows};
  await user(outsider);other=(await row('insert into public.gardens(owner_id,name,width_cm,length_cm,beds,location) values($1,$2,500,500,$3,$4) returning id',[outsider,'Other',[bed],{countryCode:'IT',regionCode:'IT-25',displayName:'Lombardia'}])).id;
  await db.exec('reset role');await db.exec(await readFile('supabase/migrations/202611240040_garden_draft_calendar.sql','utf8'));await user(owner);
});
after(()=>db.close());
test('040 preserves every existing value in gardens, task metadata and completed records',async()=>{
  assert.deepEqual(await row('select * from public.gardens where id=$1',[garden]),beforeMigration.garden);
  const{planned_snapshot,source_draft_id,planned_source_kind,planned_source_version,...old}=await row('select * from public.garden_tasks where id=$1',[legacy.id]);
  assert.deepEqual(old,legacy);assert.equal(planned_snapshot,null);assert.equal(source_draft_id,null);assert.equal(planned_source_kind,null);assert.equal(planned_source_version,null);
  assert.deepEqual((await db.query('select * from public.garden_layout_events where garden_id=$1',[garden])).rows.map(({source_draft_id,source_draft_version,...event})=>{assert.equal(source_draft_id,null);assert.equal(source_draft_version,null);return event;}),beforeMigration.events);
});
test('independent drafts have optimistic versions, payload-aware retries, validation and editor access',async()=>{
  const id=crypto.randomUUID(),request=crypto.randomUUID(),draft=await save(id,null,doc,request);assert.equal(draft.version,1);assert.deepEqual(draft.document,doc);
  assert.deepEqual(await save(id,null,doc,request),draft);await assert.rejects(save(id,null,{...doc,name:'Wrong'},request),e=>e.code==='22023');
  await user(editor);const revised=await save(id,1,{...doc,name:'Alternative'});assert.equal(revised.version,2);await assert.rejects(save(id,1),e=>e.code==='40001');
  await assert.rejects(save(crypto.randomUUID(),null,{...doc,beds:[{...bed,xCm:1000}]}),e=>e.code==='22023');await assert.rejects(save(crypto.randomUUID(),null,null),e=>e.code==='22023');
  assert.deepEqual(await row('select * from public.gardens where id=$1',[garden]),beforeMigration.garden);await user(owner);
});
test('planning freezes server source; changes, deletion and current draft versions cannot change completion',async()=>{
  const draft=await save(crypto.randomUUID()),request=crypto.randomUUID(),id=crypto.randomUUID(),task=await plan(draft,{request,id});assert.deepEqual(task.planned_snapshot,doc);
  assert.deepEqual(await plan(draft,{request,id}),task);await assert.rejects(plan(draft,{request,id,title:'Other'}),e=>e.code==='22023');
  await save(draft.id,1,{...doc,name:'Changed',beds:[{...bed,name:'Changed herbs'}]});await assert.rejects(plan(draft),e=>e.code==='40001');
  await db.query('select public.delete_garden_draft($1,$2,2)',[garden,draft.id]);
  assert.deepEqual((await row('select * from public.garden_tasks where id=$1',[task.id])).planned_snapshot,doc);
  await db.query('update public.gardens set name=$1 where id=$2',['Changed working draft',garden]);
  await assert.rejects(complete(task,{confirmed:false}),e=>e.code==='22023');await assert.rejects(complete(task,{version:99}),e=>e.code==='40001');
  await assert.rejects(db.query('select public.complete_garden_task($1,$2,$3,2,$4,$5,$6,true)',[garden,task.id,task.version,crypto.randomUUID(),'2026-11-26','']),e=>e.code==='22023');
  const doneRequest=crypto.randomUUID(),done=await complete(task,{request:doneRequest});assert.equal(done.status,'completed');assert.deepEqual(await complete(task,{request:doneRequest}),done);
  const event=await row('select * from public.garden_layout_events where id=$1',[done.completion_event_id]);assert.deepEqual(event.snapshot,doc);assert.equal(event.source_draft_id,null);assert.equal(event.source_draft_version,1);
  assert.equal((await row('select name from public.gardens where id=$1',[garden])).name,'Changed working draft');
});
test('working drafts and legacy attachments require an authoritative saved source version',async()=>{
  await assert.rejects(plan(null,{version:1}),e=>e.code==='40001');const task=await plan(null,{version:2});assert.equal(task.planned_source_kind,'working');assert.equal(task.planned_snapshot.name,'Changed working draft');
  await assert.rejects(complete(legacy),e=>e.code==='22023');const attached=await plan(null,{version:2,id:legacy.id,expected:legacy.version});assert.ok(attached.planned_snapshot);assert.equal(attached.version,2);
});
test('rescheduling and cancellation retain frozen snapshots and optimistic checklist updates',async()=>{
  const draft=await save(crypto.randomUUID()),task=await plan(draft);await save(draft.id,1,{...doc,name:'Newer draft'});
  const args=[garden,task.id,1,crypto.randomUUID(),'2026-12-01','Rescheduled','Notes','care','Progress',[{id:'one',text:'Done instruction',done:true}],false];
  const revise=()=>row('select * from public.revise_garden_draft_task($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',args);
  const revised=await revise();assert.deepEqual(revised.planned_snapshot,doc);assert.equal(revised.work_items[0].done,true);assert.equal(revised.version,2);assert.deepEqual(await revise(),revised);
  args[3]=crypto.randomUUID();await assert.rejects(revise(),e=>e.code==='40001');args[2]=2;args[10]=true;const cancelled=await revise();assert.equal(cancelled.status,'cancelled');assert.deepEqual(cancelled.planned_snapshot,doc);await assert.rejects(complete(cancelled),e=>e.code==='40001');
});
test('recording is atomic, retry-safe and scoped; historical corrections preserve later records and drafts',async()=>{
  const draft=await save(crypto.randomUUID()),id=crypto.randomUUID(),request=crypto.randomUUID();const event=await record(draft,{id,request});assert.deepEqual(await record(draft,{id,request}),event);
  await assert.rejects(record(draft,{id,request,title:'Different'}),e=>e.code==='40001');
  const later=await record(draft,{date:'2026-11-28',bed:'a'});assert.equal(later.event_kind,'bed');assert.deepEqual(later.snapshot,doc);
  await assert.rejects(record(draft,{bed:'missing'}),e=>e.code==='22023');
  const corrected={...doc,name:'Corrected old record'};
  await db.query('select * from public.save_garden_history_event($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[garden,event.id,1,crypto.randomUUID(),'2026-11-24','Corrected','',corrected,'layout',null]);
  assert.deepEqual((await row('select snapshot from public.garden_layout_events where id=$1',[later.id])).snapshot,later.snapshot);
  assert.deepEqual((await row('select document from public.garden_drafts where id=$1',[draft.id])).document,doc);
  assert.equal((await row('select name from public.gardens where id=$1',[garden])).name,'Changed working draft');
});
test('RLS and RPCs deny outsiders, anonymous access, direct writes and cross-garden draft references',async()=>{
  await user(owner);const draft=await save(crypto.randomUUID()),task=await plan(draft);
  await assert.rejects(db.query('update public.garden_drafts set title=$1 where id=$2',['Unsafe',draft.id]),e=>e.code==='42501');
  await assert.rejects(db.query('delete from public.garden_drafts where id=$1',[draft.id]),e=>e.code==='42501');
  await user(outsider);assert.equal((await row('select count(*) from public.garden_drafts where garden_id=$1',[garden])).count,0);
  assert.equal((await row('select count(*) from public.garden_task_drafts where garden_id=$1',[garden])).count,0);
  await assert.rejects(save(draft.id,1),e=>e.code==='42501');await assert.rejects(plan(draft),e=>e.code==='42501');await assert.rejects(plan(draft,{garden:other}),e=>e.code==='42501');await assert.rejects(complete(task),e=>e.code==='42501');
  await assert.rejects(db.query('select public.delete_garden_draft($1,$2,1)',[other,draft.id]),e=>e.code==='42501');
  await db.exec('reset role;set role anon');await assert.rejects(db.query('select * from public.garden_drafts'),e=>e.code==='42501');await assert.rejects(save(crypto.randomUUID()),e=>e.code==='42501');
  await user(owner);
});
test('a conflicting bed completion rolls back the event and leaves its plan pending',async()=>{
 await user(owner);const baseline={...doc,beds:[bed,{...bed,id:'b',name:'Existing neighbour',xCm:150}]};
 const base=await save(crypto.randomUUID(),null,baseline);await record(base,{date:'2026-11-26'});
 const proposed={...doc,beds:[{...bed,xCm:150},{...bed,id:'b',name:'Unimplemented neighbour move',xCm:300}]};
 const draft=await save(crypto.randomUUID(),null,proposed),task=await plan(draft,{bed:'a'});
 const count=await row('select count(*) from public.garden_layout_events where garden_id=$1',[garden]);
 await assert.rejects(complete(task),e=>e.code==='P0001');
 assert.equal((await row('select status from public.garden_tasks where id=$1',[task.id])).status,'planned');
 assert.deepEqual(await row('select count(*) from public.garden_layout_events where garden_id=$1',[garden]),count);
});
