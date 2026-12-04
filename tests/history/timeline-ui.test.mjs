import {test,afterEach,after} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {loadEditor,cleanupEditor} from '../bed-editor/helpers.mjs';
import { patternArea, patternPlan } from '../planting/pattern-fixtures.mjs';
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost/'});
for(const key of ['window','document','HTMLElement','Element','HTMLInputElement','HTMLTextAreaElement','HTMLSelectElement','Event','MouseEvent','KeyboardEvent'])globalThis[key]=dom.window[key];
window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
globalThis.ResizeObserver=class{observe(){}disconnect(){}};
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const{act,createElement:h}=await import('react'),{createRoot}=await import('react-dom/client');
const{GardenTimelinePage,GardensWorkspace,I18nProvider,WorkspaceNavigation,dayInMonth,shiftDay,latestRecorded}=await loadEditor();
let root;
afterEach(async()=>{if(root)await act(async()=>root.unmount());root=null;});after(()=>{dom.window.close();cleanupEditor();});
const day=()=>{const d=new Date();return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const garden={id:'garden-a',ownerId:'owner-a',name:'Garden',dimensions:{widthCm:500,lengthCm:500},beds:[{id:'bed-a',name:'Herbs',xCm:0,yCm:0,widthCm:100,lengthCm:100}],version:1,updatedAt:'2026-11-24'};
const documentOf=({name,dimensions,beds})=>structuredClone({name,dimensions,beds});
const draft=(id='draft-a',title='Spring',doc=garden)=>({id,title,gardenId:garden.id,createdBy:'owner-a',version:1,createdAt:'2026-11-10T12:00:00Z',updatedAt:'2026-11-24',document:documentOf(doc)});
const formatDate=(date,locale='en')=>new Date(date).toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric'});
const record=(id,date,doc=garden)=>({id,gardenId:garden.id,date,title:`Record ${id}`,notes:'',order:1,status:'completed',kind:'layout',eventVersion:1,sourceVersion:1,recordedAt:date,document:documentOf(doc)});
const f=()=>globalThis.__editorFixture;
const visible=selector=>[...document.querySelectorAll(selector)].filter(item=>!item.closest('[hidden]'));
const button=label=>{
 const dialog=document.querySelector('dialog[open]');
 return visible(dialog?'dialog[open] button':'button').find(item=>item.textContent.trim()===label||item.getAttribute('aria-label')===label);
};
async function click(label){const target=button(label);assert.ok(target,'Missing '+label);assert.equal(target.disabled,false,label+' disabled');await act(async()=>target.click());}
const stateSelector = () => visible('header select[aria-label="Garden state"],header select[aria-label="Stato dell’orto"]')[0];
const viewSelector = () => visible('header [aria-label="Garden or seedbed"],header [aria-label="Orto o semenzaio"]')[0];
const selectedGardenView = () => viewSelector()?.querySelector('button[aria-pressed="true"]')?.textContent;
async function switchPage(value) {
 const control = stateSelector();
 assert.ok(control, 'The garden state selector must be available');
 assert.equal(control.disabled, false);
 await change(control, value);
}
async function switchView(value) {
 const control = viewSelector()?.querySelectorAll('button')[value === 'layout' ? 0 : 1];
 assert.ok(control, 'The garden view selector must be available');
 assert.equal(control.disabled, false);
 await act(async () => control.click());
}
async function editDraft(id='draft-a'){
 if(selectedPage()!=='drafts')await switchPage('drafts');
 const choice=visible('#garden-draft-choice')[0];
 if(choice){
   await change(choice,id);
   await click(button('Go to draft') ? 'Go to draft' : 'Vai alla bozza');
 }
}
async function calendar(){if(!visible('aside[aria-label="Calendar"]').length)await click('Calendar');}
async function chooser(){if(!document.getElementById('garden-draft-choice'))await click(button('Choose draft')?'Choose draft':'Scegli bozza');}
async function closeCalendar(){if(visible('aside[aria-label="Calendar"]').length)await click('Calendar');}
async function closeDialog(){if(document.querySelector('dialog'))await click(button('Close')?'Close':'Chiudi');}
async function inspectAction(label){await closeDialog();await click('More');await click(label);}
async function draftAction(label){await closeDialog();await chooser();await click(label);}
async function change(element,value){assert.ok(element);await act(async()=>{Object.getOwnPropertyDescriptor(element.tagName==='SELECT'?window.HTMLSelectElement.prototype:element.tagName==='TEXTAREA'?window.HTMLTextAreaElement.prototype:window.HTMLInputElement.prototype,'value').set.call(element,value);element.dispatchEvent(new Event(element.tagName==='SELECT'?'change':'input',{bubbles:true}));});}
const currentForm=()=>document.querySelector('dialog[open] form')??visible('form[data-timeline-form]')[0];
const field=label=>[...(currentForm()?.querySelectorAll('label')??[])].find(item=>item.textContent.startsWith(label))?.querySelector('input,textarea,select');
async function submit(){assert.ok(currentForm(),'Missing form');await act(async()=>currentForm().dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));}
const canvas=()=>visible('button').find(item=>item.textContent==='Select fixture bed')?.fixtureProps;
const selectedPage=()=>visible('[data-garden-page]')[0].dataset.gardenPage;
async function open(options={}){
 globalThis.__editorFixture={saves:[],save:async()=>{},drafts:[draft()],tasks:[],historyEvents:[record('existing','2026-01-01')],catalogue:{families:[],plants:[],rules:[],isAdmin:false},...options};
 root=createRoot(document.getElementById('root'));await act(async()=>root.render(h(I18nProvider,{locale:options.locale??'en'},h(WorkspaceNavigation,{destination:'gardens',onNavigate:()=>{},user:{id:'owner-a'}},h(GardenTimelinePage,{user:{id:'owner-a'},garden:structuredClone(garden),onSaved:value=>{f().metadata=value;},onChooseGardens:()=>{f().choseGardens=true;},pickerOpen:false,onReload:async()=>{},onDiscardChanges:()=>{},onCurrentState:options.onCurrentState})))));
}
async function move(x){await act(async()=>canvas().onMoveBed('bed-a',{xCm:x,yCm:0}));}
async function create(title='New design'){if(!button('New draft'))await chooser();await click('New draft');await change(field('Draft name'),title);await submit();}
async function plan(){await calendar();await click('Plan draft');await submit();}
const agenda=()=>visible('aside[aria-label="Calendar"] ol > li button');

