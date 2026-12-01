import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
const db=new PGlite(),owner='11111111-1111-4111-8111-111111111111',editor='22222222-2222-4222-8222-222222222222',outsider='33333333-3333-4333-8333-333333333333';
const bed={id:'bed-a',name:'Original bed',xCm:25,yCm:25,widthCm:100,lengthCm:100},document={name:'Original garden',dimensions:{widthCm:500,lengthCm:500},beds:[bed]};
let garden,named,task,event,beforeData;
const row=async(sql,args)=>(await db.query(sql,args)).rows[0];
const user=async id=>{await db.exec('reset role;set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);};
before(async()=>{
 await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;insert into auth.users values('${owner}','owner@example.test',now()),('${editor}','editor@example.test',now()),('${outsider}','outsider@example.test',now());`);
 for(const file of(await readdir('supabase/migrations')).filter(value=>value.endsWith('.sql')&&value<'202611240041').sort()){
  const sql=await readFile('supabase/migrations/'+file,'utf8');await db.exec(file.includes('021_')?`do $migration$ begin\n${sql.replace(/^begin;\s*/,'').replace(/\s*commit;\s*$/,'')}\nend; $migration$;`:sql);
 }
 await user(owner);garden=(await row('insert into public.gardens(owner_id,name,width_cm,length_cm,beds,location) values($1,$2,500,500,$3,$4) returning id',[owner,document.name,document.beds,{countryCode:'IT',regionCode:'IT-25',displayName:'Lombardia'}])).id;
 await db.query('select public.share_garden($1,$2)',[garden,'editor@example.test']);
 named=await row('select * from public.save_garden_draft($1,$2,null,$3,$4,$5)',[garden,crypto.randomUUID(),crypto.randomUUID(),'Existing alternative',{...document,name:'Alternative'}]);
 task=await row("select * from public.plan_garden_draft($1,null,1,$2,null,$3,null,'planting','2026-11-25','Existing plan','','','[]')",[garden,crypto.randomUUID(),crypto.randomUUID()]);
 event=await row("select * from public.record_garden_draft($1,null,1,$2,$3,'2026-11-24','Existing record','',null)",[garden,crypto.randomUUID(),crypto.randomUUID()]);
 beforeData={garden:await row('select * from public.gardens where id=$1',[garden]),named,task,event};
 await db.exec('reset role');await db.exec(await readFile('supabase/migrations/202611240041_named_garden_drafts.sql','utf8'));await user(owner);
});
after(()=>db.close());
test('041 preserves original garden values, existing named drafts, frozen plans and recorded history',async()=>{
 assert.deepEqual(await row('select * from public.gardens where id=$1',[garden]),beforeData.garden);
 assert.deepEqual(await row('select * from public.garden_drafts where id=$1',[named.id]),beforeData.named);
 assert.deepEqual(await row('select * from public.garden_tasks where id=$1',[task.id]),beforeData.task);
 assert.deepEqual(await row('select * from public.garden_layout_events where id=$1',[event.id]),beforeData.event);
 const imported=await row('select * from public.garden_drafts where garden_id=$1 and id<>$2',[garden,named.id]);assert.deepEqual(imported.document,document);assert.equal(imported.title,document.name);assert.equal(imported.version,1);
});
test('the former working layout is an ordinary independently editable named draft',async()=>{
 const imported=await row('select * from public.garden_drafts where garden_id=$1 and id<>$2',[garden,named.id]);await user(editor);
 const changed=await row('select * from public.save_garden_draft($1,$2,1,$3,$4,$5)',[garden,imported.id,crypto.randomUUID(),'Renamed draft',{...document,beds:[{...bed,xCm:100}]}]);assert.equal(changed.version,2);assert.equal(changed.title,'Renamed draft');
 assert.deepEqual(await row('select * from public.gardens where id=$1',[garden]),beforeData.garden);await user(owner);
});
test('import retries do not duplicate, overwrite or recreate an intentionally deleted imported draft',async()=>{
 await db.exec('reset role');assert.equal((await row('select public.myco_import_working_drafts() as count')).count,0);await user(owner);
 const imported=await row('select * from public.garden_drafts where garden_id=$1 and id<>$2',[garden,named.id]);assert.equal(imported.version,2);
 await db.query('select public.delete_garden_draft($1,$2,2)',[garden,imported.id]);await db.exec('reset role');assert.equal((await row('select public.myco_import_working_drafts() as count')).count,0);await user(owner);
 assert.equal((await row('select count(*) from public.garden_drafts where garden_id=$1',[garden])).count,1);
});
test('import receipts and the importer are private; existing owner/editor access and outsider isolation remain',async()=>{
 await assert.rejects(db.query('select * from public.garden_draft_imports'),error=>error.code==='42501');await assert.rejects(db.query('select public.myco_import_working_drafts()'),error=>error.code==='42501');
 await user(outsider);assert.equal((await row('select count(*) from public.garden_drafts where garden_id=$1',[garden])).count,0);await db.exec('reset role;set role anon');await assert.rejects(db.query('select * from public.garden_drafts'),error=>error.code==='42501');await user(owner);
});

test('draft creator lookup is scoped to the garden and preserves original authorship', async () => {
 await db.exec('reset role');
 await db.query("update auth.users set raw_user_meta_data = '{\"display_name\":\"Shared editor\"}'::jsonb where id=$1", [editor]);
 await db.exec(await readFile('supabase/migrations/202611240042_garden_draft_creators.sql', 'utf8'));
 await user(editor);
 const editorDraft = await row('select * from public.save_garden_draft($1,$2,null,$3,$4,$5)',
  [garden,crypto.randomUUID(),crypto.randomUUID(),'Editor design',document]);
 const creators = async () => (await db.query('select * from public.list_garden_draft_creators($1) order by user_id',[garden])).rows;
 const expected = [{user_id:owner,display_label:'owner@example.test'},{user_id:editor,display_label:'Shared editor'}];
 assert.deepEqual(await creators(),expected);
 await user(owner);
 await row('select * from public.save_garden_draft($1,$2,1,$3,$4,$5)',
  [garden,editorDraft.id,crypto.randomUUID(),'Renamed by owner',document]);
 assert.deepEqual(await creators(),expected);
 await db.query('select public.unshare_garden($1,$2)', [garden,editor]);
 assert.deepEqual(await creators(),[expected[0]]);
 assert.equal((await row('select created_by from public.garden_drafts where id=$1',[editorDraft.id])).created_by,editor);
 await user(editor);assert.deepEqual(await creators(),[]);
 await user(outsider);assert.deepEqual(await creators(),[]);
 await db.exec('reset role;set role anon');await assert.rejects(creators(),error=>error.code==='42501');
});
