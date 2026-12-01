import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { loadModule, cleanupModules } from '../auth/helpers.mjs';
import { patternArea, patternPlan, component, bed } from './pattern-fixtures.mjs';
import { areaPlan, rows, broadcast } from './area-fixtures.mjs';
const model = await loadModule('tests/planting/pattern-modules.ts', 'pattern-db');
const db = new PGlite(), owner='11111111-1111-4111-8111-111111111111', editor='22222222-2222-4222-8222-222222222222', outsider='33333333-3333-4333-8333-333333333333';
let garden, originalGarden, originalHistory;
const migration='202611240037_in_row_crop_patterns.sql';
async function asUser(id) { await db.exec('reset role;set role authenticated;');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]); }
async function migrate(file) {
  const sql=await readFile('supabase/migrations/'+file,'utf8');
  await db.exec(file.includes('021_')?`do $migration$ begin\n${sql.replace(/^begin;\s*/,'').replace(/\s*commit;\s*$/,'')}\nend; $migration$;`:sql);
}
const save=(beds,version)=>db.query('update public.gardens set beds=$1 where id=$2 and version=$3 returning beds,version',[beds,garden,version]);
const serverValid=async(document)=>(await db.query('select public.myco_valid_planting_plans($1) as valid',[[document]])).rows[0].valid;
before(async()=>{
  await db.exec(`create role anon;create role authenticated;create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
    insert into auth.users values('${owner}','owner@example.test',now()),('${editor}','editor@example.test',now()),('${outsider}','other@example.test',now());`);
  for(const file of (await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')&&f<migration).sort()) await migrate(file);
  await asUser(owner);
  garden=(await db.query('insert into public.gardens(owner_id,name,width_cm,length_cm,beds,location) values($1,$2,500,500,$3,$4) returning id',
    [owner,'Pattern test',[{...bed,areaPlan:areaPlan(rows())},{...bed,id:'old-sections',xCm:150,areaPlan:patternPlan(patternArea('sections'))}],{countryCode:'IT',regionCode:'IT-25',displayName:'Lombardia'}])).rows[0].id;
  await db.query('select public.share_garden($1,$2)',[garden,'editor@example.test']);
  originalGarden=(await db.query('select * from public.gardens where id=$1',[garden])).rows[0];
  originalHistory=(await db.query('select * from public.record_garden_layout_event($1,1,$2,$3,$4,$5)',[garden,crypto.randomUUID(),'2026-11-24','Before patterns',''])).rows[0];
  await db.exec('reset role');await migrate(migration);await asUser(owner);
});
after(async()=>{await db.close();cleanupModules();});

test('migration preserves stored gardens, revisions and old history',async()=>{
  assert.deepEqual((await db.query('select * from public.gardens where id=$1',[garden])).rows[0],originalGarden);
  assert.deepEqual((await db.query('select * from public.garden_layout_events where id=$1',[originalHistory.id])).rows[0],originalHistory);
  assert.equal(await serverValid({...bed,areaPlan:areaPlan(rows())}),true);
});

test('client and database agree on capacity across patterns, directions, row counts, grid sizes and clearances',async()=>{
  for(const kind of ['single','alternating','sections','in-row']) for(const rowDirection of ['width','length']) for(const rowCount of [null,1,2,3,8])
    for(const widthCm of [25,65,100,155]) for(const lengthCm of [30,105,200]) {
      const area=patternArea(kind,{rowDirection,rowCount,widthCm,lengthCm,clearancesCm:{left:20,bottom:25}});
      if(kind==='sections') area.pattern.entries[1].lengthWeight=2;
      const document={...bed,widthCm,lengthCm,areaPlan:patternPlan(area)}, preview=model.previewAreaPlanV6(document.areaPlan,document);
      assert.equal(await serverValid(document),preview.error===null,JSON.stringify({kind,rowDirection,rowCount,widthCm,lengthCm,error:preview.error}));
      if(!preview.error) {
        const count=(await db.query('select public.myco_pattern_row_candidates($1) as count',[area])).rows[0].count;
        assert.equal(Number(count),preview.points.length);
      }
    }
});

test('exact section allocation and repeated selections agree at odd boundaries and extreme weights',async()=>{
  for(const weights of [[1,1],[1,2],[3,5],[Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER-1],[Number.MAX_SAFE_INTEGER,1]])
    for(const lengthCm of [105,155,205,305]) {
      const area=patternArea('sections',{lengthCm});area.pattern.entries.forEach((e,i)=>e.lengthWeight=weights[i]);
      const document={...bed,lengthCm,areaPlan:patternPlan(area)}, preview=model.previewAreaPlanV6(document.areaPlan,document);
      assert.equal(await serverValid(document),!preview.error,JSON.stringify({weights,lengthCm}));
      if(!preview.error) assert.equal(Number((await db.query('select public.myco_pattern_row_candidates($1) as count',[area])).rows[0].count),preview.points.length);
    }
  const a=component('a'), duplicate={...structuredClone(a),id:'second-a'};
  const area=patternArea('alternating',{widthCm:200,rowCount:5,pattern:{kind:'alternating',entries:[a,duplicate,component('b')]}});
  assert.equal(await serverValid({...bed,widthCm:200,areaPlan:patternPlan(area)}),true);
});

test('malformed patterns, snapshots, clearances and cumulative candidate excess are rejected',async()=>{
  const mutations=[
    a=>a.pattern=null,a=>a.pattern.kind='unknown',a=>a.pattern.kind=['alternating'],a=>a.pattern.entries={},a=>a.pattern.entries=[],
    a=>a.pattern.entries[0]=null,a=>a.pattern.entries[1].id='a',a=>delete a.pattern.entries[1].id,a=>a.pattern.entries[0].id=' '+('a'.repeat(128))+' ',
    a=>a.pattern.entries[1].plant.id='crop-a',a=>a.pattern.entries[0].plant.typeVersion=0,
    a=>a.pattern.entries[0].plant.cultivarId='missing-fields',a=>a.pattern.entries[0].plantSpacingCm='20',
    a=>a.pattern.entries[0].plantSpacingCm=0,a=>a.pattern.entries[0].lengthWeight=1,
    a=>a.rowCount=1,a=>a.rowCount=1.5,a=>delete a.rowCount,a=>a.rowSpacingCm=null,
    a=>a.clearancesCm=null,a=>a.clearancesCm={left:10},a=>a.clearancesCm={left:16},a=>a.clearancesCm={unknown:20},
    a=>a.plant={},a=>a.plantSpacingCm=20,a=>a.purpose='green_manure',a=>a.mulch=null,
  ];
  for(const change of mutations) {
    const area=patternArea();change(area);const document={...bed,areaPlan:patternPlan(area)};
    assert.ok(model.validateAreaPlanV6(document.areaPlan,bed),JSON.stringify(area));
    assert.equal(await serverValid(document),false,JSON.stringify(area));
  }
  for(const weight of [0,-1,1.5,'1',null,9007199254740992]) {
    const area=patternArea('sections');area.pattern.entries[0].lengthWeight=weight;
    assert.equal(await serverValid({...bed,areaPlan:patternPlan(area)}),false);
  }
  const area=patternArea('sections',{widthCm:1000,lengthCm:1000,rowSpacingCm:5,rowCount:null});
  area.pattern.entries.forEach(e=>e.plantSpacingCm=5);
  assert.equal(await serverValid({...bed,widthCm:1000,lengthCm:1000,areaPlan:patternPlan(area)}),false);
  const first=patternArea('alternating',{widthCm:500,lengthCm:1000,rowSpacingCm:5,rowCount:null});first.pattern.entries.forEach(e=>e.plantSpacingCm=5);
  const second={...structuredClone(first),id:'second',xCm:500};
  assert.equal(await serverValid({...bed,widthCm:1000,lengthCm:1000,areaPlan:patternPlan(first)}),true);
  assert.equal(await serverValid({...bed,widthCm:1000,lengthCm:1000,areaPlan:patternPlan(first,second)}),false);
});

test('mixed plans retain broadcast compatibility and reject conflicting legacy fields and overlapping bounds',async()=>{
  const document={...bed,widthCm:200,areaPlan:patternPlan(patternArea('sections'),broadcast({id:'seed',xCm:100,widthCm:100}))};
  assert.equal(model.validateAreaPlanV6(document.areaPlan,document),null);assert.equal(await serverValid(document),true);
  assert.equal(await serverValid({...document,plantingPlan:{}}),false);
  const overlap=structuredClone(document);overlap.areaPlan.areas[1].xCm=95;assert.equal(await serverValid(overlap),false);
  const extra=structuredClone(document);extra.areaPlan.areas[1].pattern={kind:'single'};assert.equal(await serverValid(extra),false);
});

test('fractional chosen spacing, cultivar identity, missing references and the exact candidate limit agree',async()=>{
  for(const kind of ['single','alternating','sections','in-row']) for(const plantSpacingCm of [0.1,7.5,25,31.1]) for(const rowSpacingCm of [5.1,33.3,50]) {
    const area=patternArea(kind,{rowCount:null,rowSpacingCm,clearancesCm:{right:25,top:20}});
    if(kind==='single') area.pattern.plantSpacingCm=plantSpacingCm;
    else for(const entry of area.pattern.entries) entry.plantSpacingCm=plantSpacingCm;
    const document={...bed,areaPlan:patternPlan(area)},result=model.previewAreaPlanV6(document.areaPlan,bed);
    assert.equal(await serverValid(document),!result.error);
    if(!result.error) {
      assert.equal(Number((await db.query('select public.myco_pattern_row_candidates($1) as count',[area])).rows[0].count),result.points.length);
      const keys=result.points.map(p=>`${p.xCm},${p.yCm}`);assert.equal(new Set(keys).size,keys.length);
    }
  }
  const area=patternArea();
  area.pattern.entries[1].plant={...area.pattern.entries[0].plant,cultivarId:'cultivar-b',cultivarName:'Cultivar B',cultivarVersion:1,plantSpacingCm:null,rowSpacingCm:null};
  assert.equal(await serverValid({...bed,areaPlan:patternPlan(area)}),true);
  assert.equal(model.validateAreaPlanV6(patternPlan(area),bed),null);
  for(const lengthCm of [50025,50030]) {
    const large=patternArea('alternating',{lengthCm});large.pattern.entries.forEach(e=>e.plantSpacingCm=5);
    const document={...bed,lengthCm,areaPlan:patternPlan(large)};
    assert.equal(await serverValid(document),lengthCm===50025);
    assert.equal(!model.validateAreaPlanV6(document.areaPlan,document),lengthCm===50025);
  }
});

test('owner/editor saves and history round-trip format 6; stale, outsider, anonymous and downgrade writes fail',async()=>{
  await asUser(owner);
  const beds=[{...bed,areaPlan:patternPlan(patternArea('in-row'))}];
  assert.deepEqual((await save(beds,1)).rows[0],{beds,version:2});
  const invalid=structuredClone(beds);invalid[0].areaPlan.areas[0].pattern.entries[0].lengthWeight=0;
  await assert.rejects(save(invalid,2),e=>e.code==='23514');
  assert.equal((await db.query('select version from public.gardens where id=$1',[garden])).rows[0].version,2);
  await asUser(editor);const changed=structuredClone(beds);changed[0].areaPlan.areas[0].rowCount=3;
  assert.deepEqual((await save(changed,2)).rows[0],{beds:changed,version:3});assert.equal((await save(beds,2)).rows.length,0);
  const record=(await db.query('select * from public.record_garden_layout_event($1,3,$2,$3,$4,$5)',[garden,crypto.randomUUID(),'2026-11-24','Mixed planting',''])).rows[0];
  assert.deepEqual(record.snapshot.beds,changed);
  const historical=structuredClone(record.snapshot);historical.beds[0].areaPlan.areas[0].rowCount=2;
  const correct=(document,version,request=crypto.randomUUID())=>db.query('select * from public.save_garden_history_event($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
    [garden,record.id,version,request,'2026-11-24','Corrected mixed planting','',document,record.event_kind,record.bed_id]);
  const request=crypto.randomUUID(), corrected=(await correct(historical,record.version,request)).rows[0];
  assert.deepEqual(corrected.snapshot,historical);assert.equal(corrected.version,record.version+1);
  assert.deepEqual((await correct(historical,record.version,request)).rows[0],corrected,'history retries do not duplicate revisions');
  const badHistory=structuredClone(historical);badHistory.beds[0].areaPlan.areas[0].pattern.entries[0].lengthWeight=0;
  await assert.rejects(correct(badHistory,corrected.version),e=>e.code==='22023');
  assert.deepEqual((await db.query('select beds from public.gardens where id=$1',[garden])).rows[0].beds,changed,'history correction does not replace the working plan');
  assert.deepEqual((await db.query('select * from public.garden_layout_events where id=$1',[originalHistory.id])).rows[0],originalHistory);
  await assert.rejects(save([{...bed,areaPlan:areaPlan(rows())}],3),e=>e.code==='23514');
  await assert.rejects(save([bed],3),e=>e.code==='23514');
  await asUser(outsider);assert.equal((await save(beds,3)).rows.length,0);
  await db.exec('reset role;set role anon;');await assert.rejects(save(beds,3),e=>e.code==='42501');
  await assert.rejects(db.query('select public.myco_pattern_row_candidates($1)',[patternArea()]),e=>e.code==='42501');
  await asUser(owner);assert.equal((await save([],3)).rows[0].version,4,'deleting a bed remains possible');
});

test('within-row sequence schemas, chosen gaps, partial cycles and candidate counts agree with PostgreSQL',async()=>{
  for(const sequence of model.IN_ROW_SEQUENCES) for(const rowCount of [null,1,3]) for(const plantSpacingCm of [5.1,25,31.1,100]) for(const lengthCm of [60,155,230]) {
    const area=patternArea('in-row',{widthCm:155,lengthCm,rowCount});
    area.pattern.sequence=sequence;area.pattern.entries.push(component('c'));area.pattern.entries[0].plantSpacingCm=plantSpacingCm;
    const document={...bed,widthCm:155,lengthCm,areaPlan:patternPlan(area)},preview=model.previewAreaPlanV6(document.areaPlan,document);
    assert.equal(await serverValid(document),!preview.error,JSON.stringify({sequence,rowCount,plantSpacingCm,lengthCm,error:preview.error}));
    if(!preview.error) assert.equal(Number((await db.query('select public.myco_pattern_row_candidates($1) as count',[area])).rows[0].count),preview.points.length);
  }
  for(const mutation of [a=>delete a.pattern.sequence,a=>a.pattern.sequence='unknown',a=>a.pattern.sequence=['repeat'],a=>a.pattern.extra=true,a=>a.pattern.entries[0].lengthWeight=1]) {
    const area=patternArea('in-row');mutation(area);assert.equal(await serverValid({...bed,areaPlan:patternPlan(area)}),false);
  }
  assert.equal((await db.query('select public.myco_in_row_pattern_support() as supported')).rows[0].supported,true);
  await db.exec('reset role; set role anon;');
  await assert.rejects(db.query('select public.myco_in_row_pattern_support()'),/permission denied/);
  await asUser(owner);
});