test('draft Seedbed groups linked areas and keeps the buffer when the garden count changes', async () => {
  const first = patternArea('single');
  const second = patternArea('single', { id: 'area-b', yCm: 200, lengthCm: 140 });
  const doc = { ...garden, beds: [{ ...garden.beds[0], lengthCm: 400, areaPlan: patternPlan(first, second) }] };
  await open({ drafts: [draft('draft-a', 'Spring', doc), draft('draft-b', 'Summer')] });
  assert.deepEqual([...viewSelector().querySelectorAll('button')].map(button => button.textContent), ['Garden', 'Seedbed']);
  assert.equal(document.querySelector('[data-draft-seedbed]'), null);
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  await click('Areas');
  const start = () => [...document.querySelectorAll('fieldset')].find(fieldset =>
    fieldset.querySelector('legend')?.textContent === 'Start in seedbed')?.querySelector('input');
  assert.ok(start());
  assert.equal(start().disabled, false);
  await act(async () => start().click());
  await act(async () => globalThis.__areaCanvas.onSelect(second.id));
  await act(async () => start().click());
  assert.equal(f().drafts.find(item => item.id === 'draft-a').document.seedbed.links.length, 2);
  await click('Back to garden');
  await switchView('seedbed');

  const tiles = () => [...document.querySelectorAll('[data-draft-seedbed] > div > ul > li')];
  const grid = () => tiles()[0].querySelector('[data-linked-cells]');
  assert.equal(tiles().length, 1);
  assert.equal(grid().dataset.linkedCells, '20');
  await click('Add buffer');
  await change(field('Extra seeds'), '4');
  await submit();
  assert.equal(grid().dataset.manualCells, '4');
  assert.match(tiles()[0].textContent, /24 seeds to sow/);
  assert.match(tiles()[0].textContent, /20 for garden areas/);
  assert.match(tiles()[0].textContent, /\+4 buffer/);
  assert.match(tiles()[0].querySelector('details').textContent, /Herbs · Area 2 · 8 plants/);

  await switchView('layout');
  await click('Select fixture bed');
  await click('Edit bed');
  await act(async () => globalThis.__areaCanvas.onBounds(second.id, { ...second, lengthCm: 200 }));
  await click('Back to garden');
  await switchView('seedbed');
  assert.equal(grid().dataset.linkedCells, '24');
  assert.equal(grid().dataset.manualCells, '4');
  await switchView('layout');
  await click('Undo');
  await switchView('seedbed');
  assert.equal(grid().dataset.linkedCells, '20');

  await switchView('layout');
  await plan();
  assert.equal(f().tasks[0].plannedSnapshot.seedbed, undefined);
  await chooser();
  await editDraft('draft-b');
  await switchView('seedbed');
  assert.equal(tiles().length, 0);
  await chooser();
  await editDraft('draft-a');
  if (!tiles().length) await switchView('seedbed');
  assert.equal(grid().dataset.manualCells, '4');
  assert.equal(f().saves.length, 0);
});

test('manual-only Seedbed sowings use Italian draft controls and duplicate independently', async () => {
  const family = { id: 'family', name: 'Famiglia', version: 1, notes: '', plantSpacingCm: 30, rowSpacingCm: 40 };
  const tomato = { ...family, id: 'tomato', familyId: family.id, name: 'Pomodoro' };
  await open({ locale: 'it', catalogue: { families: [family], plants: [tomato], cultivars: [], rules: [], isAdmin: false } });
  await editDraft();
  await switchView('seedbed');
  await click('Aggiungi semina manuale');
  await change(document.getElementById('seedbed-crop'), tomato.id);
  await change(document.getElementById('seedbed-manual-quantity'), '7');
  await submit();
  const seedbed = () => document.querySelector('[data-draft-seedbed]');
  assert.match(seedbed().textContent, /7 senza destinazione/);
  assert.equal(seedbed().querySelector('[data-manual-cells]').dataset.manualCells, '7');
  await switchView('layout');
  await chooser();
  await click('Duplica bozza');
  await change(currentForm().querySelector('input[maxlength="120"]'), 'Altra bozza');
  await submit();
  await switchView('seedbed');
  await click('Modifica semina manuale');
  await change(document.getElementById('seedbed-manual-quantity'), '9');
  await submit();
  assert.equal(f().drafts.find(item => item.id === 'draft-a').document.seedbed.manual[0].seeds, 7);
  assert.equal(f().drafts.find(item => item.title === 'Altra bozza').document.seedbed.manual[0].seeds, 9);
});

test('Garden shows recorded seedbed stock by date after sowing, actual transplants, losses and discards', async () => {
  const row = patternArea('single');
  const plant = row.pattern.plant;
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(row) };
  const withSeedbed = draft();
  withSeedbed.document = { ...withSeedbed.document, beds: [bed], seedbed: {
    links: [{ bedId: bed.id, areaId: row.id, cropKey: plant.id }], manual: [{ plant, seeds: 4 }],
  } };
  await open({ drafts: [withSeedbed], historyEvents: [] });
  const stock = () => document.querySelector('[data-recorded-seedbed]');
  const setDay = async date => change(visible('aside[aria-label="Calendar"] input[type="date"]')[0], date);
  const schedule = async (type, title, date) => {
    await editDraft();
    await calendar();
    await click('Plan draft');
    await change(field('Activity'), type);
    await change(field('Title'), title);
    await change(field('Date'), date);
    assert.match(currentForm().textContent, type === 'seedbed_sowing' ? /16 seeds to sow/ : /12 planned transplants/);
    await submit();
    await switchPage('inspect');
    await calendar();
    await setDay(date);
    const activity = agenda().find(item => item.textContent.includes(title));
    assert.ok(activity);
    await act(async () => activity.click());
  };
  const finish = async (date, label, amount) => {
    await click('Record done');
    await change(field('Date'), date);
    await change(field(label), amount);
    await act(async () => field('I confirm').click());
    await submit();
  };

  await schedule('seedbed_sowing', 'Sow spring crops', '2026-03-01');
  assert.match(visible('[aria-label="Planned quantities"]')[0].textContent, /16 seeds to sow/);
  await finish('2026-03-01', 'Actually sown', '16');
  assert.match(stock().textContent, /16 remaining/);
  assert.equal(f().historyEvents.length, 0);

  await schedule('transplant', 'Move spring crops', '2026-03-12');
  await finish('2026-03-12', 'Actually transplanted', '10');
  assert.equal(f().historyEvents.length, 1);
  await click('Select fixture bed');
  await click('Inspect bed');
  await click('Area details');
  assert.match(visible('aside[aria-label="Area details"]')[0].textContent, /10 transplanted/);
  await click('Back to garden');
  await switchView('seedbed');
  assert.match(stock().textContent, /6 remaining/);

  async function adjust(kind, date, label, count) {
    await click('Record loss or discard');
    await change(field('Date'), date);
    await change(field('Activity'), kind);
    await change(field('Crop'), plant.id);
    await change(field(label), count);
    await submit();
  }
  await adjust('loss', '2026-03-14', 'Lost', '2');
  assert.match(stock().textContent, /4 remaining/);
  assert.ok(agenda().some(item => item.textContent.includes('Seedbed loss')));
  await adjust('discard', '2026-03-15', 'Discarded', '1');
  assert.match(stock().textContent, /3 remaining/);
  assert.ok(agenda().some(item => item.textContent.includes('Seedbed discard')));
  await setDay('2026-03-01');
  assert.match(stock().textContent, /16 remaining/);
  await setDay('2026-02-28');
  assert.match(stock().textContent, /no recorded sowings remaining/);
  await click('Today');
  assert.match(stock().textContent, /3 remaining/);
});

test('Garden and Seedbed sit before Actual state and Drafts and stay selected across both', async () => {
  const first = draft();
  const second = draft('draft-b', 'Summer');
  await open({ drafts: [first, second] });
  assert.equal(selectedGardenView(), 'Garden');
  const header = stateSelector().closest('header');
  assert.equal(viewSelector().closest('header'), header);
  assert.equal(viewSelector().parentElement.parentElement, header);
  assert.equal(header.firstElementChild.querySelector('h1'), header.querySelector('h1'));
  assert.equal(header.firstElementChild.nextElementSibling, viewSelector().parentElement);
  assert.equal(viewSelector().nextElementSibling, stateSelector().parentElement);
  assert.deepEqual([...stateSelector().options].map(option => option.textContent), ['Actual state', 'Drafts']);
  await switchView('seedbed');
  await calendar();
  await change(visible('aside[aria-label="Calendar"] input[type="date"]')[0], '2026-01-02');
  await switchPage('drafts');
  assert.equal(selectedGardenView(), 'Seedbed');
  await editDraft(second.id);
  assert.equal(visible('[data-draft-seedbed]').length, 1);
  await switchPage('inspect');
  assert.equal(selectedGardenView(), 'Seedbed');
  assert.equal(visible('[data-recorded-seedbed]').length, 1);
  assert.equal(visible('aside[aria-label="Calendar"] input[type="date"]')[0].value, '2026-01-02');

  await editDraft(first.id);
  assert.equal(visible('[data-draft-seedbed]').length, 1);
  await switchView('layout');
  assert.equal(canvas().readOnly, false);
  await switchPage('inspect');
  assert.equal(selectedGardenView(), 'Garden');
  assert.equal(canvas().readOnly, true);
});

test('the compact app menu gives drafts access to Undo and Redo', async () => {
  await open();
  await editDraft();
  await move(75);
  await click('App menu');
  await click('Undo');
  assert.equal(canvas().beds[0].xCm, 0);
  await click('Redo');
  assert.equal(canvas().beds[0].xCm, 75);
});

test('Garden opens Today as read-only recorded state with no draft selector or editing controls',async()=>{
 await open();assert.equal(selectedPage(),'inspect');assert.equal(stateSelector().selectedOptions[0].textContent,'Actual state');assert.match(visible('[data-inspection-kind]')[0].textContent,/Current state/);assert.equal(canvas().readOnly,true);
 assert.equal(visible('#garden-draft-choice').length,0);assert.equal(button('Undo'),undefined);assert.equal(button('Add bed'),undefined);
 await move(100);assert.equal(f().draftWrites,undefined);assert.equal(f().saves.length,0);assert.equal(f().historyEvents[0].document.beds[0].xCm,0);
 assert.equal(document.querySelector('aside input[type="date"]'),null);assert.equal(visible('[data-page-header]').length,1);await calendar();assert.equal(document.querySelector('aside input[type="date"]').value,day());
 assert.doesNotMatch(document.body.textContent,/Loading history|Saving…|All changes saved/);
});
test('empty history never shows a draft as actual state, and a fresh garden can create its first named draft',async()=>{
 await open({historyEvents:[],drafts:[]});assert.equal(canvas(),undefined);assert.match(document.body.textContent,/No completed garden state/);
 await switchPage('drafts');await create('First design');assert.equal(selectedPage(),'drafts');assert.equal(f().drafts.length,1);assert.deepEqual(f().drafts[0].document.beds,[]);assert.equal(f().historyEvents.length,0);
});
test('draft edits, incomplete bed fields and Undo survive inspection/calendar browsing without changing draft selection',async()=>{
 await open({historyEvents:[record('early','2026-01-01'),record('late','2026-02-01',{...garden,beds:[{...garden.beds[0],xCm:200}]})]});
 await editDraft();assert.equal(canvas().readOnly,false);await move(50);const writes=f().draftWrites.length;
 await switchPage('inspect');await calendar();await change(document.querySelector('aside input[type="date"]'),'2026-01-02');assert.equal(canvas().beds[0].xCm,0);assert.equal(f().draftWrites.length,writes);
 await switchPage('drafts');assert.equal(document.getElementById('garden-draft-choice').value,'draft-a');await editDraft();assert.equal(canvas().beds[0].xCm,50);await click('Undo');assert.equal(canvas().beds[0].xCm,0);
 await click('Select fixture bed');await click('Edit bed');await click('Settings');await change(document.getElementById('bed-name'),'Unapplied name');
 assert.equal(stateSelector(),undefined);await calendar();await click('Today');await closeCalendar();
 assert.equal(document.getElementById('bed-name').value,'Unapplied name');
 assert.equal(document.querySelector('dialog'),null);
 await click('Back to garden');assert.match(document.querySelector('dialog').textContent,/Save and leave/);await click('Save and leave');assert.equal(f().drafts[0].document.beds[0].name,'Unapplied name');
});
test('all draft choices are ordinary named drafts; duplicate and rename preserve contents and future autosave revisions',async()=>{
 await open({drafts:[draft(),draft('draft-b','Summer',{...garden,beds:[{...garden.beds[0],xCm:150}]})]});await switchPage('drafts');
 await chooser();assert.deepEqual([...document.getElementById('garden-draft-choice').options].map(item=>item.textContent),['Choose draft',...f().drafts.map(value=>`${value.title} · You · ${formatDate(value.createdAt)}`)]);
 await editDraft('draft-b');assert.equal(canvas().beds[0].xCm,150);
 await draftAction('Rename draft');await change(field('Draft name'),'Renamed summer');await submit();assert.equal(f().drafts.find(value=>value.id==='draft-b').title,'Renamed summer');await click('Go to draft');
 await move(175);assert.equal(f().drafts.find(value=>value.id==='draft-b').document.beds[0].xCm,175);
 await draftAction('Duplicate draft');await change(field('Draft name'),'Alternative summer');await submit();assert.equal(f().drafts.length,3);assert.equal(f().drafts[2].document.beds[0].xCm,175);assert.equal(f().saves.length,0);
});
test('scheduling stays on Drafts, continuing to edit never changes the frozen plan, and updates are explicit',async()=>{
 await open();await editDraft();await move(50);await plan();assert.equal(selectedPage(),'drafts');const task=f().tasks[0];assert.equal(task.plannedSnapshot.beds[0].xCm,50);
 await move(100);assert.equal(task.plannedSnapshot.beds[0].xCm,50);assert.equal(f().drafts[0].document.beds[0].xCm,100);
 await click('Plan draft');assert.equal(field('Plan destination').value,'');await change(field('Plan destination'),task.id);await change(field('Title'),'Updated activity');await submit();
 assert.equal(f().tasks.length,1);assert.equal(f().tasks[0].version,2);assert.equal(f().tasks[0].plannedSnapshot.beds[0].xCm,100);
 await click('Plan draft');await change(field('Title'),'Independent activity');await submit();assert.equal(f().tasks.length,2);assert.equal(f().tasks[0].title,'Updated activity');
});
test('Garden inspects and completes the chosen planned snapshot while retaining its independently edited source draft',async()=>{
 await open();await editDraft();await move(75);await plan();await move(125);await switchPage('inspect');
 await calendar();await act(async()=>agenda().find(item=>item.textContent.includes('Spring')).click());assert.equal(canvas().readOnly,true);assert.equal(canvas().beds[0].xCm,75);
 assert.equal(button('Undo'),undefined);await click('Record done');assert.equal(field('Title').readOnly,true);await act(async()=>field('I confirm').click());await submit();
 assert.equal(selectedPage(),'inspect');assert.equal(f().historyEvents.at(-1).document.beds[0].xCm,75);assert.equal(f().drafts[0].document.beds[0].xCm,125);assert.equal(f().tasks[0].status,'completed');
 await editDraft();assert.equal(canvas().beds[0].xCm,125);assert.equal(f().saves.length,0);
});
test('future plans require explicit selection and never become the current garden automatically',async()=>{
 const task={id:'future',gardenId:garden.id,bedId:'',activityType:'care',plannedDate:'2099-01-01',title:'Future plan',notes:'',version:1,order:1,status:'planned',hasSnapshot:true,plannedSnapshot:documentOf({...garden,beds:[{...garden.beds[0],xCm:250}]})};
 await open({tasks:[task]});assert.equal(canvas().beds[0].xCm,0);await calendar();await change(document.querySelector('aside input[type="date"]'),'2099-01-01');assert.equal(canvas().beds[0].xCm,0);
 await calendar();await act(async()=>agenda()[0].click());assert.equal(canvas().beds[0].xCm,250);await calendar();await click('Today');assert.equal(canvas().beds[0].xCm,0);
});
test('corrections use explicit editor mode, preserve normal draft Undo, and change only the selected record',async()=>{
 const early=record('early','2026-01-01'),later=record('later','2026-02-01');await open({historyEvents:[early,later]});
 await editDraft();await move(50);await switchPage('inspect');await calendar();await change(document.querySelector('aside input[type="date"]'),'2026-01-02');await inspectAction('Correct record');
 assert.equal(selectedPage(),'drafts');assert.ok(visible('[data-editor-mode="correction"]')[0]);assert.equal(visible('#garden-draft-choice').length,0);
 await move(125);await switchPage('inspect');assert.match(document.querySelector('dialog').textContent,/Discard/);await click('Keep editing');await click('Save correction');await submit();
 assert.equal(selectedPage(),'inspect');assert.equal(f().historyEvents.find(value=>value.id==='early').document.beds[0].xCm,125);assert.deepEqual(f().historyEvents.find(value=>value.id==='later'),later);assert.equal(f().drafts[0].document.beds[0].xCm,50);
 await editDraft();assert.equal(canvas().beds[0].xCm,50);await click('Undo');assert.equal(canvas().beds[0].xCm,0);
});
test('creating a draft from history preserves the exact inspected arrangement and all existing versions',async()=>{
 const old=record('old','2026-01-01',{...garden,beds:[{...garden.beds[0],xCm:225}]});await open({historyEvents:[old]});await inspectAction('New draft from this version');await change(field('Draft name'),'From history');await submit();assert.equal(selectedPage(),'drafts');assert.equal(f().drafts.at(-1).document.beds[0].xCm,225);assert.deepEqual(f().historyEvents,[old]);assert.equal(f().drafts[0].title,'Spring');
});
test('failed saves preserve fields and save failures remain visible when switching to inspection',async()=>{
 await open();await editDraft();f().draftSave=async()=>{throw Error('Connection failed');};await move(75);await switchPage('inspect');assert.match(visible('[role="alert"]')[0].textContent,/Could not reach garden storage/);
 await editDraft();assert.equal(canvas().beds[0].xCm,75);f().draftSave=async()=>{};await click('Retry save');assert.equal(f().drafts[0].document.beds[0].xCm,75);
});
test('legacy activities require a named draft attachment without changing their reviewed instructions',async()=>{
 const task={id:'legacy',gardenId:garden.id,bedId:'',activityType:'care',plannedDate:day(),title:'Legacy task',notes:'Keep note',version:1,order:1,status:'planned',workItems:[{id:'old',text:'Keep this instruction',done:true}]};await open({tasks:[task]});await calendar();await act(async()=>agenda()[0].click());assert.match(document.body.textContent,/no saved garden arrangement/);
 await inspectAction('Attach draft to activity');await editDraft();assert.equal(field('Title').value,'Legacy task');await submit();assert.equal(f().tasks.length,1);assert.equal(f().tasks[0].id,'legacy');assert.equal(f().tasks[0].workItems[0].done,true);assert.equal(f().tasks[0].workItems[0].text,'Keep this instruction');
});
test('deleting a draft never deletes a plan snapshot, and deleting a history record preserves later states',async()=>{
 const old=record('old','2026-01-01'),later=record('later','2026-02-01');await open({historyEvents:[old,later]});await editDraft();await plan();await draftAction('Delete draft');await submit();assert.equal(f().drafts.length,0);assert.ok(f().tasks[0].plannedSnapshot);
 await switchPage('inspect');await calendar();await change(document.querySelector('aside input[type="date"]'),'2026-01-01');await inspectAction('Delete history record');await submit();assert.deepEqual(f().historyEvents,[later]);
});
test('read errors preserve the selected draft and late inspection responses cannot switch the editing page',async()=>{
 const old=record('old','2026-01-01');await open();await editDraft();await move(100);await switchPage('inspect');let release;f().historyLoad=()=>new Promise(resolve=>{release=resolve;});await calendar();await change(document.querySelector('aside input[type="date"]'),'2026-01-02');await editDraft();await act(async()=>release(old));assert.equal(selectedPage(),'drafts');assert.equal(canvas().beds[0].xCm,100);
});
test('Italian page labels, named drafts and date arithmetic preserve canonical saved contents',async()=>{
 await open({locale:'it'});assert.deepEqual([...stateSelector().options].map(option=>option.textContent),['Stato attuale','Bozze']);assert.equal(stateSelector().selectedOptions[0].textContent,'Stato attuale');await switchPage('drafts');assert.equal(document.getElementById('garden-draft-choice').value,'draft-a');await editDraft();assert.equal(f().draftWrites,undefined);
 assert.equal(dayInMonth('2026-01-31','2026-02'),'2026-02-28');assert.equal(dayInMonth('2028-01-31','2028-02'),'2028-02-29');assert.equal(shiftDay('0001-01-01',-1),null);assert.equal(shiftDay('9999-12-31',1),null);assert.equal(latestRecorded([record('past','2026-01-01'),record('future','2099-01-01')],'2026-11-24').id,'past');
});

test('inspection bed and area canvases remain read-only and cannot save or expose editor actions',async()=>{
 const doc={...garden,beds:[{...garden.beds[0],areaPlan:{version:6,respectAreaSpacing:true,areas:[]}}]};await open({historyEvents:[record('existing','2026-01-01',doc)]});
 await click('Select fixture bed');await click('Inspect bed');assert.equal(globalThis.__areaCanvas.readOnly,true);await act(async()=>globalThis.__areaCanvas.onBounds('missing',{xCm:50}));assert.equal(f().draftWrites,undefined);assert.equal(f().saves.length,0);assert.equal(button('Add area'),undefined);assert.equal(button('Undo'),undefined);
});
test('cancelling a local correction discards only that correction and restores the unchanged named draft',async()=>{
 await open();const before=structuredClone(f().historyEvents);await editDraft();await move(50);await switchPage('inspect');await inspectAction('Correct record');await move(125);await click('Cancel correction');assert.match(document.querySelector('dialog').textContent,/Discard/);await click('Discard changes');assert.equal(selectedPage(),'inspect');assert.deepEqual(f().historyEvents,before);await editDraft();assert.equal(canvas().beds[0].xCm,50);
});
test('a conflicted correction keeps local edits until an explicit reload and never overwrites a newer record',async()=>{
 await open();await inspectAction('Correct record');await move(125);f().historyEvents[0].eventVersion=2;f().historyEvents[0].document.beds[0].xCm=225;await click('Save correction');await submit();assert.match(document.querySelector('dialog').textContent,/History record changed/);await click('Cancel');assert.equal(canvas().beds[0].xCm,125);await click('More');await click('Reload version');await click('Discard changes');assert.equal(canvas().beds[0].xCm,225);assert.equal(f().historyEvents[0].eventVersion,2);
});
test('failed planning keeps reviewed fields and blocks duplicate submissions while a retry is pending',async()=>{
 await open();await editDraft();await calendar();await click('Plan draft');await change(field('Title'),'Reviewed plan');f().planSave=async()=>{throw Error('Planning unavailable');};await submit();assert.match(currentForm().textContent,/Planning unavailable/);assert.equal(field('Title').value,'Reviewed plan');let release;f().planSave=()=>new Promise(resolve=>{release=resolve;});await act(async()=>{currentForm().dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));currentForm().dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));});assert.equal(button('Plan draft').disabled,true);await act(async()=>release());assert.equal(f().tasks.length,1);assert.equal(f().tasks[0].title,'Reviewed plan');assert.equal(selectedPage(),'drafts');
});
test('hidden draft shortcuts cannot mutate the draft during inspection and Undo remains available on return',async()=>{
 await open();await editDraft();await move(75);await switchPage('inspect');await act(async()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true})));await editDraft();assert.equal(canvas().beds[0].xCm,75);await click('Undo');assert.equal(canvas().beds[0].xCm,0);
});
test('garden identity settings preserve draft layout, title and Undo and current-state context ignores drafts',async()=>{
 await open({onCurrentState:value=>{f().actual=value;}});await editDraft();await move(75);await click('Garden settings');await click('Rename garden');await change(document.getElementById('garden-identity-name'),'Renamed garden');await submit();assert.equal(f().metadata.name,'Renamed garden');assert.equal(f().drafts[0].title,'Spring');assert.equal(canvas().beds[0].xCm,75);await click('Undo');assert.equal(canvas().beds[0].xCm,0);assert.equal(f().actual.name,'Renamed garden');assert.equal(f().actual.beds[0].xCm,0);
});

test('canvas-first chrome uses one header and opens Calendar and draft management only on demand',async()=>{
 await open();assert.equal(visible('[data-page-header]').length,1);assert.equal(document.querySelector('dialog'),null);assert.equal(visible('aside[aria-label="Calendar"]').length,0);
 const before=structuredClone(f().historyEvents);await calendar();assert.equal(visible('aside[aria-label="Calendar"]').length,1);await closeCalendar();assert.deepEqual(f().historyEvents,before);assert.equal(f().saves.length,0);
 await switchPage('drafts');
 assert.equal(visible('[data-page-header]').length,1);
 assert.equal(visible('#garden-draft-choice')[0].value,'draft-a');
 assert.equal(canvas(),undefined);
 assert.equal(document.querySelector('dialog'),null);
 await editDraft();assert.equal(document.getElementById('garden-draft-choice'),null);
 await calendar();assert.ok(button('Plan draft').closest('aside'));assert.equal(document.querySelector('dialog'),null);
 await closeCalendar();await chooser();assert.ok(document.getElementById('garden-draft-choice'));
 await click('Go to draft');assert.equal(document.getElementById('garden-draft-choice'),null);assert.equal(f().draftWrites,undefined);
});
test('bed tools restore the persistent desktop sidebar and preserve fields when phone controls close',async()=>{
 await open();await editDraft();await click('Select fixture bed');await click('Edit bed');assert.equal(visible('[data-page-header]').length,1);assert.equal(document.getElementById('bed-inspector').hidden,false);assert.match(document.getElementById('bed-inspector').className,/lg:static lg:flex/);
 await click('Settings');assert.equal(document.getElementById('bed-inspector').hidden,false);await change(document.getElementById('bed-name'),'Pending bed name');await click('Hide controls');assert.equal(document.getElementById('bed-inspector').hidden,false);assert.match(document.getElementById('bed-inspector').className,/lg:static lg:flex/);await click('Settings');assert.equal(document.getElementById('bed-name').value,'Pending bed name');assert.equal(f().draftWrites,undefined);
});

test('bed headers retain measurements and focus, and Calendar shortcuts preserve the mounted editor',async()=>{
 await open();await editDraft();await move(50);await click('Select fixture bed');await click('Edit bed');
 const header=visible('[data-page-header]')[0];assert.match(header.textContent,/100 × 100 cm/);assert.match(header.textContent,/0 plants/);assert.equal(document.activeElement,header.querySelector('h1'));
 assert.equal(stateSelector(),undefined);assert.equal(button('Garden settings'),undefined);
 await click('Calendar');assert.equal(selectedPage(),'drafts');assert.ok(visible('aside[aria-label="Calendar"]')[0]);assert.equal(document.querySelector('dialog'),null);await closeCalendar();assert.ok(button('Back to garden'));await click('Back to garden');assert.equal(canvas().beds[0].xCm,50);await click('Undo');assert.equal(canvas().beds[0].xCm,0);
 await switchPage('inspect');assert.equal(document.querySelector('dialog'),null,'closing Calendar must persist across view changes');
});
test('switching inspection ends garden resize mode without changing the saved layout',async()=>{
 await open();await editDraft();await click('Select fixture bed');await click('Resize bed');assert.equal(canvas().resizing,true);await switchPage('inspect');await editDraft();assert.equal(canvas().resizing,false);assert.equal(f().draftWrites,undefined);
});
test('preserved draft and correction panels have distinct IDs, help references and focus targets',async()=>{
 await open();await editDraft();await click('Select fixture bed');await click('Edit bed');await click('Settings');await click('Back to garden');await switchPage('inspect');await inspectAction('Correct record');await click('Select fixture bed');await click('Edit bed');await click('Settings');
 const ids=[...document.querySelectorAll('[id]')].map(element=>element.id);assert.equal(new Set(ids).size,ids.length,'hidden editors must not duplicate control IDs');
 const active=visible('[data-garden-page="drafts"]')[0];const panel=active.querySelector('#bed-inspector');assert.ok(panel);assert.equal(document.getElementById(button('Settings').getAttribute('aria-controls')),panel);
 for(const field of panel.querySelectorAll('[aria-describedby]'))for(const id of field.getAttribute('aria-describedby').split(' '))assert.ok(panel.contains(document.getElementById(id)),`Missing local help ${id}`);
});
test('draft layout settings expose size while identity rename is in the bottom garden actions',async()=>{
 await open();await editDraft();await click('More');assert.ok(button('Garden size'));assert.equal(button('Rename garden'),undefined);await click('Garden size');assert.ok(document.getElementById('garden-width'));await closeDialog();await click('App menu');assert.equal(button('Garden settings'),undefined);await closeDialog();
 assert.ok(button('Garden settings').closest('footer'));await click('Garden settings');assert.ok(button('Rename garden'));
});

test('area focus, selection and edits survive calendar browsing while area resize mode ends',async()=>{
 const doc={...garden,beds:[{...garden.beds[0],areaPlan:{version:5,respectAreaSpacing:false,areas:[{id:'area-a',name:'Lettuce',kind:'rows',purpose:'crop',xCm:0,yCm:0,widthCm:100,lengthCm:100,mulch:[],rowDirection:'length',rowCount:2,rowSpacingCm:40,plantSpacingCm:30,plant:{id:'type-a',name:'Lettuce',familyId:'family-a',familyName:'Vegetables',typeVersion:1,familyVersion:1,plantSpacingCm:30,rowSpacingCm:40}}]}}]};
 await open({drafts:[draft('draft-a','Spring',doc)]});await editDraft();await click('Select fixture bed');await click('Edit bed');await click('Resize area');assert.equal(globalThis.__areaCanvas.resizing,true);
 await click('Calendar');await closeCalendar();assert.equal(globalThis.__areaCanvas.resizing,false);assert.equal(globalThis.__areaCanvas.selectedId,'area-a');
 await act(async()=>globalThis.__areaCanvas.onOpenArea({kind:'planting',id:'area-a'}));assert.equal(globalThis.__areaCanvas.cameraCommand.action,'focus');assert.equal(globalThis.__areaCanvas.cameraCommand.targetId,'area-a');assert.equal(f().draftWrites,undefined);
});

test('inline calendar previews both exact saved plans and recorded dates without changing the editable canvas',async()=>{
 await open();await editDraft();await move(75);await plan();await move(150);
 const writes=f().draftWrites.length;
 await click('Select fixture bed');await click('Focus bed');
 const command=canvas().cameraCommand;
 await act(async()=>agenda().find(item=>item.textContent.includes('Spring')).click());
 assert.equal(selectedPage(),'drafts');assert.equal(canvas().readOnly,true);assert.equal(canvas().beds[0].xCm,75);
 assert.equal(document.querySelector('dialog'),null);
 await click('Go to draft');assert.equal(canvas().beds[0].xCm,150);assert.deepEqual(canvas().cameraCommand,command);
 await change(visible('aside input[type="date"]')[0],'2026-01-01');
 assert.equal(canvas().beds[0].xCm,0);assert.equal(canvas().readOnly,true);
 const panel=visible('aside[aria-label="Calendar"]')[0];
 assert.doesNotMatch(panel.textContent,/More|Close calendar/);
 assert.ok(button('Correct record').closest('aside'));
 await closeCalendar();assert.equal(canvas().beds[0].xCm,150);assert.equal(f().draftWrites.length,writes);
});

test('bed Calendar swaps the inspector without a leave prompt and full Calendar returns to the same panel',async()=>{
 await open();await editDraft();await click('Select fixture bed');await click('Edit bed');await click('Settings');
 await change(document.getElementById('bed-name'),'Pending');
 await click('Calendar');assert.equal(document.querySelector('dialog'),null);
 assert.equal(visible('#bed-inspector').length,0);
 await click('Open full calendar');assert.equal(visible('[data-workspace-screen="calendar"]').length,1);
 await click('Seasonal guidance');await click('Work');
 await click('Back to garden');assert.equal(selectedPage(),'drafts');assert.equal(visible('aside[aria-label="Calendar"]').length,1);
 await closeCalendar();assert.equal(document.getElementById('bed-name').value,'Pending');assert.equal(f().draftWrites,undefined);
});

test('the signed-in workspace opens recorded Garden and lets the user choose a named draft',async()=>{
 await open();await act(async()=>root.unmount());
 globalThis.__page={store:{gardens:[garden]}};
 f().currentGarden=garden;
 root=createRoot(document.getElementById('root'));
 try {
   await act(async()=>root.render(h(I18nProvider,{locale:'en'},h(GardensWorkspace,{user:{id:'owner-a'}}))));
   assert.equal(selectedPage(),'inspect');assert.equal(canvas().readOnly,true);
   await switchPage('drafts');assert.equal(visible('#garden-draft-choice')[0].value,'draft-a');
   await editDraft();assert.equal(canvas().readOnly,false);
   await calendar();await click('Open full calendar');assert.equal(visible('[data-workspace-screen="calendar"]').length,1);
   await click('Back to garden');assert.equal(selectedPage(),'drafts');assert.equal(visible('aside[aria-label="Calendar"]').length,1);
   assert.equal(f().draftWrites,undefined);
 } finally {delete globalThis.__page;}
});

test('bed Calendar scopes activities and new plans to the current bed', async () => {
 const activity = (id, bedId) => ({ id, gardenId: garden.id, bedId, title: id, notes: '', activityType: 'care',
   plannedDate: day(), status: 'planned', version: 1, order: 1 });
 await open({ tasks: [activity('This bed', 'bed-a'), activity('Other bed', 'bed-b'), activity('Whole garden', '')] });
 await editDraft(); await click('Select fixture bed'); await click('Edit bed'); await calendar();
 assert.deepEqual(agenda().map(item => item.querySelector('strong').textContent), ['This bed', 'Whole garden']);
 await click('Filters'); assert.equal(visible('#timeline-bed').length, 0);
 await click('Plan draft'); assert.equal(field('Scope').value, 'bed-a');
 await click('Calendar'); assert.equal(document.querySelector('dialog'), null);
 assert.equal(visible('form[data-timeline-form]').length, 0);
 await plan();
 assert.equal(f().planWrites[0].details.bedId, 'bed-a');
});

test('closing a preview ignores its late read and identical reviewed activities receive separate IDs', async () => {
 await open(); await editDraft(); await calendar();
 let release;
 f().historyLoad = () => new Promise(resolve => { release = resolve; });
 await change(visible('aside input[type="date"]')[0], '2026-01-02');
 await closeCalendar(); await calendar();
 await act(async () => release(f().historyEvents[0]));
 assert.equal(canvas().readOnly, false);
 f().historyLoad = undefined;
 await plan(); await plan();
 assert.equal(f().tasks.length, 2);
 assert.notEqual(f().tasks[0].id, f().tasks[1].id);
});

test('Garden More leaves recorded-date copy in the calendar and keeps record actions', async () => {
 await open();
 await click('More');
 const menu = document.querySelector('dialog[open]');
 assert.doesNotMatch(menu.textContent, /Recorded on/);
 assert.ok(button('Correct record'));
 await closeDialog(); await calendar();
 const panel = visible('aside[aria-label="Calendar"]')[0];
 assert.match(panel.textContent, /Recorded on 2026-01-01/);
 assert.doesNotMatch(panel.textContent, /More|Close calendar/);
});

test('garden and bed camera toolbars use the same visible controls and route to the selected canvas', async () => {
 await open(); await editDraft(); await click('Select fixture bed');
 const labels = name => [...visible(`nav[aria-label="${name}"] button`)].map(control => control.textContent);
 const gardenTools = labels('Garden view');
 await click('Fit garden');
 assert.equal(canvas().cameraCommand.action, 'fit');
 await click('Edit bed');
 assert.deepEqual(labels('Bed view'), gardenTools);
 await click('Zoom in'); assert.equal(globalThis.__areaCanvas.cameraCommand.action,'zoom-in');
 await click('Fit bed'); assert.equal(globalThis.__areaCanvas.cameraCommand.action,'fit');
});

test('entering Drafts requires an explicit selection and filters by the original creator', async () => {
 const collaborator={...draft('draft-b','Summer'),createdBy:'editor-b',creatorLabel:'Alex',createdAt:'2026-11-26T12:00:00Z'};
 const newest={...draft('draft-c','Winter'),createdAt:'2026-11-14T12:00:00Z',updatedAt:'2026-11-14'};
 // Spring is edited after Winter was created. Recent edits must leave Winter as the default.
 await open({drafts:[draft(),collaborator,newest]});await editDraft();await move(75);
 await switchPage('inspect');await switchPage('drafts');
 const author=document.getElementById('garden-draft-author');
 const choice=()=>document.getElementById('garden-draft-choice');
 assert.equal(author.value,'owner-a');assert.equal(choice().value,'draft-c');
 assert.equal(button('Choose draft'),undefined);assert.equal(visible('[data-page-header] h1')[0].textContent,'Garden');
 assert.deepEqual([...choice().options].map(option=>option.value),['','draft-c','draft-a']);
 assert.equal(choice().selectedOptions[0].textContent,`Winter · You · ${formatDate(newest.createdAt)}`);
 assert.equal(button('Go to draft').disabled,false);
 assert.equal(canvas(),undefined);
 assert.ok(visible('[aria-labelledby="garden-draft-heading"] p').some(item=>item.textContent===`Created by You · ${formatDate(newest.createdAt)}`));
 await change(author,'all');
 assert.deepEqual([...choice().options].map(option=>option.value),['','draft-b','draft-c','draft-a']);
 assert.match(choice().textContent,/Summer · Alex/);
 await change(author,'editor-b');assert.equal(choice().value,'');await change(choice(),'draft-b');
 assert.equal(canvas(),undefined);
 assert.ok(visible('[aria-labelledby="garden-draft-heading"] p').some(item=>item.textContent===`Created by Alex · ${formatDate(collaborator.createdAt)}`));
 await click('Go to draft');assert.equal(canvas().beds[0].xCm,0);
 await switchPage('inspect');await editDraft();assert.equal(canvas().beds[0].xCm,75);
});

test('recorded bed exposes saved planting method, crop, spacing and sowing data without writes', async () => {
 const plant={id:'lettuce',name:'Lettuce',typeVersion:1,familyId:'leaf',familyName:'Leaf',familyVersion:1,plantSpacingCm:15,rowSpacingCm:25};
 const rows={id:'rows',name:'Rows',xCm:0,yCm:0,widthCm:100,lengthCm:50,kind:'rows',purpose:'crop',rowDirection:'width',
   rowSpacingCm:25,plantSpacingCm:15,rowCount:1,plant,mulch:[]};
 const broadcast={id:'seeds',name:'Seed',xCm:0,yCm:50,widthCm:100,lengthCm:50,kind:'broadcast',purpose:'crop',
   density:13.2,densityUnit:'g_m2',sowing:{kind:'crop',plant},mulch:[]};
 const bed={...garden.beds[0],areaPlan:{version:5,respectAreaSpacing:false,areas:[rows,broadcast]}};
 await open({historyEvents:[record('layout','2026-01-01',{...garden,beds:[bed]})]});
 await click('Select fixture bed');await click('Inspect bed');
 const details=visible('aside[aria-label="Area details"]')[0];
 assert.match(details.textContent,/Plant rows/);assert.match(details.textContent,/Lettuce/);
 assert.match(details.textContent,/Along bed width/);assert.match(details.textContent,/15 cm/);
 await change(details.querySelector('select'),'seeds');
 assert.equal(globalThis.__areaCanvas.selectedId,'seeds');
 assert.match(details.textContent,/Broadcast sowing/);assert.match(details.textContent,/13\.2 g\/m²/);assert.match(details.textContent,/7 g/);
 await click('More');assert.equal(button('Open drafts'),undefined);assert.equal(f().draftWrites,undefined);
});

test('month grid has a descriptive toggle grouped with the day controls', async () => {
 await open();await calendar();
 const panel=visible('aside[aria-label="Calendar"]')[0];
 assert.doesNotMatch(panel.textContent,/Work month/);
 if (button('Hide month grid')) await click('Hide month grid');
 await click('Show month grid');
 const toggle=button('Hide month grid');
 assert.equal(toggle.getAttribute('aria-expanded'),'true');
 assert.ok(document.getElementById(toggle.getAttribute('aria-controls')).querySelector('[aria-label="Month calendar"]'));
 await click('Hide month grid');assert.equal(button('Show month grid').getAttribute('aria-expanded'),'false');
});

test('the draft garden header shows its name and original creation date after renaming', async () => {
 await open();
 await editDraft();
 const subtitle = () => visible('[data-page-header] h1 span').at(-1).textContent;
 const created = new Date(f().drafts[0].createdAt).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' });
 assert.equal(subtitle(), `Draft · Created ${created} · Spring`);
 await draftAction('Rename draft');
 await change(field('Draft name'), 'Updated spring');
 await submit();
 await click('Go to draft');
 assert.equal(subtitle(), `Draft · Created ${created} · Updated spring`);
});

test('the selector has no default draft when the signed-in user owns none', async () => {
 await open({drafts:[{...draft(),createdBy:'editor-b',creatorLabel:'Alex'}]});
 await switchPage('drafts');
 assert.equal(document.getElementById('garden-draft-author').value,'owner-a');
 assert.equal(visible('#garden-draft-choice').length,0);
 assert.equal(button('Go to draft').disabled,true);
 await change(document.getElementById('garden-draft-author'),'all');
 assert.equal(visible('#garden-draft-choice')[0].value,'');
});
